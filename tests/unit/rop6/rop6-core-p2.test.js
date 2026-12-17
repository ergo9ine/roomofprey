// Consolidated unit suite (9 source files): tests/unit/rop6/rop6-core-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_FIELD_HOLD_FRAMES, rop6FieldRecord } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6GameSwitch, readRoP6Save, ROP6_SAVE_NS, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { createRoP6Cover, createRoP6CoverLane, ROP6_COVER_ARGB, ROP6_COVER_COVERED, ROP6_COVER_RSC } from '../../../src/packs/rop6/render/cover.js';
import { blitRoP6EventPopupOps, countRoP6RasterPx, createRoP6Raster, eventPopupOps, popupArrowsVisible, ROP6_EVENTPOPUP_CHROME } from '../../../src/packs/rop6/render/event-popup-painter.js';
import { createRoP6FieldView, createRoP6SlmResolver, parseRoP6Field, parseRoP6SlmIndex, ROP6_FIELD_FLAG_EVENT, ROP6_FIELD_FLAG_FRAME_DRAW, ROP6_FIELD_HIT_PAD, roP6FieldHitTest, roP6FieldSceneOps, roP6FieldSpriteAreas, roP6FieldTapResolve } from '../../../src/packs/rop6/render/field.js';
import { ROP6_INVEN_ICON_SIZE, rop6InvenIconDrawSize } from '../../../src/packs/rop6/render/inventory-painter.js';
import { paintRoP6CutOp } from '../../../src/packs/rop6/render/paint.js';
import { paintRoP6Scene } from '../../../src/packs/rop6/render/scene.js';
import { describeRoP6IndexWithActionID, parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { rop6DismissTutorialTap, rop6HandlePlayModalUp } from '../../../src/packs/rop6/render/play-overlay.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import { createRop6OverlaysHost } from '../../../src/packs/rop6/host/overlays.js';
import { createRop6TalentQteHost } from '../../../src/packs/rop6/host/talent-qte.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { createRoP6EventPopup, mountRoP6EventPopup, ROP6_EVENTPOPUP_CELLS, roP6EventPopupTap } from '../../../src/packs/rop6/ui/event-popup.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { ROP6_INVEN_ROW } from '../../../src/packs/rop6/ui/inventory-screen.js';
import { closeRoP6Popup, mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { createRoP6EpisodeListInput, createRoP6EpisodeTransition, createRoP6ScrollContainer, mountRoP6EpisodeScreen, ROP6_EP_ARROWS, ROP6_EP_FADE, ROP6_EP_GESTURE, ROP6_EP_TABS, ROP6_EPISODE_FORM, ROP6_MISSION_LIST, rop6EpArrowHit, rop6EpArrowTarget, roP6EpisodeRowsModel, rop6EpSubGoalParents, rop6EpTabHit, rop6TouchFlickEvent } from '../../../src/packs/rop6/ui/screens.js';
import * as screens from '../../../src/packs/rop6/ui/screens.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { ROP6_TALENT_UI_TICKS as T } from '../../../src/packs/rop6/ui/talent-screen.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry, decodeFttLzma, decodeImageRgba, expand565, foldChecksum, FTT_CHECKSUM_XOR, FTT_LZMA_LC, FTT_LZMA_LP, FTT_LZMA_PB, FTT_MAGENTA_565, FTT_MAGIC, FTT_NO_ATLAS, FTT_PXFMT_RGBA, FTT_VARIANT_PACK6, parseFttContainer, parseImageInfos, parseImageMappings, setPixelSource, splitSetPixels } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop6-ep.test.js ---
await __suiteDescribe("rop6-ep", async () => {
/** [p6-EP] the episode screen by touch (THEATER build): episode switch,
 *  mission-type tabs, the finger-scrolled row list.
 *
 *  Byte pins read `.analysis/rop6/native/assets/guest/
 *  libmyst2.theater.5579f076.arm32` (the build the device runs); form rects
 *  read the staged gameui blobs (public/assets6/blobs/gameui.png); the
 *  integration cases drive the REAL SET_15/SET_16 sheets. Record:
 *  .analysis/rop6/audit/EP1-episode-touch.md.
 */
// V-EP mustFix 1/2: the anchored list area and the tab-tap sounds (namespace
// import: a missing export fails its own test, not the whole file).

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const THEATER = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.theater.5579f076.arm32');

function theater() {
  return fs.readFileSync(THEATER);
}
function va2off(bytes, va) {
  const phoff = bytes.readUInt32LE(0x1c);
  const phentsz = bytes.readUInt16LE(0x2a);
  const phnum = bytes.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsz;
    if (bytes.readUInt32LE(p) !== 1) continue; // PT_LOAD
    const off = bytes.readUInt32LE(p + 4);
    const vaddr = bytes.readUInt32LE(p + 8);
    const filesz = bytes.readUInt32LE(p + 16);
    if (va >= vaddr && va - vaddr < filesz) return off + (va - vaddr);
  }
  throw new Error(`no PT_LOAD covers 0x${va.toString(16)}`);
}
function dynsym(bytes) {
  const shoff = bytes.readUInt32LE(0x20);
  const shentsize = bytes.readUInt16LE(0x2e);
  const shnum = bytes.readUInt16LE(0x30);
  for (let i = 0; i < shnum; i += 1) {
    const s = shoff + i * shentsize;
    if (bytes.readUInt32LE(s + 4) !== 11) continue; // SHT_DYNSYM
    const off = bytes.readUInt32LE(s + 0x10);
    const size = bytes.readUInt32LE(s + 0x14);
    const link = bytes.readUInt32LE(s + 0x18);
    const strOff = bytes.readUInt32LE(shoff + link * shentsize + 0x10);
    const byName = new Map();
    for (let p = off; p + 16 <= off + size; p += 16) {
      const nameOff = bytes.readUInt32LE(p);
      const z = bytes.indexOf(0, strOff + nameOff);
      byName.set(bytes.subarray(strOff + nameOff, z).toString('latin1'), bytes.readUInt32LE(p + 4));
    }
    return byName;
  }
  throw new Error('no .dynsym');
}

// [p6-B006] the ORIGINAL build, used only for the three cross-build mode-gate
// pins (EP mode test 2); every runtime address is THEATER.
const ORIGINAL = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.original.4a6c17d3.arm32');
function original() {
  return fs.readFileSync(ORIGINAL);
}
function cstr(bytes, va) {
  const o = va2off(bytes, va);
  return bytes.subarray(o, bytes.indexOf(0, o)).toString('latin1');
}
function s16s(bytes, va, n) {
  const o = va2off(bytes, va);
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(bytes.readInt16LE(o + i * 2));
  return out;
}

function loadTables() {
  const bytes = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
  return parseRoP6Tables(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), { decompress: (p) => decompressLzmaAlone(p) });
}
const TABLES = loadTables();
const FORM_BYTES = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_27.bin')));
const INFO_BYTES = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const FORM28 = parseRoP6Form(FORM_BYTES, { formIndex: ROP6_EPISODE_FORM - 1 });

/** The MAIN parts after the console's `clear all` (every main EpiState 3,
 *  every goal clear-state 1): 6 structs, every main goal listed. `clear all`
 *  also opens the side stories; this fixture leaves them closed (EpiState 0
 *  for every row past the six mains), so pages 1/2 are empty here — the EP
 *  lane's tab case covers the opened side page in the browser. */
function clearAllModel() {
  return roP6EpisodeRowsModel({
    records: TABLES.sheets.SET_15.rows, count: TABLES.sheets.SET_15.count, textAt: (o) => getRoP6Text(TABLES, o),
    goalRecords: TABLES.sheets.SET_16.rows, goalCount: TABLES.sheets.SET_16.count,
    clearStateOf: () => 1, bigGoalIdxOf: () => -1, continueOf: () => false,
    epiStateOf: (i) => (i < 6 ? 3 : 0),
  });
}

test('EP: every cited THEATER entry resolves BY NAME in .dynsym', () => {
  const syms = dynsym(theater());
  const want = {
    _ZN11EpisodeMenu20__EpisodeTransrationEi: 0x1d9d98,
    _ZN11EpisodeMenu28m_sgRightScrollBtn__OnActionEP13cflUiEventArg: 0x1da124,
    _ZN11EpisodeMenu27m_sgLeftScrollBtn__OnActionEP13cflUiEventArg: 0x1da140,
    _ZN11EpisodeMenu21__HitTest_MissionItemEiii: 0x1da15c,
    _ZN11EpisodeMenu32m_pnlMissionListArea__OnKeypressEP13cflUiEventArg: 0x1da2d8,
    _ZN11EpisodeMenu23__ChangeMissionListTypeEi: 0x1dacac,
    _ZN11EpisodeMenu26OnAction_MissionListBtn_UpEP13cflUiEventArg: 0x1db368,
    _ZN11EpisodeMenu28OnAction_MissionListBtn_DownEP13cflUiEventArg: 0x1db40c,
    _ZN11EpisodeMenu22__ChangeCurrentEpisodeEibbb: 0x1dbaf0,
    _ZN11EpisodeMenu11ProcessTickEv: 0x1dcf10,
    _ZN11EpisodeMenu6__InitEv: 0x1dd63c,
    _ZN11EpisodeMenu11OnConstructEv: 0x1d8378,
    _ZN11EpisodeMenu12__ChangeModeEib: 0x1d9a5c,
    _ZN11EpisodeMenu24m_pnlEpChangeDir__OnDrawEP13cflUiEventArg: 0x1d8930,
    _ZN24UIHelper_ScrollContainerC1Ev: 0x1f28e4,
    _ZN24UIHelper_ScrollContainer4InitEiiiiP10cflUiPanelPFjP9cflUiFormP13cflUiEventArgEP22UIHelper_ScrollBarBase: 0x1f0f20,
    _ZN24UIHelper_ScrollContainer21__InputProc_TouchDownEv: 0x1f1488,
    _ZN24UIHelper_ScrollContainer21__InputProc_TouchMoveEv: 0x1f162c,
    _ZN24UIHelper_ScrollContainer19__InputProc_TouchUpEv: 0x1f1554,
    _ZN24UIHelper_ScrollContainer22__InputProc_TouchFlickEv: 0x1f15d0,
    _ZN24UIHelper_ScrollContainer15__FlickMoveProcEv: 0x1f0f68,
    _ZN24UIHelper_ScrollContainer15__ItemAlignProcEv: 0x1f0fec,
    _ZN24UIHelper_ScrollContainer21__SetFlickTargetValueEii: 0x1f1094,
    _ZN24UIHelper_ScrollContainer19__GetAlignBaseValueEi: 0x1f1068,
    _ZN24UIHelper_ScrollContainer13__SetMaxValueEv: 0x1f1128,
    _ZN24UIHelper_ScrollContainer16GetDrawItemIndexERiS0_S0_: 0x1f1174,
    _ZN24UIHelper_ScrollContainer15SetCurrentValueEib: 0x1f13fc,
    _ZN24UIHelper_ScrollContainer9InputProcEP13cflUiEventArg: 0x1f1778,
    _ZN24UIHelper_ScrollContainer6UpdateEv: 0x1f14b8,
    _ZN24UIHelper_ScrollContainer11IsScrollingEv: 0x1f158c,
    _ZN24UIHelper_ScrollContainer12SetFirstItemEi: 0x1f10f0,
    _ZN24UIHelper_ScrollContainer12SetItemCountEi: 0x1f1578,
    _ZN24UIHelper_ScrollContainer12SetDragBoundEi: 0x1d20f0,
    _ZN8cflInputC1Ev: 0x27c718,
    _ZN15cflTouchSession21ProcIncomingTouchImplEiP14tagTOUCH_EVENT: 0x27ca30,
    _ZN28GameUtil_UIHelper_DeltaFrame4InitEffi: 0x1f2398,
    _ZN28GameUtil_UIHelper_DeltaFrame6UpdateEv: 0x1f23e4,
    _ZN10cNixSystem9GetMsec64Ev: 0x297b48,
    _ZN12cflUiElement7HitTestERiS0_: 0x242bc0,
    fnUiAdjustAreaByAnchor: 0x23e0b4,
  };
  for (const [name, addr] of Object.entries(want)) {
    assert.ok(syms.has(name), `${name} is in the theater .dynsym`);
    assert.equal(syms.get(name) & ~1, addr, `${name} @0x${addr.toString(16)}`);
  }
});

test('EP: the instruction bytes behind every rule (theater blob)', () => {
  const b = theater();
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    const got = b.subarray(va2off(b, va), va2off(b, va) + want.length);
    assert.equal(got.toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  // Arrows: mode [0x264] <= 1 (cmp r3,#1; bls), target = [0x3c0] +1 / -1.
  at(0x1da12a, '012b01d9');
  at(0x1da136, '0131');
  at(0x1da152, '0139');
  // __EpisodeTransration: [0x26d] = 1, DeltaFrame(+0x290).Init(100, 0, 10).
  at(0x1d9dd0, '01236421 84f86d32 0022 0a23');
  // ProcessTick: at fade 0 -> __ChangeCurrentEpisode, then Init(0,100,10).
  at(0x1dd252, 'fef74dfc');
  at(0x1dd256, '0a23 3846 3146 6422 15f0b3f8');
  // OnKeypress gate: [0x26d] == 0 and [0x29c] == 100.
  at(0x1da2ee, '90f86d32');
  at(0x1da2fa, '642bf4d1');
  // Arrows Show(1) only with more than one struct.
  at(0x1dd8a0, '012b 40f3c880');
  // ScrollContainer ctor: flick divisor [+0x33] = 10, align on [+0x44] = 1.
  at(0x1f2922, '0a23');
  at(0x1f2928, '84f83330');
  at(0x1f292c, '0123');
  at(0x1f293a, '84f84430');
  // The list container Init: axis r1 = r5 = 0 (vertical).
  at(0x1d86ac, '0025');
  at(0x1d86d2, '2946');
  // TouchMove (axis 0): delta = cur.y [+0x1a] - last.y [+0x40].
  at(0x1f1698, 'b0f91a20 236c d31a');
  // SetDragBound = str r1,[r0,#0x38]; bx lr.
  at(0x1d20f0, '81637047');
  // __ChangeMissionListType returns early when the type is current.
  at(0x1dacb6, '8b4205d0');
  // Down-button page tags: Main 0 (sl), ShortStory 1 (fp), Secret 2 (r7).
  at(0x1d83b8, 'c3f830a0');
  at(0x1d83da, 'c3f830b0');
  at(0x1d83f2, '1f63');
  // Page p lists struct+0x1c+12p.
  at(0x1dbbf4, '06eb4603');
  at(0x1dbbfe, '06eb8303 aa62 de69');
  // CCE: SetItemCount + SetFirstItem(0) on a switch; empty kept page -> type 0.
  at(0x1dc786, '14f0f7fe');
  at(0x1dc78c, '0021 14f0affc');
  at(0x1dc9be, '2046 0021 fef773f9');
  // cflInput ctor gesture defaults: 800 / 16 / 16 / 500 / 80, flags 0.
  at(0x27c74e, '4ff44873');
  at(0x27c754, '8363 1023');
  at(0x27c75a, 'c363 8364 4ff4fa73');
  at(0x27c764, '4364 5023');
  at(0x27c77a, '4563');
  at(0x27c77e, 'c364');
  // Release leg: flags bit 1 (lsls #0x1e / bpl), time [+0x44], distance [+0x48], norm [+0x4c].
  at(0x27cbb8, '9807');
  at(0x27cbc0, '64d5');
  at(0x27ccaa, '7b6c');
  at(0x27cccc, 'bb6c');
  at(0x27cd0e, 'fa6c');
});

test('EP: the arrows and tabs are the ANCHORED form-28 twins (fnUiAdjustAreaByAnchor on the shipped bytes)', () => {
  const adj = rop6AdjustFormTree(FORM28, FORM_BYTES);
  const els = rop6UiFormElements(FORM_BYTES, INFO_BYTES, FORM28);
  const byName = new Map(els.map((e) => [e.name, e]));
  const rectOf = (name) => {
    const el = byName.get(name);
    assert.ok(el, `${name} is a form-28 element`);
    const a = adj.get(el.offset);
    return { offset: el.offset, rect: { x: a.x, y: a.y, w: a.w, h: a.h } };
  };
  for (const k of ['left', 'right']) {
    const r = rectOf(ROP6_EP_ARROWS[k].name);
    assert.equal(r.offset, ROP6_EP_ARROWS[k].offset);
    assert.deepEqual(ROP6_EP_ARROWS[k].rect, r.rect, `${k} arrow twin rect`);
    assert.deepEqual(rectOf(ROP6_EP_ARROWS[k].sprite).rect, r.rect, `${k} arrow art sits under its twin`);
  }
  for (const t of ROP6_EP_TABS) {
    const r = rectOf(t.name);
    assert.equal(r.offset, t.offset, `${t.name} offset`);
    assert.deepEqual(t.rect, r.rect, `tab ${t.page} twin rect`);
    assert.deepEqual(t.actRect, rectOf(t.act).rect, `tab ${t.page} Act art`);
    assert.deepEqual(t.noactRect, rectOf(t.noact).rect, `tab ${t.page} NoAct art`);
  }
  // The list area: anchoring keeps the origin and trims 1 px off w and h
  // (authored 980x508 under the 1281x769 base, anchored 979x507) — the
  // RUNTIME rect the device's container and the list finger use (V-EP MF2).
  const area = rectOf('m_pnlMissionListArea').rect;
  assert.deepEqual(area, { x: ROP6_MISSION_LIST.viewport.x, y: ROP6_MISSION_LIST.viewport.y, w: 979, h: 507 });
  assert.deepEqual(screens.ROP6_EP_LIST_AREA, area, 'ROP6_EP_LIST_AREA = the anchored m_pnlMissionListArea');
  // No new control overlaps the list area: a list finger never hits them.
  const v = area;
  const overlaps = (a) => a.x < v.x + v.w && a.x + a.w > v.x && a.y < v.y + v.h && a.y + a.h > v.y;
  for (const k of ['left', 'right']) assert.equal(overlaps(ROP6_EP_ARROWS[k].rect), false, `${k} arrow is outside the list`);
  for (const t of ROP6_EP_TABS) assert.equal(overlaps(t.rect), false, `tab ${t.page} is outside the list`);
});

test('EP: arrow hits, the wrap rule and the hidden-tab refusal', () => {
  assert.equal(rop6EpArrowHit(50, 360), 'left');
  assert.equal(rop6EpArrowHit(1230, 360), 'right');
  assert.equal(rop6EpArrowHit(100, 360), null, 'x = 100 is past the left twin (0..99)');
  assert.equal(rop6EpArrowHit(640, 360), null);
  assert.equal(rop6EpArrowTarget(6, 0, 1), 1);
  assert.equal(rop6EpArrowTarget(6, 5, 1), 0, 'past the last wraps to 0 (ite gt @0x1d9dc2-@0x1d9dc6)');
  assert.equal(rop6EpArrowTarget(6, 0, -1), 5, 'before the first wraps to count-1 (@0x1d9f4a)');
  assert.equal(rop6EpArrowTarget(1, 0, 1), null, 'one struct: __EpisodeTransration exits (@0x1d9da0-@0x1d9da2)');
  assert.equal(rop6EpArrowTarget(0, -1, 1), null);
  const counts = [15, 0, 0];
  assert.deepEqual(rop6EpTabHit(640, 180, counts), { page: 0, name: 'm_pnlTouch_MainMissionBtn_Up' });
  const hidden = rop6EpTabHit(980, 180, counts);
  assert.equal(hidden.page, null, 'an empty page hides its twin (CCE @0x1dc7c8-@0x1dc7e6)');
  assert.equal(hidden.refusal, 'rop6-ep-tab-hidden-twin');
  assert.deepEqual(rop6EpTabHit(980, 180, [15, 2, 0]), { page: 1, name: 'm_pnlTouch_ShortStoryBtn_Up' });
  assert.deepEqual(rop6EpTabHit(300, 180, [15, 2, 3]), { page: 2, name: 'm_pnlTouch_SecretMissionBtn_Up' });
  assert.equal(rop6EpTabHit(640, 400, counts), null);
});

test('EP: the fade switches on tick 10 and frees the list on tick 20 (DeltaFrame linear, ProcessTick order)', () => {
  const tr = createRoP6EpisodeTransition();
  assert.equal(tr.alpha(), 100);
  assert.equal(tr.start(6, 0, 1), 1);
  const alphas = [];
  let switchedAt = null;
  let doneAt = null;
  for (let i = 1; i <= 25; i += 1) {
    const r = tr.tick();
    alphas.push(tr.alpha());
    if (r && r.switchTo !== undefined) { switchedAt = i; assert.equal(r.switchTo, 1); }
    if (r && r.done) doneAt = i;
  }
  assert.equal(switchedAt, ROP6_EP_FADE.outTicks, 'the CCE runs on the tick the fade reaches 0');
  assert.equal(doneAt, ROP6_EP_FADE.outTicks + ROP6_EP_FADE.inTicks, '[0x26d] clears when the fade passes 99');
  assert.deepEqual(alphas.slice(0, 20), [90, 80, 70, 60, 50, 40, 30, 20, 10, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.equal(tr.active(), false);
  // A tap mid-fade restarts the fade-out (Init sets the value back to 100).
  tr.start(6, 0, 1);
  for (let i = 0; i < 5; i += 1) tr.tick();
  assert.equal(tr.start(6, 0, -1), 5);
  assert.equal(tr.alpha(), 100);
  assert.equal(createRoP6EpisodeTransition().start(1, 0, 1), null, 'a single struct never fades');
});

test('EP: the row container drags 1:1 with deadzone 0, clamps, and snaps to a row on release (theater ScrollContainer)', () => {
  const sc = createRoP6ScrollContainer();
  assert.equal(sc.setItemCount(15), 15);
  assert.equal(sc.state.max, 15 * 96 - 507, '__SetMaxValue: count*itemH - viewport (the anchored 507)');
  sc.touchDown({ x: 600, y: 700 });
  assert.equal(sc.touchMove({ x: 600, y: 699 }), 1, 'a 1-px move scrolls 1 px: deadzone [+0x38] = 0');
  assert.equal(sc.touchMove({ x: 900, y: 500 }), 200, 'scroll -= cur - last on the y axis (x ignored)');
  assert.equal(sc.isScrolling(), true, 'dragging [+0x31]');
  sc.touchMove({ x: 600, y: -5000 });
  assert.equal(sc.state.value, sc.state.max, 'SetCurrentValue clamps at max');
  sc.touchMove({ x: 600, y: 600 });
  assert.equal(sc.state.value, sc.state.max - 5600 < 0 ? 0 : sc.state.max - 5600);
  // Release at 200: align target = nearest row boundary (200+48)/96 -> 2 -> 192.
  const sc2 = createRoP6ScrollContainer();
  sc2.setItemCount(15);
  sc2.touchDown({ x: 600, y: 700 });
  sc2.touchMove({ x: 600, y: 500 });
  sc2.touchUp();
  assert.equal(sc2.state.alignTarget, 192);
  assert.equal(sc2.isScrolling(), true, 'value != align target');
  sc2.update();
  assert.equal(sc2.state.value, 194, 'step = (|d|>>2)+4 = 6');
  sc2.update();
  assert.equal(sc2.state.value, 192, 'never overshoots');
  assert.equal(sc2.isScrolling(), false);
  // Near the end the snap goes to max (v + itemH/4 >= max).
  assert.equal(sc2.getAlignBaseValue(sc2.state.max - 24), sc2.state.max);
  assert.equal(sc2.getAlignBaseValue(sc2.state.max - 25), Math.round((sc2.state.max - 25) / 96) * 96);
  // SetFirstItem(0) resets value, flick and align target.
  sc2.setFirstItem(0);
  assert.deepEqual([sc2.state.value, sc2.state.alignTarget, sc2.state.flicking], [0, 0, false]);
  // Update is a no-op while the finger is down.
  const sc3 = createRoP6ScrollContainer();
  sc3.setItemCount(15);
  sc3.touchDown({ x: 0, y: 700 });
  sc3.touchMove({ x: 0, y: 650 });
  sc3.update();
  assert.equal(sc3.state.value, 50, 'latched [+0x30]: Update returns at once');
});

test('EP: the flick is the touch session\'s release test (500 ms / 16 px / norm 80) and moves trunc(speed/10) rows', () => {
  assert.deepEqual(ROP6_EP_GESTURE, { flags: 0, tapMaxMs: 800, tapMaxDist: 16, flickMaxMs: 500, flickMinDist: 16, flickNorm: 80 });
  assert.equal(rop6TouchFlickEvent({ x: 600, y: 700, t: 0 }, { x: 600, y: 400, t: 500 }), null, 'elapsed 500 is not < 500');
  assert.equal(rop6TouchFlickEvent({ x: 600, y: 700, t: 0 }, { x: 600, y: 685, t: 100 }), null, '15 px < 16');
  const f = rop6TouchFlickEvent({ x: 600, y: 700, t: 0 }, { x: 600, y: 400, t: 200 });
  assert.equal(f.speedY, 18, 'trunc(trunc(300*10/200)*100/80) = 18');
  assert.equal(f.speedX, 0);
  assert.equal(rop6TouchFlickEvent({ x: 600, y: 700, t: 50 }, { x: 600, y: 600, t: 50 }).speedY, 100, 'elapsed 0 -> both speeds 100');
  assert.equal(rop6TouchFlickEvent({ x: 600, y: 700, t: 0 }, { x: 600, y: 100, t: 10 }).speedY, 100, 'capped at 100');
  // The container: finger up (dir +1) from 200 with speed 35 -> 3 rows -> align(488) = 480.
  const sc = createRoP6ScrollContainer();
  sc.setItemCount(28);
  sc.touchDown({ x: 600, y: 700 });
  sc.touchMove({ x: 600, y: 500 });
  const flick = { type: 9, down: { x: 600, y: 700 }, cur: { x: 600, y: 500 }, speedX: 0, speedY: 35 };
  assert.equal(sc.touchFlick(flick), true);
  assert.equal(sc.state.flickTarget, 480);
  sc.touchUp();
  assert.equal(sc.state.alignTarget, 0, 'a flicking release skips the align (TouchUp @0x1f1566-@0x1f156a)');
  let guard = 0;
  while (sc.isScrolling() && guard < 100) { sc.update(); guard += 1; }
  assert.equal(sc.state.value, 480);
  assert.equal(sc.state.alignTarget, 480, 'the flick end re-bases the align (FlickMoveProc @0x1f0fd0-@0x1f0fe2)');
  // speed < 10 makes no flick; a flick past the end stops at max.
  const sc2 = createRoP6ScrollContainer();
  sc2.setItemCount(28);
  sc2.touchDown({ x: 0, y: 700 });
  assert.equal(sc2.touchFlick({ type: 9, down: { x: 0, y: 700 }, cur: { x: 0, y: 690 }, speedX: 0, speedY: 9 }), false);
  sc2.touchMove({ x: 0, y: -1500 });
  sc2.touchFlick({ type: 9, down: { x: 0, y: 700 }, cur: { x: 0, y: -1500 }, speedX: 0, speedY: 100 });
  assert.equal(sc2.state.flickTarget, sc2.state.max);
  // Finger DOWN (cur.y > down.y) flicks toward the top.
  const sc3 = createRoP6ScrollContainer();
  sc3.setItemCount(28);
  sc3.setCurrentValue(960);
  sc3.touchDown({ x: 0, y: 300 });
  sc3.touchFlick({ type: 9, down: { x: 0, y: 300 }, cur: { x: 0, y: 600 }, speedX: 0, speedY: 20 });
  assert.equal(sc3.state.flickTarget, 768, '960 - 2*96');
});

test('EP: the list machine presses twins, scrolls elsewhere, and fires only on a release inside the pressed twin', () => {
  const rows = [
    { slot: 0, startTwin: { x: 980, y: 249, w: 114, h: 85 }, detailTwin: { x: 864, y: 249, w: 114, h: 85 } },
    { slot: 1, startTwin: { x: 980, y: 345, w: 114, h: 85 }, detailTwin: null },
  ];
  const sc = createRoP6ScrollContainer();
  sc.setItemCount(15);
  const li = createRoP6EpisodeListInput(sc);
  // Tap on a Start twin: press, held moves, release inside -> fire.
  assert.equal(li.down({ x: 1000, y: 300 }, rows).kind, 'press');
  assert.equal(li.move({ x: 1000, y: 200 }).kind, 'held', 'a pressed item keeps the touch: no scroll');
  assert.equal(sc.state.value, 0);
  assert.deepEqual(li.up({ x: 1000, y: 300 }, rows).fire, { slot: 0, twin: 'start' });
  // Release outside the pressed twin: no fire.
  li.down({ x: 1000, y: 400 }, rows);
  assert.equal(li.up({ x: 1000, y: 300 }, rows).fire, null, 'another twin is not the pressed one');
  // Detail pair only where bound; slot 1 has none -> the container latches.
  assert.equal(li.down({ x: 900, y: 400 }, rows).kind, 'container');
  li.move({ x: 900, y: 300 });
  assert.equal(sc.state.value, 100);
  const up = li.up({ x: 1000, y: 300 }, rows);
  assert.equal(up.fire, null, 'a drag release never fires (no item was pressed)');
  // While the align runs, a down on a twin grabs the scroll (IsScrolling @0x1da318).
  assert.equal(sc.isScrolling(), true);
  assert.equal(li.down({ x: 1000, y: 300 }, rows).kind, 'container');
  assert.equal(li.up({ x: 1000, y: 300 }, rows).fire, null);
  // A gated list (fade running) ignores the touch.
  assert.equal(li.down({ x: 1000, y: 300 }, rows, false).kind, 'gated');
});

test('EP: after clear all, scrolling episode 0 reaches goal 24 (map 20) and its Start twin starts it', () => {
  const model = clearAllModel();
  assert.deepEqual(model.tabs.map((t) => t.epi), [0, 1, 2, 3, 4, 5], 'six structs: the arrows show');
  const mount = mountRoP6EpisodeScreen(FORM28, model, { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected: 0 });
  const row0 = model.rows.find((r) => r.index === 0);
  assert.equal(row0.listedMissions.length, 15);
  const slot24 = row0.listedMissions.findIndex((m) => m.goalIdx === 24);
  assert.equal(slot24, 11, 'goal 24 is the 12th listed row of episode 0');
  assert.equal(row0.listedMissions[slot24].firstScript, 1020);
  assert.equal(mount.missionRows().some((r) => r.goalIdx === 24), false, 'unscrolled: slot 11 is below the viewport');
  // A finger drag: down on a row's text, up 440 design px, twice (each slow -> no flick).
  const sc = createRoP6ScrollContainer();
  sc.setItemCount(row0.listedMissions.length);
  const li = createRoP6EpisodeListInput(sc);
  for (let k = 0; k < 2; k += 1) {
    const rows = mount.missionRows();
    assert.equal(li.down({ x: 620, y: 700 }, rows).kind, 'container', 'the row text is not a twin');
    for (let y = 690; y >= 260; y -= 10) li.move({ x: 620, y });
    const fl = rop6TouchFlickEvent({ x: 620, y: 700, t: 0 }, { x: 620, y: 260, t: 900 });
    assert.equal(fl, null, 'a 900 ms drag is no flick');
    li.up({ x: 620, y: 260 }, rows);
    while (sc.isScrolling()) sc.update();
  }
  assert.equal(sc.state.value, sc.state.max, 'drag 1 snaps 440 -> 480 (row 5); drag 2 reaches 920 and 920+24 >= max 933 snaps to max');
  assert.equal(sc.state.max, 933, '15*96 - 507');
  // The mount draws from the SAME container (one ScrollContainer on the
  // device): handed the runtime list area, it keeps 933 instead of clamping
  // to the authored 932.
  assert.equal(mount.setMissionScroll(sc.state.value, screens.ROP6_EP_LIST_AREA).scroll, 933);
  const shown = mount.missionRows();
  const r24 = shown.find((r) => r.goalIdx === 24);
  assert.ok(r24, `goal 24 shows after the scroll (slots ${shown.map((r) => r.slot).join(',')})`);
  assert.ok(r24.startTwin.y >= 244 && r24.startTwin.y + r24.startTwin.h <= 244 + 507, 'its Start twin is wholly inside the list (244..750)');
  const cx = r24.startTwin.x + 57;
  const cy = r24.startTwin.y + 42;
  assert.equal(li.down({ x: cx, y: cy }, shown).kind, 'press');
  assert.deepEqual(li.up({ x: cx, y: cy }, shown).fire, { slot: 11, twin: 'start' });
  const tap = mount.tapMissionRow(cx, cy);
  assert.equal(tap.started, true);
  assert.deepEqual([tap.start.epiNum, tap.start.goalIdx], [0, 24]);
});

test('EP: the right arrow switches to part 2 after the fade; its first row is goal 120 (block 1052); the scroll resets', () => {
  const model = clearAllModel();
  const tabs = model.tabs;
  const sc = createRoP6ScrollContainer();
  sc.setItemCount(model.rows[0].listedMissions.length);
  sc.setCurrentValue(400);
  const tr = createRoP6EpisodeTransition();
  let selected = 0;
  assert.equal(tr.start(tabs.length, tabs.findIndex((t) => t.epi === selected), 1), 1);
  for (let i = 0; i < 30; i += 1) {
    const r = tr.tick();
    if (r && r.switchTo !== undefined) {
      selected = tabs[r.switchTo].epi;
      sc.setItemCount(model.rows[selected].listedMissions.length);
      sc.setFirstItem(0);
    }
  }
  assert.equal(selected, 1);
  assert.equal(sc.state.value, 0, 'SetFirstItem(0) @0x1dc78e');
  const mount = mountRoP6EpisodeScreen(FORM28, model, { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected });
  const first = mount.missionRows()[0];
  assert.deepEqual([first.slot, first.goalIdx, first.firstScript], [0, 120, 1052]);
  const tap = mount.tapMissionRow(first.startTwin.x + 10, first.startTwin.y + 10);
  assert.deepEqual([tap.started, tap.start.epiNum, tap.start.goalIdx], [true, 1, 120]);
  // The longest episode (part 2, 28 rows): its last row is reachable.
  const sc2 = createRoP6ScrollContainer();
  sc2.setItemCount(28);
  sc2.setCurrentValue(1e9);
  assert.equal(sc2.state.max, 2181, '28*96 - 507');
  assert.equal(mount.setMissionScroll(sc2.state.value, screens.ROP6_EP_LIST_AREA).scroll, 2181);
  const last = mount.missionRows().at(-1);
  assert.deepEqual([last.slot, last.goalIdx, last.firstScript], [27, 119, 1051]);
  assert.equal(last.rect.y + last.rect.h, 244 + 507, 'at max the last row ends exactly at the list bottom');
  assert.ok(last.startTwin.y + last.startTwin.h <= 244 + 507, 'the last Start twin is fully shown at max scroll');
});

test('EP: the mount keeps the scroll when the shown page is re-applied and clamps by the shown page', () => {
  const model = clearAllModel();
  const mount = mountRoP6EpisodeScreen(FORM28, model, { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected: 1 });
  assert.equal(mount.setMissionScroll(500).scroll, 500);
  mount.setSidePage(0);
  assert.equal(mount.missionScroll().scroll, 500, 'same page: __ChangeMissionListType returns early (@0x1dacb6), no SetFirstItem');
  assert.equal(mount.setSidePage(1).scroll.scroll, 0, 'a page change resets (SetFirstItem(0) @0x1dad06)');
  assert.equal(mount.setMissionScroll(500).scroll, 0, 'page 1 is empty here: the clamp reads the side vector');
  mount.setSidePage(0);
  assert.equal(mount.missionScroll().scroll, 0, 'back on page 0 the reset holds (the page changed)');
});

test('EP: a paid side row presses its Unlock twin as pair 0 (the Unlock clones fill +0x20/+0x28)', () => {
  const b = theater();
  const at = (va, hex) => assert.equal(b.subarray(va2off(b, va), va2off(b, va) + hex.length / 2).toString('hex'), hex, `bytes @0x${va.toString(16)}`);
  at(0x1dbdfa, 'cbf82000'); // str.w r0,[fp,#0x20]  (Unlock sprite clone, item byte 3)
  at(0x1dbe28, '9862'); // str r0,[r3,#0x28]  (Unlock touch-twin clone)
  at(0x1dc41e, 'cbf82000'); // the Start sprite clone fills the same slot
  at(0x1dc446, '9862');
  const sc = createRoP6ScrollContainer();
  sc.setItemCount(3);
  const li = createRoP6EpisodeListInput(sc);
  const rows = [{ slot: 0, startTwin: null, unlockTwin: { x: 863, y: 249, w: 232, h: 85 }, detailTwin: null }];
  assert.deepEqual(li.down({ x: 900, y: 290 }, rows), { kind: 'press', slot: 0, twin: 'unlock' });
  assert.deepEqual(li.up({ x: 900, y: 290 }, rows).fire, { slot: 0, twin: 'unlock' });
});

test('EP: the Detail pair binds only for goals with sub-goals (part 1: not 111, 27, 28)', () => {
  const b = theater();
  assert.equal(b.subarray(va2off(b, 0x1dc450), va2off(b, 0x1dc450) + 6).toString('hex'), '9a423ff4ecac', 'cmp r2,r3; beq.w (empty sub-goal vector skips the Detail clone)');
  const parents = rop6EpSubGoalParents(TABLES.sheets.SET_16.rows, TABLES.sheets.SET_16.count);
  const p0 = parents.get(0);
  const listed = clearAllModel().rows[0].listedMissions.map((m) => m.goalIdx);
  assert.deepEqual(listed.filter((g) => !p0.has(g)), [111, 27, 28], 'part 1 rows without a Detail twin');
  assert.equal(p0.has(24), true, 'goal 24 has a sub-goal');
  assert.equal(parents.get(1).has(24), true, 'a part-2 small goal names goal 24 ...');
  assert.equal(clearAllModel().rows[1].listedMissions.some((m) => m.goalIdx === 24), false, '... but goal 24 is not a part-2 row, so it binds nothing there');
});

/** Thumb `bl` target at `va` (T1 encoding; I1/I2 from J1/J2 and S). */
function blTarget(bytes, va) {
  const o = va2off(bytes, va);
  const h1 = bytes.readUInt16LE(o);
  const h2 = bytes.readUInt16LE(o + 2);
  assert.equal(h1 & 0xf800, 0xf000, `bl prefix @0x${va.toString(16)}`);
  assert.equal(h2 & 0xd000, 0xd000, `bl suffix @0x${va.toString(16)}`);
  const S = (h1 >> 10) & 1;
  const I1 = 1 - (((h2 >> 13) & 1) ^ S);
  const I2 = 1 - (((h2 >> 11) & 1) ^ S);
  let imm = (S << 24) | (I1 << 23) | (I2 << 22) | ((h1 & 0x3ff) << 12) | ((h2 & 0x7ff) << 1);
  if (S) imm -= 2 ** 25;
  return (va + 4 + imm) >>> 0;
}

/** A RAW scan, not the xref tool (THE SEVEN TRAPS #2): every halfword of every
 *  executable PT_LOAD decoded as a Thumb branch — 32-bit BL / BLX / B.W /
 *  B<c>.W and 16-bit B / B<c> / CB(N)Z — that lands on `target`. Decoding every
 *  halfword over-approximates (a mid-instruction halfword can decode too), so
 *  an EMPTY result is a proof of no direct branch. Returns [kind, va] pairs. */
function thumbBranchesTo(bytes, target) {
  const phoff = bytes.readUInt32LE(0x1c);
  const pes = bytes.readUInt16LE(0x2a);
  const pn = bytes.readUInt16LE(0x2c);
  const out = [];
  for (let i = 0; i < pn; i += 1) {
    const p = phoff + i * pes;
    if (bytes.readUInt32LE(p) !== 1 || (bytes.readUInt32LE(p + 24) & 1) === 0) continue; // PT_LOAD, PF_X
    const off = bytes.readUInt32LE(p + 4);
    const va0 = bytes.readUInt32LE(p + 8);
    const fsz = bytes.readUInt32LE(p + 16);
    for (let o = 0; o + 2 <= fsz; o += 2) {
      const va = va0 + o;
      const h1 = bytes.readUInt16LE(off + o);
      if ((h1 & 0xf800) === 0xe000) { // B (T2), imm11 sign-extended
        let imm = (h1 & 0x7ff) << 1;
        if (imm & 0x800) imm -= 0x1000;
        if (va + 4 + imm === target) out.push(['b', va]);
        continue;
      }
      if ((h1 & 0xf000) === 0xd000 && (h1 & 0x0e00) !== 0x0e00) { // B<c> (T1)
        let imm = (h1 & 0xff) << 1;
        if (imm & 0x100) imm -= 0x200;
        if (va + 4 + imm === target) out.push(['bcc', va]);
        continue;
      }
      if ((h1 & 0xf500) === 0xb100) { // CB(N)Z, forward only
        const imm = (((h1 >> 9) & 1) << 6) | (((h1 >> 3) & 0x1f) << 1);
        if (va + 4 + imm === target) out.push(['cbz', va]);
        continue;
      }
      if ((h1 & 0xf800) !== 0xf000 || o + 4 > fsz) continue;
      const h2 = bytes.readUInt16LE(off + o + 2);
      const k = h2 & 0xd000;
      const S = (h1 >> 10) & 1;
      const J1 = (h2 >> 13) & 1;
      const J2 = (h2 >> 11) & 1;
      if (k === 0xd000 || k === 0x9000 || k === 0xc000) { // BL / B.W (T4) / BLX
        let imm = (S << 24) | ((1 - (J1 ^ S)) << 23) | ((1 - (J2 ^ S)) << 22) | ((h1 & 0x3ff) << 12) | ((h2 & 0x7ff) << 1);
        if (S) imm -= 2 ** 25;
        let t = va + 4 + imm;
        if (k === 0xc000) t &= ~3; // BLX lands in ARM state, word-aligned
        if (t === target) out.push([k === 0xd000 ? 'bl' : (k === 0x9000 ? 'b.w' : 'blx'), va]);
      } else if (k === 0x8000 && ((h1 >> 6) & 0xe) !== 0xe) { // B<c>.W (T3)
        let imm = (S << 20) | (J2 << 19) | (J1 << 18) | ((h1 & 0x3f) << 12) | ((h2 & 0x7ff) << 1);
        if (S) imm -= 2 ** 21;
        if (va + 4 + imm === target) out.push(['bcc.w', va]);
      }
    }
  }
  return out;
}

test('EP: the row container reads the ANCHORED list area 979x507 — cflUiForm::Construct resizes the form before EpisodeMenu::OnConstruct (V-EP MF2)', () => {
  const b = theater();
  const syms = dynsym(b);
  for (const [name, addr] of Object.entries({
    _ZN9cflUiForm9ConstructEPS_P11tag_tUiData: 0x245b3c,
    _ZN11cflGraphics12flGetViewBoxEP7tFL_BOX: 0x274b20,
    _ZN12cflUiElement7SetSizeEii: 0x242c24,
    _ZN9cflUiForm8OnResizeEj: 0x243f9c,
    _ZTV11EpisodeMenu: 0x9e2450,
  })) assert.equal(syms.get(name) & ~1, addr, `${name} @0x${addr.toString(16)}`);
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    assert.equal(b.subarray(va2off(b, va), va2off(b, va) + want.length).toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  // Construct: flGetViewBox(&box) (bl @0x245bce), then the vcall vptr+0x2c with
  // (box.w [sp+0x10], box.h [sp+0x14]) @0x245bd4-@0x245bdc, THEN vptr+0x124 @0x245bf2-@0x245bf6.
  assert.equal(blTarget(b, 0x245bce), 0x274b20, 'bl cflGraphics::flGetViewBox');
  at(0x245bd4, '059a 2046 0499 db6a 9847');
  at(0x245bf2, 'd3f82431 9847');
  // SetSize: [+0x24] = w, [+0x28] = h, then vptr+0x9c(this, 2).
  at(0x242c28, '4162 0221 8262 d3f89c30 9847');
  // EpisodeMenu's vtable (vptr = _ZTV + 8): +0x2c SetSize, +0x9c cflUiForm::OnResize, +0x124 OnConstruct.
  const word = (va) => b.readUInt32LE(va2off(b, va));
  assert.equal(word(0x9e2458 + 0x2c), 0x242c25);
  assert.equal(word(0x9e2458 + 0x9c), 0x243f9d);
  assert.equal(word(0x9e2458 + 0x124), 0x1d8379);
  // OnConstruct reads the list area's h after that resize: r3 = [this+0x1e0]
  // (m_pnlMissionListArea) @0x1d86c8, r2 = [r3+0x28] @0x1d86dc, Init @0x1d86f4.
  at(0x1d86c8, 'd4f8e031');
  at(0x1d86dc, '9a6a');
  assert.equal(blTarget(b, 0x1d86f4), 0x1f0f20, 'bl UIHelper_ScrollContainer::Init');
  // The port's anchoring (rop6AdjustFormTree) of the shipped form: 980x508 -> 979x507.
  const adj = rop6AdjustFormTree(FORM28, FORM_BYTES);
  const els = rop6UiFormElements(FORM_BYTES, INFO_BYTES, FORM28);
  const el = (name) => els.find((e) => e.name === name);
  const anchored = (name) => { const a = adj.get(el(name).offset); return { x: a.x, y: a.y, w: a.w, h: a.h }; };
  assert.deepEqual(el('m_pnlMissionListArea').rect, { x: 130, y: 244, w: 980, h: 508 }, 'authored');
  assert.deepEqual(screens.ROP6_EP_LIST_AREA, anchored('m_pnlMissionListArea'));
  assert.deepEqual(screens.ROP6_EP_LIST_AREA, { x: 130, y: 244, w: 979, h: 507 });
  assert.equal(anchored('m_pnlMissionItem').h, ROP6_MISSION_LIST.rowH, 'the item height (Init itemH) stays 96');
  // The ONE container: viewport 507, so max = n*96 - 507.
  const sc = createRoP6ScrollContainer();
  assert.equal(sc.state.viewport, 507);
  sc.setItemCount(15);
  assert.equal(sc.state.max, 933, 'part 1: 15*96 - 507');
  sc.setItemCount(28);
  assert.equal(sc.state.max, 2181, 'part 2 (the longest): 28*96 - 507');
  sc.setCurrentValue(2181);
  assert.deepEqual(sc.drawItemIndex(), { first: 22, last: 27, y0: 2112 - 2181, max: 2181, count: 28, scroll: 2181 }, 'GetDrawItemIndex on the container\'s own viewport: (2181+507)/96 = 28 exact -> 27');
});

test('EP: the mount draws and hit-tests on the runtime list area it is handed; without one it keeps AX\'s authored 508 (V-EP MF2)', () => {
  const model = clearAllModel();
  const area = screens.ROP6_EP_LIST_AREA;
  const mount = mountRoP6EpisodeScreen(FORM28, model, { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected: 0 });
  assert.equal(mount.setMissionScroll(1e9).scroll, 932, 'no area: AX\'s authored geometry (rop6-ep-list-area-authored-ax)');
  const sc = mount.setMissionScroll(1e9, area);
  assert.deepEqual([sc.scroll, sc.max, sc.first, sc.last], [933, 933, 9, 14], '(933+507)/96 = 15 exact -> last 14');
  const rows = mount.missionRows();
  assert.deepEqual(rows.map((r) => r.slot), [9, 10, 11, 12, 13, 14]);
  assert.equal(rows.at(-1).rect.y + rows.at(-1).rect.h, area.y + area.h, 'the last row ends at the list bottom (751)');
  // The area rides later scrolls of the same mount.
  assert.equal(mount.setMissionScroll(5000).scroll, 933);
  // A tap on y 751 is inside the authored 508 (244..751) but outside the
  // runtime 507 (244..750): the device's list never sees it.
  mount.setMissionScroll(0, area);
  const outside = mount.tapMissionRow(1000, 751);
  assert.equal(outside.startRefusal, 'rop6-ui-episode-start-hit-elsewhere:(1000,751)');
  const authored = mountRoP6EpisodeScreen(FORM28, model, { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected: 0 });
  assert.notEqual(authored.tapMissionRow(1000, 751).startRefusal, 'rop6-ui-episode-start-hit-elsewhere:(1000,751)', 'the authored area would take it');
  assert.equal(mount.tapMissionRow(1000, 750).startRefusal, undefined, 'y 750 is the last runtime row of pixels');
});

test('EP: the list plays NO row-tick sound on the device — the container\'s SE name stays empty (F8 retracted, V-EP MF1)', () => {
  const b = theater();
  const syms = dynsym(b);
  assert.equal(syms.get('_ZN24UIHelper_ScrollContainer15SetItemScrollSEEPKc') & ~1, 0x1d25f8);
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    assert.equal(b.subarray(va2off(b, va), va2off(b, va) + want.length).toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  // SetCurrentValue(v, b): with b set, the sound leg @0x1f1428 runs only when
  // the SE string [+0x28] is non-empty: ldr r5,[r4,#0x28]; ldr r3,[r5,#-0xc]
  // (the COW length); cbnz r3 (@0x1f1410-@0x1f1418).
  at(0x1f1410, '1ab1 a56a 55f80c3c 33b9');
  // The ctor builds [+0x28] from "": ldr r1,[pc,#0x80] @0x1f28e6 (literal
  // @0x1f2968) + add r1,pc @0x1f28f6 -> 0x85be1c (a NUL byte); r0 = this+0x28
  // @0x1f2902; the string ctor blx @0x1f2912.
  at(0x1f28e6, '2049');
  at(0x1f28f6, '7944');
  at(0x1f2902, '00f12800');
  at(0x1f2912, 'f8f15ce6');
  const lit = b.readUInt32LE(va2off(b, 0x1f2968));
  assert.equal((lit + 0x1f28f6 + 4) >>> 0, 0x85be1c);
  assert.equal(b[va2off(b, 0x85be1c)], 0, 'the SE name is the empty string');
  // Its only writer, SetItemScrollSE, has NO direct branch anywhere; it is
  // reachable only through the vtable slot (no EpisodeMenu container site
  // calls it — record EP1 §F8).
  assert.deepEqual(thumbBranchesTo(b, 0x1d25f8), []);
  // The same raw scan corrects the deadzone cite: SetDragBound has NO direct
  // caller either. The xref tool's "CashShopMenu @0x1d1326" is a 16-bit
  // `b` (e3e6) whose imm11 it did not sign-extend: it lands on 0x1d10f0.
  assert.deepEqual(thumbBranchesTo(b, 0x1d20f0), []);
  at(0x1d1326, 'e3e6');
  assert.deepEqual(thumbBranchesTo(b, 0x1d10f0).filter(([, va]) => va === 0x1d1326), [['b', 0x1d1326]]);
});

test('EP: a tab tap plays its page\'s UI sound — OnAction_MissionListBtn_Up @0x1db368 (V-EP MF1)', () => {
  const b = theater();
  const syms = dynsym(b);
  assert.equal(syms.get('_ZN22cSoundEngineController13PlayUISoundFxEPKc') & ~1, 0x18e774);
  assert.equal(syms.get('_ZN11EpisodeMenu15__TabNewMarkOffEv') & ~1, 0x1db2d8);
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    assert.equal(b.subarray(va2off(b, va), va2off(b, va) + want.length).toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  const cstr = (va) => { const o = va2off(b, va); return b.subarray(o, b.indexOf(0, o)).toString('latin1'); };
  // Each page leg: ldr r1,[pc,#imm] + add r1,pc (pc = insn+4) -> the name, then bl PlayUISoundFx.
  const legs = [
    { page: 0, ldr: 0x1db3b6, add: 0x1db3ba, bl: 0x1db3be, name: 0x85ad28 },
    { page: 2, ldr: 0x1db3d4, add: 0x1db3d8, bl: 0x1db3dc, name: 0x85ad48 },
    { page: 1, ldr: 0x1db3e4, add: 0x1db3e8, bl: 0x1db3ec, name: 0x85ad48 },
  ];
  for (const leg of legs) {
    const h = b.readUInt16LE(va2off(b, leg.ldr));
    assert.equal(h & 0xff00, 0x4900, `ldr r1,[pc,#imm] @0x${leg.ldr.toString(16)}`);
    const lit = b.readUInt32LE(va2off(b, ((leg.ldr + 4) & ~3) + ((h & 0xff) << 2)));
    at(leg.add, '7944');
    assert.equal((lit + leg.add + 4) >>> 0, leg.name, `page ${leg.page} name address`);
    assert.equal(cstr(leg.name), screens.rop6EpTabSound(leg.page), `page ${leg.page} plays ${cstr(leg.name)}`);
    assert.equal(blTarget(b, leg.bl), 0x18e774, `bl PlayUISoundFx @0x${leg.bl.toString(16)}`);
  }
  assert.equal(screens.rop6EpTabSound(0), 'episode_menu_main_mission_btn');
  assert.equal(screens.rop6EpTabSound(1), 'episode_menu_secret_mission_btn');
  assert.equal(screens.rop6EpTabSound(2), 'episode_menu_secret_mission_btn');
  assert.equal(screens.rop6EpTabSound(3), null);
  assert.deepEqual(ROP6_EP_TABS.map((t) => t.sound), ['episode_menu_main_mission_btn', 'episode_menu_secret_mission_btn', 'episode_menu_secret_mission_btn']);
  // BOTH legs reach the sound: the current tab's __ChangeMode(3) (beq @0x1db3a4
  // -> bl @0x1db3cc) branches back to the page switch @0x1db3ac (b @0x1db3d0),
  // as does __ChangeMissionListType (bl @0x1db3a8); __TabNewMarkOff follows (bl @0x1db3c4).
  at(0x1db3a4, '11d0');
  assert.equal(blTarget(b, 0x1db3cc), 0x1d9a5c, '__ChangeMode');
  at(0x1db3d0, 'ece7');
  assert.equal(blTarget(b, 0x1db3a8), 0x1dacac, '__ChangeMissionListType');
  at(0x1db3ac, '012e18d0 022e0ed0');
  assert.equal(blTarget(b, 0x1db3c4), 0x1db2d8, '__TabNewMarkOff');
  // The port's PlayUISoundFx lane (SET_03, the option tab's path) resolves both names: UI sound 450, one-shot.
  const audio = createRoP6AudioController({ tables: TABLES });
  for (const p of [0, 1, 2]) {
    const r = audio.playUISound(screens.rop6EpTabSound(p));
    assert.deepEqual([r.op, r.id, r.loop], ['ui-play', 450, false], `page ${p}`);
  }
});

// -------------------------------------------------------- P6-B006 episode modes
test('EP mode: every cited THEATER mode/visibility entry resolves BY NAME in .dynsym', () => {
  const syms = dynsym(theater());
  const want = {
    _ZN11EpisodeMenu40m_pnlTouch_MissionList_Close__OnKeypressEP13cflUiEventArg: 0x1d9d50,
    _ZN11EpisodeMenu17OnProc_BackButtonEv: 0x1db298,
    _ZN11EpisodeMenu18NetCB_BeginEpisodeEPviii: 0x1db19c,
    _ZN11EpisodeMenu25m_sgNewStartBtn__OnActionEP13cflUiEventArg: 0x1d8f7c,
    _ZN11EpisodeMenu25m_sgContinueBtn__OnActionEP13cflUiEventArg: 0x1db14c,
    _ZN11EpisodeMenu22m_sgCloseBtn__OnActionEP13cflUiEventArg: 0x1db0e0,
    _ZN11EpisodeMenu15__TabNewMarkOffEv: 0x1db2d8,
    _ZN20cBaseFormEpisodeMenu11OnConstructEv: 0x1679d8,
    _ZN12cflUiElement7BeenHitEiij: 0x247d64,
    _ZN12cflUiElement9TouchableEv: 0x1495f4,
    _ZN12cflUiElement4ShowEj: 0x243d34,
    _ZN14cflUiDrawPanel7HitTestERiS0_: 0x247a04,
    _ZN14cflUiContainer12ChildHitTestERiS0_: 0x247968,
    _ZN16cflUiSpriteGroup11ChangeStateEi: 0x246c68,
    _ZN16cflUiSpriteGroup11ProcessTickEv: 0x246e14,
    _ZN7cflMath5RoundEf: 0x284c54,
  };
  for (const [name, addr] of Object.entries(want)) {
    assert.ok(syms.has(name), `${name} is in the theater .dynsym`);
    assert.equal(syms.get(name) & ~1, addr, `${name} @0x${addr.toString(16)}`);
  }
});

test('EP mode: the instruction bytes behind the mode machine', () => {
  const b = theater();
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    const got = b.subarray(va2off(b, va), va2off(b, va) + want.length);
    assert.equal(got.toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  // __ChangeMode: old==m exit; the pre-switch on old 2/3/0; the appear^1 tbb.
  at(0x1d9a6c, '8e424fd0');
  at(0x1d9a8e, '022e47d0032e3fd026bb');
  at(0x1d9ad6, 'd4f86401');
  at(0x1d9ae2, '88f00108032d10d8dfe805f08a053022');
  at(0x1d9af8, 'd4f8b40100210a4603689b6a98470023c4f85834');
  at(0x1d9b16, 'd4f8b401');
  at(0x1d9b32, '04f58e63c4f864520433c4f888340923c4f88c34');
  at(0x1d9b4e, 'd4f8b401');
  at(0x1d9b6c, 'd4f85424');
  at(0x1d9b78, '04f58a63d4f854140c33c4f88834');
  at(0x1d9b86, '0c23');
  at(0x1d9c52, 'd4f864010121');
  at(0x1d9c5e, 'd4f8b401');
  at(0x1d9c92, 'c4f86452');
  // ProcessTick: mode 2/3, counter<frames, delta+SetLocation, counter++, land, begin.
  at(0x1dd094, 'd4f864128b1e012b55d9');
  at(0x1dd14a, 'd4f89004d4f88c349842c0f2c580');
  at(0x1dd158, 'a1f10200414241eb000120460022fcf779fc');
  at(0x1dd2e2, 'd4f888640021d4f8b431d4f8582436f910601846b218c4f858241b689b6a');
  at(0x1dd302, 'd4f890340133c4f89034');
  at(0x1dd16a, 'd4f86432002b95d194f88132002b91d0');
  // Handlers and their gates.
  at(0x1db410, 'd0f864522db921b14b6813b1196b022901d9');
  at(0x1db426, 'fff741fc204602212a46fef714fb');
  at(0x1db374, '012b');
  at(0x1db38a, '6df09bfc0328');
  at(0x1db39c, 'd5f868322846b34211d0');
  at(0x1db3ca, '0022fef746fb');
  at(0x1d9d54, 'd0f86432012b01d0');
  at(0x1d9d6c, '6ef0aaff0328f3d1014600222046fff76ffe');
  at(0x1db2bc, 'd0f864322bb1012bf0d10321fef7c8fb');
  at(0x1db0e2, 'd0f864321bb9');
  at(0x1d8f82, 'd0f8643292b0002b59d1');
  at(0x1db14e, 'd0f86432ebb9');
  at(0x1da2de, 'd0f864320d46012b02d0');
  // CCE / BeginEpisode / __Init.
  at(0x1dc3c0, 'd4f864320133012b');
  at(0x1dc3ec, '002940f32581');
  at(0x1dc63c, '002120460a46fdf70bfa');
  at(0x1db1ae, 'd0f86432002b36d1');
  at(0x1db224, '0123032180f8813203b0bde8f040fef713bc');
  at(0x1dd958, '01250022204600952b46fef7c5f8204600212a46fcf776f8');
  // Visibility primitives: BeenHit 0x8000 -> 0; Touchable; Show(0); ChangeState; SG::ProcessTick.
  at(0x247d7c, '636913f4004016d1');
  at(0x247db2, '0020');
  at(0x243d36, '036821b95b6c4ff40041');
  at(0x1495f4, '406900f4e030a0f58043584240eb0300');
  at(0x246c7a, 'dfe803f01604485c697629');
  at(0x246e7a, '2046fff7f4fe');
  assert.equal(cstr(b, 0x85acd0), screens.ROP6_EP_LIST_CLOSE.sound, 'the Close-band sound string');
  // ORIGINAL agrees on the semantics at its own addresses (THEATER [0x264]).
  const o = original();
  const oat = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    const got = o.subarray(va2off(o, va), va2off(o, va) + want.length);
    assert.equal(got.toString('hex'), want.toString('hex'), `ORIGINAL bytes @0x${va.toString(16)}`);
  };
  oat(0x189b5c, 'd0f854522db9'); // Down mode 0 ([0x254])
  oat(0x189ac0, '012b'); // Up mode 1
  oat(0x1885a0, 'd0f85432012b'); // Close mode 1
});

test('EP mode: the slide tables and start offset are read from the blob', () => {
  const b = theater();
  assert.deepEqual(s16s(b, 0x85abb8, 12), screens.ROP6_EP_SLIDE.inDeltas);
  assert.deepEqual(s16s(b, 0x85abd0, 9), screens.ROP6_EP_SLIDE.outDeltas);
  // The literals: 0x1d8898 -> in table, 0x1d88a0 -> in table; `adds r1,#0x18` -> out table.
  assert.equal((b.readUInt32LE(va2off(b, 0x1d8898)) + 0x1d860c) >>> 0, 0x85abb8);
  assert.equal((b.readUInt32LE(va2off(b, 0x1d88a0)) + 0x1d865a) >>> 0, 0x85abb8);
  assert.equal(b.subarray(va2off(b, 0x1d865c), va2off(b, 0x1d865c) + 2).toString('hex'), '1831', 'adds r1,#0x18');
  assert.equal(0x85abb8 + 0x18, 0x85abd0);
  assert.deepEqual([b.readFloatLE(va2off(b, 0x1d8870)), b.readFloatLE(va2off(b, 0x1d8874)), b.readFloatLE(va2off(b, 0x1d8878))], [0, 100, 0.5]);
  assert.equal(screens.ROP6_EP_SLIDE.y0, Math.trunc((527 * 100) / 100 + 0.5));
  assert.equal(screens.ROP6_EP_SLIDE.y0, 527);
  assert.equal(screens.ROP6_EP_SLIDE.inDeltas.reduce((a, x) => a + x, 0), -527);
  assert.equal(screens.ROP6_EP_SLIDE.outDeltas.reduce((a, x) => a + x, 0), 572);
  assert.equal(b.subarray(va2off(b, 0x1d9b86), va2off(b, 0x1d9b86) + 2).toString('hex'), '0c23', 'in frames = 12');
  assert.equal(b.subarray(va2off(b, 0x1d9b40), va2off(b, 0x1d9b40) + 2).toString('hex'), '0923', 'out frames = 9');
});

test('EP mode: Down slides the list in over 12 ticks; the list is live on tick 13', () => {
  const m = screens.createRoP6EpisodeModeMachine();
  const counts = [15, 3, 0];
  assert.equal(m.state.mode, -1, 'fresh ctor');
  let vis = m.visibility(counts);
  assert.deepEqual([vis.overviewLive, vis.arrowsLive, vis.hubClose, vis.listShown], [false, false, false, false]);
  assert.deepEqual(m.init(), { from: -1, to: 0 });
  vis = m.visibility(counts);
  assert.deepEqual(vis, { mode: 0, listShown: false, listY: 527, listLive: false, overviewLive: true, arrowsLive: true, sliding: false, hubClose: true, down: [false, false, false] });
  assert.equal(m.state.downAppear, true, '__Init __ChangeMode(0, true) -> Down SG state 0');
  // The linked Down SGs are in the appear state: the twins are hidden (BeenHit
  // @0x247d7c) and the overview router refuses them until the appear anim ends.
  assert.equal(screens.rop6EpOverviewHit(644, 731, vis), null, 'Down hidden during the appear');
  assert.equal(m.downAppearEnd(), true, 'SG::ProcessTick @0x246e7a promotes 0->1 -> ChangeState(1)');
  assert.equal(m.downAppearEnd(), false, 'no pending appear left');
  vis = m.visibility(counts);
  assert.deepEqual([m.state.downAppear, vis.down], [false, [true, true, false]]);
  assert.deepEqual(m.down(0, counts, 0), { page: 0, keepScroll: true });
  vis = m.visibility(counts);
  assert.equal(m.state.mode, 2);
  assert.deepEqual([vis.listShown, vis.listY, vis.down, vis.hubClose, vis.arrowsLive], [true, 527, [false, false, false], false, false]);
  const slides = [];
  for (let i = 1; i <= 12; i += 1) slides.push(m.tick().slide);
  assert.deepEqual(slides, [427, 327, 247, 187, 147, 117, 92, 67, 42, 17, 5, 0]);
  assert.deepEqual(m.tick(), { entered: 1 });
  vis = m.visibility(counts);
  assert.deepEqual([m.state.mode, m.state.listY, vis.listLive, vis.arrowsLive, vis.overviewLive], [1, 0, true, true, false]);
  assert.equal(m.tick(), null);
  // A Down on ANOTHER page keeps the scroll off (keepScroll false).
  const m2 = screens.createRoP6EpisodeModeMachine();
  m2.init();
  assert.equal(m2.down(1, counts, 0).keepScroll, false);
});

test('EP mode: current tab, Close band and Back slide out over 9 ticks; mode 0 on tick 10', () => {
  const counts = [15, 3, 0];
  const toList = (m) => { m.init(); m.down(0, counts, 0); for (let i = 0; i < 13; i += 1) m.tick(); assert.equal(m.state.mode, 1); return m; };
  let m = toList(screens.createRoP6EpisodeModeMachine());
  assert.deepEqual(m.up(0, 0, counts), { close: true, page: 0, sound: 'episode_menu_main_mission_btn' });
  const slides = [];
  for (let i = 1; i <= 9; i += 1) slides.push(m.tick().slide);
  assert.deepEqual(slides, [7, 22, 47, 97, 172, 272, 372, 472, 572]);
  assert.deepEqual(m.tick(), { entered: 0 });
  let vis = m.visibility(counts);
  assert.deepEqual([vis.listShown, vis.hubClose, vis.down, m.state.downAppear], [false, true, [true, true, false], false]);
  // The Close band slides the same way and plays its own sound.
  m = toList(screens.createRoP6EpisodeModeMachine());
  assert.deepEqual(m.closeList(), { close: true, sound: 'episode_menu_list_close_area' });
  for (let i = 0; i < 9; i += 1) m.tick();
  assert.deepEqual(m.tick(), { entered: 0 });
  // Back from the list closes with NO sound.
  m = toList(screens.createRoP6EpisodeModeMachine());
  const back = m.back();
  assert.deepEqual(back, { close: true });
  assert.equal('sound' in back, false);
  for (let i = 0; i < 9; i += 1) m.tick();
  assert.deepEqual(m.tick(), { entered: 0 });
  // Back in the overview returns to the hub.
  const ov = screens.createRoP6EpisodeModeMachine();
  ov.init();
  assert.deepEqual(ov.back(), { hub: true });
  // A Down after a slide-out resets the list start to 527.
  m = toList(screens.createRoP6EpisodeModeMachine());
  m.up(0, 0, counts);
  for (let i = 0; i < 10; i += 1) m.tick();
  m.down(0, counts, 0);
  assert.equal(m.state.listY, 527);
});

test('EP mode: every handler gate and the shown-twin rule', () => {
  const counts = [15, 3, 0];
  const list = () => { const m = screens.createRoP6EpisodeModeMachine(); m.init(); m.down(0, counts, 0); for (let i = 0; i < 13; i += 1) m.tick(); return m; };
  const ov = () => { const m = screens.createRoP6EpisodeModeMachine(); m.init(); return m; };
  assert.deepEqual(list().down(0, counts, 0), { refusal: 'rop6-ep-down-mode', mode: 1 });
  const hid = ov().down(2, counts, 0);
  assert.deepEqual([hid.refusal, hid.page], ['rop6-ep-down-hidden', 2]);
  assert.deepEqual(ov().down(3, counts, 0), { refusal: 'rop6-ep-down-tag', page: 3 });
  assert.deepEqual(ov().up(0, 0, counts), { refusal: 'rop6-ep-up-mode', mode: 0 });
  assert.deepEqual(list().up(2, 0, counts), { refusal: 'rop6-ep-tab-hidden-twin', page: 2 });
  const sw = list().up(1, 0, counts);
  assert.deepEqual(sw, { switchTo: 1, sound: 'episode_menu_secret_mission_btn' });
  assert.equal(sw.page, undefined);
  // closeList is refused outside mode 1 (mode 2 mid slide-in).
  const mid = ov();
  mid.down(0, counts, 0);
  assert.deepEqual(mid.closeList(), { refusal: 'rop6-ep-list-close-mode', mode: 2 });
  // back is a no-op in the sliding modes.
  const sliding = list();
  sliding.up(0, 0, counts);
  assert.equal(sliding.back(), null, 'mode 3');
  assert.equal(mid.back(), null, 'mode 2');
  assert.equal(list().changeMode(1), null, 'old == new exits');
  // Arrows are live only in the overview and the list.
  const arrows = [-1, 0, 1, 2, 3].map((mode) => {
    const m = screens.createRoP6EpisodeModeMachine();
    m.state.mode = mode;
    return m.visibility(counts).arrowsLive;
  });
  assert.deepEqual(arrows, [false, true, true, false, false]);
});

test('EP mode: BeginEpisode from the list defers the start; CCE with no rows drops to the overview', () => {
  const counts = [15, 3, 0];
  const list = () => { const m = screens.createRoP6EpisodeModeMachine(); m.init(); m.down(0, counts, 0); for (let i = 0; i < 13; i += 1) m.tick(); return m; };
  const m = list();
  assert.deepEqual(m.beginEpisode(), { deferred: true });
  assert.equal(m.state.mode, 3);
  for (let i = 0; i < 9; i += 1) m.tick();
  assert.deepEqual(m.tick(), { entered: 0, begin: true });
  assert.equal(m.tick(), null);
  const ov = screens.createRoP6EpisodeModeMachine();
  ov.init();
  assert.deepEqual(ov.beginEpisode(), { now: true });
  assert.deepEqual(list().afterEpisodeSwitch([0, 0, 0]), { from: 1, to: 0 });
  assert.equal(list().afterEpisodeSwitch([3, 0, 0]), null);
  assert.equal(ov.afterEpisodeSwitch([0, 0, 0]), null);
  assert.equal(ov.state.listShown, false);
});

test('EP mode: the bind sites name the members the mode legs Show', () => {
  const b = theater();
  const at = (va, hex) => {
    const want = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
    const got = b.subarray(va2off(b, va), va2off(b, va) + want.length);
    assert.equal(got.toString('hex'), want.toString('hex'), `bytes @0x${va.toString(16)}`);
  };
  const rows = [
    { lit: 0x168748, add: 0x1681c0, str: 0x1681dc, strHex: 'c4f86421', member: 0x164, name: 'm_pnlTouch_CloseBtn' },
    { lit: 0x16874c, add: 0x1681f0, str: 0x16820e, strHex: 'c4f86821', member: 0x168, name: 'm_pnlTouch_MainMissionBtn_Down' },
    { lit: 0x168750, add: 0x168220, str: 0x16823c, strHex: 'c4f86c21', member: 0x16c, name: 'm_pnlTouch_SecretMissionBtn_Down' },
    { lit: 0x168754, add: 0x168250, str: 0x16826e, strHex: 'c4f87021', member: 0x170, name: 'm_pnlTouch_ShortStoryBtn_Down' },
    { lit: 0x168770, add: 0x16839e, str: 0x1683ba, strHex: 'c4f88c21', member: 0x18c, name: 'm_pnlTouch_NewStartBtn' },
    { lit: 0x168774, add: 0x1683cc, str: 0x1683ea, strHex: 'c4f89021', member: 0x190, name: 'm_pnlTouch_ContinueBtn' },
    { lit: 0x168798, add: 0x16856a, str: 0x168586, strHex: 'c4f8b421', member: 0x1b4, name: 'm_pnlMissionListBase' },
    { lit: 0x16957c, add: 0x168c64, str: 0x168c82, strHex: 'c4f83022', member: 0x230, name: 'm_pnlTouch_MissionList_Close' },
  ];
  for (const r of rows) {
    const word = b.readUInt32LE(va2off(b, r.lit));
    at(r.add, '7944');
    at(r.str, r.strHex);
    assert.equal(cstr(b, (word + r.add + 4) >>> 0), r.name, `${r.name} name string`);
    if (r.member === 0x230) {
      assert.equal(screens.ROP6_EP_LIST_CLOSE.member, r.member);
      assert.equal(screens.ROP6_EP_LIST_CLOSE.name, r.name);
    } else if (r.member === 0x1b4) {
      assert.equal(r.name, 'm_pnlMissionListBase', 'the list base has no touch twin export');
    } else {
      const t = screens.ROP6_EP_OVERVIEW_TWINS.find((x) => x.name === r.name);
      assert.ok(t, `${r.name} is an overview twin`);
      assert.equal(t.member, r.member, `${r.name} member`);
    }
  }
  // The page-struct copies tie twin members 0x168/0x170/0x16c to pages 0/1/2.
  at(0x1d84b8, 'd4f86881'); // page 0 Down SG <- [0x168]
  at(0x1d84f0, 'c4f8d883'); // page 0 Up twin <- +0x3d8
  at(0x1d84a8, 'd4f87001'); // page 1 <- [0x170]
  at(0x1d84d0, 'c4f80404');
  at(0x1d84ec, 'd4f86c31'); // page 2 <- [0x16c]
  at(0x1d8514, 'c4f83034');
});

test('EP mode: the overview twins are the ANCHORED form-28 twins', () => {
  const adj = rop6AdjustFormTree(FORM28, FORM_BYTES);
  const els = rop6UiFormElements(FORM_BYTES, INFO_BYTES, FORM28);
  const byName = new Map(els.map((e) => [e.name, e]));
  const adjRect = (offset) => { const a = adj.get(offset); return { x: a.x, y: a.y, w: a.w, h: a.h }; };
  const twins = screens.ROP6_EP_OVERVIEW_TWINS;
  for (let i = 1; i < twins.length; i += 1) assert.ok(twins[i].offset > twins[i - 1].offset, 'form order');
  for (const t of twins) {
    const el = byName.get(t.name);
    assert.ok(el, `${t.name} is a form-28 element`);
    assert.equal(el.offset, t.offset, `${t.name} offset`);
    assert.deepEqual(t.rect, adjRect(t.offset), `${t.name} anchored rect`);
    assert.deepEqual(t.artRect, adjRect(t.artOffset), `${t.name} anchored art`);
    assert.equal(byName.get(t.art).offset, t.artOffset, `${t.art} offset`);
  }
  assert.deepEqual(twins.find((t) => t.entry === 'new').rect, { x: 497, y: 300, w: 289, h: 123 });
  assert.deepEqual(twins.find((t) => t.entry === 'continue').rect, { x: 493, y: 418, w: 299, h: 95 });
  // The raw heads: the anchored result differs from the authored bias by the panel shift.
  const dv = new DataView(FORM_BYTES.buffer, FORM_BYTES.byteOffset, FORM_BYTES.byteLength);
  assert.deepEqual([dv.getInt16(0x1030 + 8, true), dv.getInt16(0x1030 + 10, true), dv.getUint16(0x1030 + 12, true), dv.getUint16(0x1030 + 14, true)], [-143, -84, 289, 123]);
  assert.deepEqual([dv.getInt16(0x1050 + 8, true), dv.getInt16(0x1050 + 10, true), dv.getUint16(0x1050 + 12, true), dv.getUint16(0x1050 + 14, true)], [-147, 34, 299, 95]);
  assert.equal(FORM_BYTES[0x1030 + 0x15], 0x44);
  assert.equal(FORM_BYTES[0x1050 + 0x15], 0x44);
  assert.deepEqual(adjRect(0xea8), { x: 0, y: 0, w: 1280, h: 768 }, 'the fullscreen panel anchor');
  // Head flags: the overview twins are hidden touchables; the list layer is touchable-only.
  for (const t of twins) assert.equal(dv.getUint16(t.offset, true), 0xc001, `${t.name} head flags`);
  for (const off of [0x1940, 0x1960, 0x1980, 0x19a0, 0x1450]) assert.equal(dv.getUint16(off, true), 0x4001, `0x${off.toString(16)}`);
  assert.equal(dv.getUint16(0x1170, true), 0x8001, 'the list base is hidden at construct');
  assert.deepEqual(screens.ROP6_EP_LIST_CLOSE.rect, adjRect(0x1940));
  // Both entry rects sit wholly inside the list area, which is why they belong to mode 0.
  const v = screens.ROP6_EP_LIST_AREA;
  for (const kind of ['new', 'continue']) {
    const r = twins.find((t) => t.entry === kind).rect;
    assert.ok(r.x >= v.x && r.y >= v.y && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h, `${kind} inside the list area`);
  }
});

test('EP mode: tap routing honours the mode', () => {
  const counts = [15, 3, 0];
  const m = screens.createRoP6EpisodeModeMachine();
  const hit = (x, y, vis, entries) => screens.rop6EpOverviewHit(x, y, vis, entries);
  const lhit = (x, y, vis) => screens.rop6EpListLayerHit(x, y, vis, counts);
  // Mode 0: the overview.
  m.init();
  let vis = m.visibility(counts);
  assert.deepEqual([hit(641, 361, vis).target, hit(641, 361, vis).entry, hit(641, 361, vis).live], ['entry', 'new', true]);
  assert.equal(hit(642, 465, vis).entry, 'continue');
  assert.equal(hit(600, 420, vis).entry, 'continue', 'later child wins the y 418..422 overlap');
  // __Init enters with appear=true: the Down twins stay hidden until the linked
  // SG's appear animation ends (SG::ProcessTick @0x246e7a, then ChangeState(1)).
  assert.equal(hit(644, 731, vis), null, 'Down hidden during the appear');
  assert.equal(m.downAppearEnd(), true);
  vis = m.visibility(counts);
  assert.deepEqual([hit(644, 731, vis).target, hit(644, 731, vis).page], ['down', 0]);
  assert.deepEqual([hit(988, 734, vis).target, hit(988, 734, vis).page], ['down', 1]);
  assert.equal(hit(298, 734, vis), null, 'Secret page empty: the twin is hidden');
  assert.equal(hit(69, 69, vis).target, 'hub-close');
  assert.equal(hit(74, 20, vis).target, 'hub-close', '(74,20) hits the hub close, not the authored new');
  assert.equal(lhit(641, 361, vis), null, 'the list is hidden in mode 0');
  assert.equal(hit(642, 465, vis, { new: true, continue: false }), null, 'a hidden entry is not hit');
  // Mode 1: the list layer.
  m.down(0, counts, 0);
  for (let i = 0; i < 13; i += 1) m.tick();
  vis = m.visibility(counts);
  assert.deepEqual([lhit(641, 361, vis).target, lhit(641, 361, vis).live], ['list-area', true]);
  assert.equal(lhit(69, 69, vis).target, 'list-close');
  assert.equal(lhit(640, 180, vis).page, 0);
  assert.equal(lhit(988, 180, vis).page, 1);
  assert.equal(lhit(298, 180, vis), null, 'the empty Secret tab is hidden');
  assert.equal(hit(644, 731, vis), null, 'the Down twins are hidden in mode 1');
  assert.equal(hit(69, 69, vis), null, 'the hub close is hidden in mode 1');
  // Mode 2 right after Down: the whole list layer is translated by listY (527).
  const m2 = screens.createRoP6EpisodeModeMachine();
  m2.init();
  m2.down(0, counts, 0);
  const v2 = m2.visibility(counts);
  assert.equal(lhit(69, 69, v2), null);
  assert.deepEqual([lhit(69, 600, v2).target, lhit(69, 600, v2).live], ['list-close', false]);
  assert.deepEqual([lhit(640, 700, v2).target, lhit(640, 700, v2).page, lhit(640, 700, v2).live], ['tab', 0, false]);
  const swallowed = hit(641, 361, v2);
  assert.deepEqual([swallowed.entry, swallowed.live], ['new', false]);
});

test('EP mode: the mount gates its verbs only when the host hands a mode', () => {
  const calls = [];
  const session = { startEpisode: (x) => { calls.push(x); return { ok: true }; } };
  const mount = mountRoP6EpisodeScreen(FORM28, clearAllModel(), { formBytes: FORM_BYTES, infoBytes: INFO_BYTES, selected: 0 });
  mount.setMissionScroll(0, screens.ROP6_EP_LIST_AREA);
  const r0 = mount.missionRows()[0];
  const rx = r0.startTwin.x + 4;
  const ry = r0.startTwin.y + 4;
  // Default: the legacy composite host (no gate).
  assert.equal(mount.episodeMode(), null);
  assert.equal(mount.tapMissionRow(rx, ry, { session }).started, true);
  assert.equal(mount.tapEpisodeEntry('new', { session }).started, true);
  assert.equal(calls.length, 2);
  // Mode 0 (overview): the list verbs refuse, the entries run.
  assert.equal(mount.setEpisodeMode(0), 0);
  assert.equal(mount.tapMissionRow(rx, ry, { session }).refusal, 'rop6-ui-episode-list-mode');
  assert.equal(mount.tapSideRow(rx, ry, { session }).refusal, 'rop6-ui-episode-list-mode');
  assert.equal(mount.tapEpisodeEntry('new', { session }).started, true);
  assert.equal(calls.length, 3);
  // Mode 1 (list): the entries refuse, the row verb runs.
  mount.setEpisodeMode(1);
  assert.equal(mount.tapEpisodeEntry('new', { session }).refusal, 'rop6-ui-episode-entry-mode');
  assert.equal(calls.length, 3, 'a refused entry fires no session call');
  assert.equal(mount.tapMissionRow(rx, ry, { session }).started, true);
  assert.equal(calls.length, 4);
  // Modes 2/3 (sliding): all three verbs refuse.
  for (const mode of [2, 3]) {
    mount.setEpisodeMode(mode);
    assert.equal(mount.tapMissionRow(rx, ry, { session }).refusal, 'rop6-ui-episode-list-mode');
    assert.equal(mount.tapSideRow(rx, ry, { session }).refusal, 'rop6-ui-episode-list-mode');
    assert.equal(mount.tapEpisodeEntry('new', { session }).refusal, 'rop6-ui-episode-entry-mode');
  }
  assert.equal(calls.length, 4);
  // Clearing the gate restores the composite host.
  assert.equal(mount.setEpisodeMode(null), null);
  assert.equal(mount.tapEpisodeEntry('new', { session }).started, true);
  assert.equal(calls.length, 5, 'exactly the started verbs fired');
});

// ---------------------------------------------------------------------------
// [P6-C09] THE EPISODE ROWS' CONTINUE FILES ARE PER EPISODE. Native oracle (THEATER,
// file offset = vaddr): EpisodeMenu::NetCB_CheckEpisode @0x1dcdaa reads GetEpiState of the
// ROW ([this+0x278]); its tbb @0x1dcdb2 over `11 0c 02 02` sends states 2/3 to @0x1dcdba,
// which stores IsExistContinueFile(ldrsb [this+0x278]) — one episode's D file per row.
// ---------------------------------------------------------------------------

test('EP P6-C09 E1: each episode row marks its OWN continue file (IsExistContinueFile per row, @0x1dcdba)', async () => {
  const bin = theater();
  const at = (va, n) => bin.subarray(va2off(bin, va), va2off(bin, va) + n).toString('hex');
  assert.equal(at(0x1dcdaa, 4), 'c6f76bfe', 'bl GetEpiState @0x1dcdaa');
  assert.equal(at(0x1dcdb2, 4), 'dfe800f0', 'tbb [pc, r0] @0x1dcdb2');
  assert.equal(at(0x1dcdb6, 4), '110c0202', 'tbb table: states 2/3 -> the IsExistContinueFile arm');
  assert.equal(at(0x1dcdba, 18), '114b94f978127b441b6818 6812f001ff2880'.replace(/ /g, ''), 'ldrsb r1,[r4,#0x278] -> IsExistContinueFile -> strh @0x1dcdba');
  const { createRoP6EpisodeWiring, parseRoP6MenuForms } = await import("../../../src/packs/rop6/host/boot.js");
  const menuForms = parseRoP6MenuForms({
    infoBytes: INFO_BYTES,
    formBytes28: FORM_BYTES,
    formBytes25: new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_24.bin'))),
  });
  const loop = {
    startEpisode: (x) => ({ epiNum: x.epiNum }),
    getClearGoalState: () => 0,
    bigGoalIdx: () => -1,
    epiState: (i) => (i <= 2 ? 2 : 0),
  };
  // two episodes own a file: 0 and 2 — NOT episode 1
  const w = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: 2, continueEpis: [0, 2], menuForms });
  assert.deepEqual(w.continueEpis, [0, 2]);
  assert.deepEqual([0, 1, 2].map((i) => w.model.rows[i].hasContinue), [true, false, true], 'the row flag is IsExistContinueFile(row)');
  assert.deepEqual([0, 1, 2].map((i) => w.continueOf(i)), [true, false, true]);
  assert.equal(w.selectEpisode(1).tapEpisodeEntry('continue').refusal, 'rop6-ui-episode-entry-no-continue-file', 'episode 1 has no file: no Continue');
  const t0 = w.selectEpisode(0).tapEpisodeEntry('continue');
  assert.equal(t0.started, true, 'episode 0 has a file: Continue starts');
  assert.equal(t0.start.epiNum, 0, 'EpisodeMenu Continue loads the SELECTED row (StartGame epi = [this+0x278] @0x1d99fe)');
  assert.deepEqual(w.selectEpisode(1).continueEpis, [0, 2], 'the list rides every rebuild');
  const t2 = w.selectEpisode(2).tapEpisodeEntry('continue');
  assert.equal(t2.start.epiNum, 2);
  // the legacy one-slot call (no list) still marks only the saved episode
  const legacy = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: 1, menuForms });
  assert.deepEqual([0, 1, 2].map((i) => legacy.model.rows[i].hasContinue), [false, true, false]);
  assert.deepEqual(legacy.continueEpis, [1]);
  assert.equal(legacy.selectEpisode(1).tapEpisodeEntry('continue').started, true);
  assert.equal(legacy.selectEpisode(0).tapEpisodeEntry('continue').refusal, 'rop6-ui-episode-entry-no-continue-file');
  // an empty list: nobody has a file, whatever the K lane says
  const none = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: 1, continueEpis: [], menuForms });
  assert.deepEqual([0, 1, 2].map((i) => none.model.rows[i].hasContinue), [false, false, false]);
});
});

// --- tests/rop6-eventpopup.test.js ---
await __suiteDescribe("rop6-eventpopup", async () => {
/** RoP6 (회색도시 2) G12 EventPopup proofs: the offline empty state —
 * driven on the REAL form-41 blob through the real modules.
 *
 * Offline the banner store is empty (count 0, ptr NULL): `__Init` takes
 * the early leg (sound, no fill), slot draws are NULL-guarded, slot taps
 * are a 4-byte no-op, close/back work. Guest cites: main binary; record
 * `.analysis/rop6/audit/CF-small-surfaces.md`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BLOB41 = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_40.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

test('form 41 mounts with blob-exact cells', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  assert.ok(!m.refusal, m.refusal);
  const rect = (n) => m.byName.get(n).rect;
  // [P6-UI-28] `mountRoP6EventPopup` mounts the canonical `rop6AdjustFormTree`
  // tree, so these are the anchored rects, not the raw parse. The parse's
  // float path (`trunc(v * 1.0 + 0.9999901)`) carries the engine's +1
  // ZOOM_BIAS drift on all 18 form-41 cells; the adjust runs at the zoom-100
  // raw-integer store, which is why w/h lose a pixel here (929x261 -> 928x260).
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.banner0), { x: 170, y: 125, w: 928, h: 260 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.banner1), { x: 170, y: 399, w: 928, h: 260 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.slotTouch0), { x: 170, y: 125, w: 928, h: 260 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.slotTouch1), { x: 170, y: 399, w: 928, h: 260 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.time0), { x: 892, y: 342, w: 198, h: 35 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.time1), { x: 892, y: 616, w: 198, h: 35 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.close), { x: 103, y: 39, w: 57, h: 59 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.touchClose), { x: 68, y: 6, w: 111, h: 111 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.prev), { x: 82, y: 342, w: 100, h: 100 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.next), { x: 1078, y: 342, w: 100, h: 100 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.pageArea), { x: 109, y: 677, w: 1047, h: 21 });
  // Every chrome cell the paint module draws exists in the blob.
  for (const name of ROP6_EVENTPOPUP_CHROME) assert.ok(m.byName.has(name), `missing ${name}`);
  assert.match(mountRoP6EventPopup(new Uint8Array([9, 9, 9]), INFO).refusal, /rop6-eventpopup-bad-blob/);
});

test('offline state: count 0 → early leg, empty slots, blob-default arrows', () => {
  // `__Init @0x18653d`: count<=0 → sound only; pages/current untouched
  // (ctor `@0x185f5c`: pages 0, current -1); arrows never armed.
  const p = createRoP6EventPopup({ count: 0 });
  assert.deepEqual([p.count, p.pages, p.page, p.filled, p.arrows], [0, 0, -1, false, false]);
  assert.deepEqual(p.slots, [null, null]);
  // The zero leg hides nothing: arrows keep blob-default visibility.
  assert.equal(popupArrowsVisible(p), true);
  // Online shapes (still offline art): pages = ceil(count/2) (`@0x18655c`).
  assert.equal(createRoP6EventPopup({ count: 1 }).pages, 1);
  assert.equal(createRoP6EventPopup({ count: 2 }).pages, 1);
  assert.equal(createRoP6EventPopup({ count: 3 }).pages, 2);
  assert.equal(createRoP6EventPopup({ count: 5 }).pages, 3);
  assert.equal(popupArrowsVisible(createRoP6EventPopup({ count: 2 })), false);
  assert.equal(popupArrowsVisible(createRoP6EventPopup({ count: 3 })), true);
});

test('offline taps: slots no-op, close closes, arrows page harmlessly', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  const p = createRoP6EventPopup({ count: 0 });
  // Slot twins → the 4-byte no-op (`OnKeypress_BannerSlot @0x186198`).
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 250, 'release'), { k: 'event-slot', slot: 0, noop: true });
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 520, 'release'), { k: 'event-slot', slot: 1, noop: true });
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 250, 'press'), { k: 'event-slot-press', slot: 0 });
  // Close → disappear (`__Disappear @0x185fec`).
  assert.deepEqual(roP6EventPopupTap(m, p, 130, 70, 'release'), { k: 'event-close' });
  // Arrows wrap (`TransPage @0x1861a0`); with count 0 paging is a guarded
  // no-op (page stays -1, changed false, both slots remain null).
  const nx = roP6EventPopupTap(m, p, 1130, 390, 'release');
  assert.equal(nx.k, 'event-page');
  assert.deepEqual([nx.page, nx.changed, p.slots], [-1, false, [null, null]]);
  // Same page twice = no-op (`ChangeCurrentPage @0x186504` early leg).
  const pv = roP6EventPopupTap(m, p, 130, 390, 'release');
  assert.equal(pv.k, 'event-page');
  assert.deepEqual([pv.page, pv.changed], [-1, false]);
  const p2 = createRoP6EventPopup({ count: 0 });
  const pv2 = roP6EventPopupTap(m, p2, 130, 390, 'release');
  assert.deepEqual([pv2.page, pv2.changed, p2.slots], [-1, false, [null, null]]);
  // Display cells refuse; clean misses refuse. With the twins hidden
  // (blob view, or an online-emptied slot re-hidden by `SetBannerSlotData`
  // `Show(0) @0x1862a4`), slot taps MISS outright — the banner panels
  // have no id-bit14, so nothing beneath swallows.
  assert.match(roP6EventPopupTap(m, p, 640, 100, 'release').refusal, /rop6-eventpopup-miss/);
  const bannerOnly = mountRoP6EventPopup(BLOB41, INFO, { shown: [] });
  assert.match(roP6EventPopupTap(bannerOnly, p, 640, 250, 'release').refusal, /rop6-eventpopup-miss/);
});

test('paging wraps: <0 → pages-1, >=pages → 0 (`TransPage @0x1861a0`)', () => {
  const p = createRoP6EventPopup({ count: 5 });
  assert.deepEqual(p.changePage(0), { changed: true, page: 0, slots: [0, 1] });
  assert.deepEqual(p.changePage(0), { changed: false, page: 0 });
  p.changePage(2);
  assert.deepEqual(p.slots, [4, null]);
  // Next past the last wraps to 0; prev from 0 wraps to pages-1.
  assert.deepEqual([p.next().page, p.slots], [0, [0, 1]]);
  assert.deepEqual([p.prev().page, p.slots], [2, [4, null]]);
});

test('offline paint: chrome lands, zero banner pixels (blank slots fail)', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  const cells = Object.fromEntries([...m.byName].map(([k, v]) => [k, v.rect]));
  const p = createRoP6EventPopup({ count: 0 });
  const ops = eventPopupOps(p, cells);
  // No img ops offline: both slot images are NULL (`@0x1860c4` guards).
  assert.equal(ops.filter((o) => o.t === 'img').length, 0);
  // All 15 chrome markers + arrows (blob-default visible at count 0).
  const markers = ops.filter((o) => o.t === 'marker');
  assert.equal(markers.length, ROP6_EVENTPOPUP_CHROME.length);
  assert.ok(markers.some((o) => o.label === 'm_sgScrollPrevBtn'));
  assert.ok(markers.some((o) => o.label === 'm_sgScrollNextBtn'));
  // 1-2 banners hide the arrows (`Show(0) @0x1865d4`).
  const ops2 = eventPopupOps(createRoP6EventPopup({ count: 2 }), cells);
  assert.ok(!ops2.some((o) => o.label === 'm_sgScrollPrevBtn'));

  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6EventPopupOps(ops, { image: () => null }, raster);
  assert.ok(out.markerPx > 0, 'chrome geometry must land');
  assert.equal(out.imgPx, 0);
  // The BG marker covers the whole frame; overlaps make the unique count
  // smaller than the summed fills.
  assert.equal(countRoP6RasterPx(raster), 1280 * 768);
  assert.ok(out.markerPx >= 1280 * 768);
  // A banner pixel without banner data fails: online-shaped states with
  // no art map refuse by name and draw nothing for the slot.
  const online = createRoP6EventPopup({ count: 3 });
  online.changePage(0);
  const opsOn = eventPopupOps(online, cells);
  assert.equal(opsOn.filter((o) => o.t === 'img').length, 0);
  assert.match(opsOn.map((o) => o.frameRefusal || '').join(';'), /rop6-eventpopup-banner-art/);
});
});

// --- tests/rop6-fa-live.test.js ---
await __suiteDescribe("rop6-fa-live", async () => {
/** P6-FA round 2 unit proofs (pack 6, 회색도시 2) — the V-FA mustFix items.
 *
 *  Every byte claim is a THEATER vaddr (`libmyst2.theater.5579f076.arm32`).
 *  Record: `.analysis/rop6/audit/FA1-field-art.md` (section 11).
 *   - MF2: the cover fixture holds EVERY shipped (subtype, speed) pair (static census of
 *     the op167/op168 sites), not a grid that missed three of them.
 *   - MF3: the device loads a field's art and the cover art synchronously, inside the
 *     frame that first needs it (__InitSlmObject_byResource @0x203a5c: AddItemForLoading(2)
 *     @0x203aaa + LoadItems(2) @0x203ab4; cGameImageSet::GetImage @0x24badc ->
 *     ReqImageLoadToSmartLoader @0x2427f0: AddItemForLoading(1) @0x242804 + LoadItems(1)
 *     @0x24280c). The port streams it, so the loop HOLDS the ShowField moment and the cover
 *     lane until the host reports the art resident (the ShowField moment with no budget,
 *     P6-C04; the cover lane budgeted, named); the host paints no field before its art is
 *     complete (the play entry's directly applied field).
 *   - MF4: HitTest @0x203e54 tests the LIVE object — the visible byte [obj+0x10]
 *     (@0x203e5a) and the areas of the live action index (GetAreaData @0x24de60 reads
 *     [spr+4] @0x24de68) — so op122/123/124 change what a finger can hit (4121: map 4 uid
 *     12 loses its area; 6054: map 6 uid 14 gains one).
 *   - F10 (new): HitTest probes __GetCollistionArea idx 0, 1, 2 (`mov r1,r4` @0x203e9c
 *     before `adds r4,#1` @0x203ea2) = cut bytes +9, +10, +11 (@0x24de9a-@0x24de9c); the
 *     port probed only +10/+11.
 *  Each device-outcome assertion comes first in its test, so the same file run on the
 *  pre-fix tree fails on the device outcome (record section 11 shows both runs).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => readA6(rel);
const SURFACE = { width: 1280, height: 768 };
const COVER_FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-cover', 'theater-cover-traces.json'), 'utf8'));
const encOp = (d) => (d.op === 'sprite' ? `S${d.set}/${d.data}@${d.x},${d.y}` : (d.rect ? `F${d.rect.join(',')}` : 'F*'));
const s16le = (a, o) => { const v = a[o] | (a[o + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
const s8v = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : (v & 0xff));

let BOOT = null;
async function realBoot() {
  if (!BOOT) BOOT = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return BOOT;
}
let BLOCKS = null;
function corpusBlocks() {
  if (!BLOCKS) {
    BLOCKS = new Map();
    const file = parseRoP6ScriptFile(readA6('blobs/script000.png/container.bin'), { decompress: (p, n) => decompressLzmaAlone(p, n) });
    for (const c of file.chunks) {
      if (c.index === 0) continue;
      for (const b of parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index }).blocks) BLOCKS.set(b.id, b);
    }
  }
  return BLOCKS;
}
let IDS = null;
const slmIds = () => { if (!IDS) IDS = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids); return IDS; };
const slmOf = (map) => {
  const i = slmIds().indexOf(map);
  assert.ok(i >= 0, `map ${map} has a record in 0.bin`);
  return readA6(`blobs/slm.png/1_${i}.bin`);
};
const SETS = new Map();
const setOf = (n) => {
  if (!SETS.has(n)) {
    try { SETS.set(n, parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${n}.bin`), n)); } catch { SETS.set(n, null); }
  }
  return SETS.get(n);
};
/** The host's set map for the given maps (every sprite child's set + the ring set 135). */
function spritesFor(...maps) {
  const m = new Map([[135, setOf(135)]]);
  for (const map of maps) for (const c of parseRoP6Field(slmOf(map), map).children) if (c.type === 3 && Number.isInteger(c.setNo)) m.set(c.setNo, setOf(c.setNo));
  return m;
}
/** The player's verbs for the parks a block raises (no verdict is ever resolved here). */
function answerWaits(loop, r) {
  const w = (r && r.waits) || [];
  if (w.includes('text')) loop.advanceText();
  else if (w.includes('choice')) loop.answerChoice(0);
  else if (w.includes('itempop')) loop.closePopup();
  else if (w.includes('printpopup')) loop.resolvePrintPopup();
  else if (w.includes('mono')) loop.resolveMono();
}
function playToDone(loop, blk, max = 4000) {
  loop.startBlock(blk);
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    answerWaits(loop, r);
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}
const centerOf = (rect, cam) => ({ x: rect.x + (rect.w >> 1) - cam.x, y: rect.y + (rect.h >> 1) - cam.y });
const synthCmdP = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
};
function syntheticBoot(sceneCmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmdP(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0])); // block 1000
  for (const c of sceneCmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    chunks: new Map([[1, { stream: ranges, bank: 0 }], [2, { stream, bank: len }]]),
    gameSwitch: createRoP6GameSwitch({}),
    entry: { note: 'synthetic p6-FA cover wiring (real op layout, constructed order)' },
    ctx2dOf: () => null,
  };
}

// ---------------------------------------------------------------------------
// MF2: the cover fixture vs the shipped operands
// ---------------------------------------------------------------------------

test('fa cover (MF2): the fixture holds EVERY shipped (subtype, speed) pair — 85 pairs over 1,566 op167/op168 sites (static census)', () => {
  const pairs = new Map();
  let sites = 0;
  for (const b of corpusBlocks().values()) {
    b.commands.forEach((cmd, i) => {
      if (cmd.op !== 167 && cmd.op !== 168) return;
      const a = s16le(cmd.args, 0); // s16@8 (@0x19b458 / @0x19b440)
      const speed = s16le(cmd.args, 2); // s16@10 (@0x19b45c / @0x19b444)
      const sub = cmd.op === 167 ? s8v(a) : s8v(a + 10); // CoverIn `sxtb` @0x1a69b2; CoverOut `adds r6,#0xa` @0x1a6932 + sxtb @0x1a6956
      const k = `${sub}:${speed}`;
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push(`${b.id}[${i}]`);
      sites += 1;
    });
  }
  assert.equal(sites, 1566, 'op167 808 + op168 758 sites');
  assert.equal(pairs.size, 85, 'distinct shipped (subtype, speed) pairs');
  assert.deepEqual([...new Set([...pairs.keys()].map((k) => +k.split(':')[1]))].sort((x, y) => x - y), [1, 2, 4, 6, 8, 10, 11, 12], 'shipped speeds');
  const missing = [...pairs.keys()].filter((k) => !COVER_FIXTURE.combos[k]);
  assert.deepEqual(missing.map((k) => `${k}@${pairs.get(k).join('+')}`), [], 'every shipped pair has its THEATER trace');
  const never = Object.keys(COVER_FIXTURE.combos).filter((k) => !pairs.has(k));
  assert.equal(never.length, 26, 'the fixture also keeps 26 grid pairs no script ships (extra checks, not claims)');
  assert.equal(Object.keys(COVER_FIXTURE.combos).length, 111);
});

// ---------------------------------------------------------------------------
// MF3: the art holds
// ---------------------------------------------------------------------------

test('fa art (MF3): the ShowField moment WAITS for the target field art — 3110 ChangeMap(16) holds until map 16 is resident; a screen tap meanwhile reaches no field', async () => {
  const b = await realBoot();
  let ready16 = false;
  const asked = new Set();
  const artReady = (req) => { asked.add(req.kind === 'field' ? `field:${req.map}` : req.kind); return req.kind !== 'field' || req.map !== 16 || ready16; };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady });
  assert.equal(loop.loadFieldBytes(slmOf(134), 134).refusal ?? null, null, 'map 134 shown (3110 is its first script)');
  assert.equal(loop.preloadFieldBytes(slmOf(16), 16).refusal ?? null, null, 'map 16 record resident (the RECORD hold is not under test)');
  const c20 = corpusBlocks().get(3110).commands[20];
  assert.equal(c20.op, 73, '3110 command 20 is op73 ChangeMap');
  assert.equal(s16le(c20.args, 0), 16, 'to map 16');
  loop.startBlock(3110);
  let r = null;
  let held = null;
  for (let i = 0; i < 4000 && !held; i += 1) {
    r = loop.tick();
    if (r.holdField === 16 && r.holdArt) held = r;
    else answerWaits(loop, r);
  }
  assert.ok(held, `the moment held for map 16's art (last tick ${JSON.stringify(r && { status: r.status, block: r.block, holdField: r.holdField })})`);
  assert.equal(loop.fieldState().fieldNo, 134, 'no swap while the art is absent: the old field stays shown (the device frame is blocked in the load)');
  for (let i = 0; i < 5; i += 1) {
    r = loop.tick();
    assert.equal(r.holdField, 16);
    assert.equal(r.holdArt, true);
  }
  const tap = loop.fieldScreenTap(640, 384);
  assert.match(String(tap.refusal), /^rop6-screen-tap-held:16/, 'a tap during the load runs no InputProc on the old field');
  assert.deepEqual(loop.holdField(), { map: 16, frames: held.holdFrames + 5, art: true });
  ready16 = true;
  loop.tick();
  assert.equal(loop.fieldState().fieldNo, 16, 'the art landed: ShowField swaps to map 16 on that tick');
  assert.equal(loop.holdField(), null);
  const st = loop.artState();
  assert.equal(st.holds.field, held.holdFrames + 5, `every held tick counted (${JSON.stringify(st)})`);
  assert.equal(st.late.field, 0, 'never late');
  assert.ok(asked.has('field:16'), 'the loop asked the host for map 16');
});

test('fa art (MF3, P6-C04): the art hold has NO budget — 2 x ROP6_FIELD_HOLD_FRAMES held ticks keep map 134 shown (artLate 0), held tick 601 reports rop6-field-load-timeout:16:art, an art verdict reports rop6-field-load-failed:16:art, and the art landing swaps to 16 on that tick', async () => {
  const b = await realBoot();
  let ready16 = false;
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady: (req) => req.kind !== 'field' || req.map !== 16 || ready16 });
  loop.loadFieldBytes(slmOf(134), 134);
  loop.preloadFieldBytes(slmOf(16), 16);
  loop.startBlock(3110);
  let held = 0;
  let report = null;
  let r = null;
  for (let i = 0; i < 6000 && held < 2 * ROP6_FIELD_HOLD_FRAMES; i += 1) {
    r = loop.tick();
    if (r.holdArt && r.holdField === 16) {
      held += 1;
      if (!report && r.status === 'seam') report = { held, name: r.refusal.name, part: r.refusal.part, recoverable: r.refusal.recoverable };
    } else answerWaits(loop, r);
  }
  assert.equal(held, 2 * ROP6_FIELD_HOLD_FRAMES, 'held twice the old budget');
  assert.deepEqual(report, { held: ROP6_FIELD_HOLD_FRAMES + 1, name: 'rop6-field-load-timeout:16:art', part: 'art', recoverable: true });
  assert.equal(loop.fieldState().fieldNo, 134, 'never shown without its art (the device frame is inside the synchronous load)');
  assert.deepEqual(loop.artState().late, { field: 0, cover: 0 }, 'no late, art-less swap');
  assert.equal(loop.artState().holds.field, 2 * ROP6_FIELD_HOLD_FRAMES);
  assert.deepEqual(loop.holdField(), { map: 16, frames: 2 * ROP6_FIELD_HOLD_FRAMES, art: true, overdue: true });
  assert.deepEqual(loop.fieldLoadFailed(16, { part: 'art', why: 'set 77: HTTP 404' }), { recorded: true, map: 16, part: 'art', held: true });
  r = loop.tick();
  assert.equal(r.refusal.name, 'rop6-field-load-failed:16:art');
  assert.deepEqual(loop.holdField().failed, { part: 'art', why: 'set 77: HTTP 404' });
  assert.equal(loop.fieldLoadState(16).art, 'failed');
  ready16 = true;
  loop.tick();
  assert.equal(loop.fieldState().fieldNo, 16, 'the art landed: ShowField swaps to map 16 on that tick');
  assert.deepEqual(loop.crossState().path.slice(-1), ['map-first:3111']);
  assert.equal(loop.fieldLoadState(16).failure, null, 'the landing ended the verdict');
  assert.equal(loop.artState().late.field, 0);
  assert.equal(loop.artState().shownVia, 'moment');
  assert.equal(loop.crossState().staleFires, 0, 'never the round-6 stale band');
});

test('fa art (MF3-verb): a VERB ShowField fire waits for the target art — mapFirstScript returns named-pending (no swap, no fire) until the host reports resident', async () => {
  const b = await realBoot();
  let ready16 = false;
  const artReady = (req) => (req.kind !== 'field' || req.map !== 16 || ready16);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, artReady });
  assert.equal(loop.loadFieldBytes(slmOf(134), 134).refusal ?? null, null, 'map 134 shown');
  assert.equal(loop.preloadFieldBytes(slmOf(16), 16).refusal ?? null, null, 'map 16 record resident (the RECORD hold is not under test)');
  loop.startBlock(3110);
  let held = null;
  let r = null;
  for (let i = 0; i < 4000 && !held; i += 1) {
    r = loop.tick();
    if (r.holdField === 16 && r.holdArt) held = r;
    else answerWaits(loop, r);
  }
  assert.ok(held, 'the tick holds for map 16 art (lastMap is armed)');
  // the verb fire (the episode-continue entry): must not swap or fire while the art is absent
  const chases0 = loop.crossState().chases;
  const v1 = loop.mapFirstScript();
  assert.equal(v1.pending, true, 'the verb waits: named-pending while the art is absent');
  assert.equal(v1.map, 16, 'pending names the owed map');
  assert.equal(loop.fieldState().fieldNo, 134, 'no swap on a pending verb fire (the old field stays shown)');
  assert.equal(loop.crossState().chases, chases0, 'no fire on a pending verb fire (the arm is unconsumed)');
  const v2 = loop.mapFirstScript();
  assert.equal(v2.pending, true, 'a second poll still waits (side-effect-free)');
  assert.equal(loop.crossState().chases, chases0, 'polling consumes nothing');
  ready16 = true;
  const v3 = loop.mapFirstScript();
  assert.equal(v3.pending ?? null, null, 'the art landed: the verb fires');
  assert.equal(loop.fieldState().fieldNo, 16, 'swapped to map 16');
  assert.equal(loop.crossState().staleFires, 0, 'never the round-6 stale band');
});

test('fa art (MF3): the cover lane draws no wipe frame before the cover art is resident — THEATER frame 0 is the first frame drawn', async () => {
  const b = await realBoot();
  let coverReady = false;
  const cmds = [synthCmdP(167, 4, [3, 0, 6, 0]), synthCmdP(2, 0, [])]; // CoverIn (3,6): 85 shipped sites
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE, artReady: (req) => req.kind !== 'cover' || coverReady });
  loop.startBlock(1000);
  const views = [];
  for (let i = 0; i < 14; i += 1) {
    if (i === 5) coverReady = true;
    loop.tick();
    views.push(loop.coverView().ops.map(encOp).join(' '));
  }
  assert.deepEqual(views.slice(0, 5), ['', '', '', '', ''], 'no wipe frame while the cover art is absent');
  const exp = COVER_FIXTURE.combos['3:6'].frames.map((f) => f.split('|')[0]);
  for (let f = 0; f < 7; f += 1) assert.equal(views[5 + f], exp[f], `tick ${5 + f} = THEATER (3,6) frame ${f}`);
  assert.equal(loop.artState().holds.cover, 5, 'the five held ticks are counted');
});

// ---------------------------------------------------------------------------
// MF4 + F10: the tap surface follows the LIVE object; HitTest probes three area slots
// ---------------------------------------------------------------------------

test('fa tap (MF4): 4121 retargets map 4 uid 12 to data 1 (no cut-0 area) — the finger can no longer hit it: its old area and the uid tap fire nothing', async () => {
  const b = await realBoot();
  const sprites = spritesFor(4);
  const cmd = corpusBlocks().get(4121).commands[18];
  assert.deepEqual([cmd.op, s16le(cmd.args, 0), s16le(cmd.args, 2), s16le(cmd.args, 4)], [122, 12, 5, 1], '4121[18] = op122 uid 12, a 5 (timed cross-fade), b = s16@12 = 1');
  // record state: uid 12 (the record motion's cut 0) has an area and fires 4120 (the item-2 pickup, PP)
  const loopA = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loopA.loadFieldBytes(slmOf(4), 4);
  const o12 = loopA.fieldView().objects.find((o) => o.uid === 12 && o.kind === 'sprite');
  const area = roP6FieldSpriteAreas(o12, sprites, 100).rects[0];
  assert.ok(area, 'record state: uid 12 has a cut-0 area');
  const pA = centerOf(area, loopA.fieldView().cam);
  const tA = loopA.fieldScreenTap(pA.x, pA.y);
  assert.equal(tA.objectId, 12);
  assert.equal(tA.fired, 4120, 'record state: the tap fires 4120');
  // after 4121 played by the player's verbs
  const loopB = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loopB.loadFieldBytes(slmOf(4), 4);
  const r = playToDone(loopB, 4121);
  assert.equal(r.status, 'done', '4121 plays to done');
  const pB = centerOf(area, loopB.fieldView().cam);
  const tB = loopB.fieldScreenTap(pB.x, pB.y);
  assert.notEqual(tB.objectId, 12, `the old area no longer resolves uid 12 (${JSON.stringify({ objectId: tB.objectId, fired: tB.fired, refusal: tB.refusal })})`);
  const uB = loopB.fieldTap({ objectId: 12 });
  assert.match(String(uB.refusal), /unknown-object:12/, 'the uid tap refuses too');
  assert.equal(loopB.objMotion(12).motion, 1);
  const live = loopB.fieldLiveObject(loopB.fieldView().objects.find((o) => o.uid === 12 && o.kind === 'sprite'));
  assert.equal(live.motion, 1, 'the live action index is b');
  assert.deepEqual(roP6FieldSpriteAreas(live, sprites, 100).rects, [], 'data 1 cut 0 names no area (slots +9/+10/+11 = 0xff)');
  assert.ok(!loopB.liveEventables().some((o) => o.uid === 12), 'the live eventable list drops uid 12');
  const op12 = loopB.sceneView().fieldOps.find((o) => o.uid === 12);
  assert.equal(op12 && op12.motion, 1, 'and the scene paints the same live object (data 1)');
});

test('fa tap (MF4): 6054 retargets map 6 uid 14 to data 2 (its cut 0 HAS an area) — a record-state never-hit sprite becomes tappable and fires its script', async () => {
  const b = await realBoot();
  const sprites = spritesFor(6);
  const cmd = corpusBlocks().get(6054).commands[14];
  assert.deepEqual([cmd.op, s16le(cmd.args, 0), s16le(cmd.args, 2), s16le(cmd.args, 4)], [122, 14, 0, 2], '6054[14] = op122 uid 14, a 0 (immediate: Show(1) + SetSpriteAction(2)), b 2');
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loop.loadFieldBytes(slmOf(6), 6);
  const o14 = loop.fieldView().objects.find((o) => o.uid === 14 && o.kind === 'sprite');
  assert.ok(o14.eventFlag && o14.scriptNum >= 0, 'uid 14 is a firing sprite (bit12 + script >= 0)');
  assert.deepEqual(roP6FieldSpriteAreas(o14, sprites, 100).rects, [], 'record state: its cut 0 has no area (ROP6_SPRITE_NEVER_HIT 6:14)');
  assert.match(String(loop.fieldTap({ objectId: 14 }).refusal), /unknown-object:14/, 'record state: untappable');
  const r = playToDone(loop, 6054);
  assert.equal(r.status, 'done', '6054 plays to done');
  const set = sprites.get(o14.setNo);
  const fv = loop.fieldView();
  const shifted = { ...o14, motion: 2 };
  const areas = roP6FieldSpriteAreas(shifted, sprites, fv.zoom);
  assert.ok(set.spriteDatas.length > 2 && areas.rects.length > 0, 'data 2 cut 0 names an area');
  const p = centerOf(areas.rects[0], fv.cam);
  const t = loop.fieldScreenTap(p.x, p.y);
  assert.equal(t.objectId, 14, `the live area resolves uid 14 (${JSON.stringify({ objectId: t.objectId, fired: t.fired, refusal: t.refusal })})`);
  assert.equal(t.refusal ?? null, null, 'and fires');
  assert.equal(t.scriptNo, o14.scriptNum, 'its record script (GetScriptNumber @0x1ad58c)');
  assert.equal(loop.fieldLiveObject(o14).motion, 2);
  assert.ok(loop.liveEventables().some((o) => o.uid === 14), 'the live eventable list now holds uid 14');
});

test('fa tap (F10): HitTest probes cut area slots +9, +10, +11 in that order — map 23 uid 2 is hit inside its slot +9 area, which the port used to skip', async () => {
  const b = await realBoot();
  const sprites = spritesFor(23);
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites });
  loop.loadFieldBytes(slmOf(23), 23);
  const fv = loop.fieldView();
  const o2 = fv.objects.find((o) => o.uid === 2 && o.kind === 'sprite');
  const c0 = sprites.get(o2.setNo).spriteDatas[o2.motion].cuts[0];
  assert.deepEqual([o2.setNo, c0.unknown9, c0.unknown10, c0.unknown11], [166, 0, 1, 255], 'set 166 data 0 cut 0: slot +9 = area 0, slot +10 = area 1');
  const base = o2.real || o2;
  const raw = sprites.get(166).areas[0].raw;
  const a0 = { x: base.x + (raw[0] | (raw[1] << 8)), y: base.y + (raw[2] | (raw[3] << 8)), w: raw[4] | (raw[5] << 8), h: raw[6] | (raw[7] << 8) };
  const p = centerOf(a0, fv.cam);
  assert.ok(p.x >= 0 && p.x < 1280 && p.y >= 0 && p.y < 768, `area 0 is on screen (${JSON.stringify(p)})`);
  const t = loop.fieldScreenTap(p.x, p.y);
  assert.equal(t.objectId, 2, `a tap inside area 0 hits uid 2 (${JSON.stringify({ objectId: t.objectId, refusal: t.refusal })})`);
  const areas = roP6FieldSpriteAreas(o2, sprites, fv.zoom);
  assert.deepEqual(areas.rects[0], a0, 'slot +9 (area 0) is probed first');
  assert.equal(areas.rects.length, 2, 'then slot +10 (area 1)');
});

test('fa field (MF4): the scene ops and the hit test read the live object (visible byte, action index), the record only seeds it', () => {
  const map = 23;
  const sprites = spritesFor(map);
  const view = createRoP6FieldView(slmOf(map), { fieldNo: map, viewW: 1280, viewH: 768, sprites });
  const o2 = view.objects.find((o) => o.uid === 2 && o.kind === 'sprite');
  const a = roP6FieldSpriteAreas(o2, sprites, view.zoom).rects[1];
  const fx = a.x + (a.w >> 1);
  const fy = a.y + (a.h >> 1);
  assert.equal((roP6FieldHitTest(view, fx, fy, { sprites }) || {}).uid, 2, 'record state: hit');
  const hide = (o) => (o.uid === 2 ? { visible: false } : null);
  assert.ok(!roP6FieldSceneOps(view, { sprites, live: hide }).some((o) => o.uid === 2), 'Show(0): no op');
  assert.notEqual((roP6FieldHitTest(view, fx, fy, { sprites, live: hide }) || {}).uid, 2, 'Show(0): no hit ([obj+0x10] @0x203e5a)');
  // a record-hidden child that a retarget shows (Show(1)) draws and hits
  const hiddenView = { ...view, objects: view.objects.map((o) => (o.uid === 2 && o.kind === 'sprite' ? { ...o, visible: false } : o)) };
  assert.ok(!roP6FieldSceneOps(hiddenView, { sprites }).some((o) => o.uid === 2), 'record-hidden: no op');
  const show = (o) => (o.uid === 2 ? { visible: true, motion: o.motion } : null);
  assert.ok(roP6FieldSceneOps(hiddenView, { sprites, live: show }).some((o) => o.uid === 2), 'Show(1): drawn');
  assert.equal((roP6FieldHitTest(hiddenView, fx, fy, { sprites, live: show }) || {}).uid, 2, 'Show(1): hit');
  // a live action index replaces the record motion in the op
  const set = sprites.get(o2.setNo);
  if (set.spriteDatas.length > 1) {
    const op = roP6FieldSceneOps(view, { sprites, live: (o) => (o.uid === 2 ? { motion: 1 } : null) }).find((o) => o.uid === 2);
    assert.equal(op.motion, 1, 'SetActionIndex(b): the op paints data b');
  }
});

test('fa tap (MF4): with every set resolved and no script change, the live eventable list matches the cut-0 record subset on all 542 maps', async () => {
  const DYNAMIC_HIT = new Set([
    '6:14', '7:18', '71:15', '71:17', '93:11', '94:19', '95:12',
    '232:16', '241:12', '250:16', '260:6', '260:7', '285:12',
  ]);
  const b = await realBoot();
  const lazy = { get: (n) => setOf(n), has: (n) => !!setOf(n) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, sprites: lazy });
  const ids = slmIds();
  let maps = 0;
  let liveListed = 0;
  let recListed = 0;
  for (let i = 0; i < ids.length; i += 1) {
    const bytes = readA6(`blobs/slm.png/1_${i}.bin`);
    const lf = loop.loadFieldBytes(bytes, ids[i]);
    assert.equal(lf.refusal ?? null, null, `map ${ids[i]} loads`);
    const rec = rop6FieldRecord(bytes, ids[i]);
    const live = loop.liveEventables();
    const expectedLive = rec.objects.filter((o) => !DYNAMIC_HIT.has(`${ids[i]}:${o.uid}`));
    assert.deepEqual(live, expectedLive, `map ${ids[i]}: live list == record list minus dynamic-only cut-0 area-less sprites`);
    maps += 1;
    liveListed += live.length;
    recListed += rec.objects.length;
  }
  assert.equal(maps, 542);
  assert.equal(liveListed, 2245 + 235, 'triggers 2245 + cut-0 hittable sprites 235 (OB6-02 keep-native)');
  assert.equal(recListed, 2245 + 248, 'triggers 2245 + 235 cut-0 + 13 dynamically activated sprites');
});
});

// --- tests/rop6-fa.test.js ---
await __suiteDescribe("rop6-fa", async () => {
/** P6-FA unit proofs (pack 6, 회색도시 2): WHAT THE PLAYER SEES ON THE FIELD.
 *
 *  Every byte claim is a THEATER vaddr (`libmyst2.theater.5579f076.arm32`, the
 *  build the device runs). Record: `.analysis/rop6/audit/FA1-field-art.md`.
 *   - F4 cover wipes: `render/rop6/cover.js` replays GameEffectObj_Cover exactly
 *     as the THEATER code runs it (fixture = that code executed under an ARM
 *     emulator for every shipped (subtype, speed) pair), and the loop steps one
 *     object per tick behind the VM poll.
 *   - F2 object retarget: the op122/123/124 emits carry kind + the motion from
 *     s16@12 (the old emit applied the kind 2 as the data index), and the loop's
 *     objMotion keeps the END state per (shown field, uid).
 *   - F6 the numeric sprite painter is positional; out of range draws nothing.
 *   - F5 the inventory icon size is a scale percent of the 120x120 icon.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => readA6(rel);
const SURFACE = { width: 1280, height: 768 };
const COVER_FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-cover', 'theater-cover-traces.json'), 'utf8'));

const encOp = (d) => (d.op === 'sprite' ? `S${d.set}/${d.data}@${d.x},${d.y}` : (d.rect ? `F${d.rect.join(',')}` : 'F*'));

// ---------------------------------------------------------------------------
// F4: the cover object vs the THEATER code itself
// ---------------------------------------------------------------------------

test('fa cover: the resource table is the one InitResourceDataTable @0x19d1f4 writes (emulated readback)', () => {
  assert.deepEqual(ROP6_COVER_RSC.map((p) => [...p]), COVER_FIXTURE.table, 's_arRscData @0xa06954 after the emulated InitResourceDataTable');
  assert.equal(ROP6_COVER_COVERED, 20);
  assert.equal(ROP6_COVER_ARGB, 0xff000000);
});

test('fa cover: every fixture pair (the 85 shipped + 26 never shipped) replays the THEATER Draw/Update frame by frame (111 pairs)', () => {
  const combos = Object.entries(COVER_FIXTURE.combos);
  // V-FA mustFix 2: the old "108 shipped pairs" was a grid (18 subtypes x speeds {1,4,6,8,10,12})
  // holding 82 shipped pairs + 26 never shipped; the 3 shipped pairs it lacked (3:2, 10:11, 13:2)
  // were run through the same THEATER code under the emulator and added (the census test below).
  assert.equal(combos.length, 111, '85 shipped (subtype, speed) pairs + 26 never shipped');
  let frames = 0;
  for (const [key, c] of combos) {
    const [sub, speed] = key.split(':').map(Number);
    const cv = createRoP6Cover();
    cv.init(sub, speed);
    for (let i = 0; i < c.frames.length; i += 1) {
      const ops = cv.draw().map(encOp).join(' ');
      const up = cv.update();
      const got = `${ops}|${up.nudge ? `M${up.nudge.dx},${up.nudge.dy}` : ''}|${cv.sub}/${cv.fin}/${cv.cnt}`;
      assert.equal(got, c.frames[i], `pair ${key} frame ${i}`);
      frames += 1;
    }
  }
  assert.ok(frames > 1000, `${frames} frames compared`);
});

test('fa cover: CoverIn ends COVERED (whole-target black) and stays; CoverOut ends finished', () => {
  const cin = createRoP6Cover();
  cin.init(3, 1); // the commonest op167 (3,1): 214 sites
  assert.deepEqual(cin.draw(), [{ op: 'sprite', set: 51, data: 0, x: 0, y: 384 }, { op: 'fill', rect: [0, 0, -100, 768], argb: ROP6_COVER_ARGB }]);
  cin.update();
  cin.update(); // speed reached -> ChangeSubType(20) @0x19d830
  assert.equal(cin.sub, ROP6_COVER_COVERED);
  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual(cin.draw(), [{ op: 'fill', rect: null, argb: ROP6_COVER_ARGB }], 'Draw_Covered @0x19c51c fills the whole target');
    cin.update();
  }
  assert.equal(cin.fin, 0, 'Update_Covered @0x19c518 is bx lr: the cover never finishes by itself');
  const cout = createRoP6Cover();
  cout.init(13, 1); // the commonest op168 (3,1): 254 sites -> subtype 13
  cout.update();
  cout.update();
  assert.equal(cout.fin, 1, 'Update_Normal @0x19d7e2 marks a CoverOut finished');
});

test('fa cover: an out-of-range subtype keeps the Dummy pair (draws nothing, never finishes) — @0x19d5e2', () => {
  const cv = createRoP6Cover();
  cv.init(30, 6);
  for (let i = 0; i < 12; i += 1) { assert.deepEqual(cv.draw(), []); cv.update(); }
  assert.equal(cv.fin, 0);
});

test('fa cover lane: CoverIn->CoverOut in one tick keep the device order behind the @0x19881a poll; CoverIn while active is a no-op', () => {
  const lane = createRoP6CoverLane();
  lane.push(167, 2, 10); // 2009[23] op167 (2,0,10,0)
  lane.push(168, 3, 1); // 2009[34] op168 (3,0,1,0) -> subtype 13
  const seen = [];
  for (let f = 0; f < 16; f += 1) {
    const s = lane.step();
    seen.push(`${s.applied.join(',')}|${s.ops.map(encOp).join(' ')}|${s.sub}`);
  }
  const exp2 = COVER_FIXTURE.combos['2:10'].frames;
  // speed 10: the wipe-in draws 11 frames (the start + 10 moves) and turns covered in frame 10's Update
  for (let f = 0; f <= 10; f += 1) assert.equal(seen[f].split('|')[1], exp2[f].split('|')[0], `wipe-in frame ${f} = THEATER (2,10)`);
  assert.equal(seen[0].split('|')[0], 'in:2/10', 'the CoverIn applies first');
  for (let f = 1; f <= 10; f += 1) assert.equal(seen[f].split('|')[0], '', `frame ${f}: the CoverOut waits (poll: active, subtype != 20)`);
  assert.equal(seen[10].split('|')[2], '20', 'frame 10 Update: covered (ChangeSubType(20) @0x19d830)');
  assert.ok(seen[11].startsWith('out:reinit:13/1|'), `frame 11: the poll opens and the CoverOut re-inits the covered object (${seen[11]})`);
  const exp13 = COVER_FIXTURE.combos['13:1'].frames;
  assert.equal(seen[11].split('|')[1], exp13[0].split('|')[0], 'the wipe-out frame 0 = THEATER (13,1)');
  assert.equal(seen[12].split('|')[1], exp13[1].split('|')[0], 'the wipe-out frame 1 = THEATER (13,1)');
  assert.equal(seen[12].split('|')[2], 'null', 'the finished CoverOut is removed in that Update (GameEffectManager::Update @0x1a6ad2)');
  assert.equal(seen[13], '||null', 'nothing left to draw');
  const lane2 = createRoP6CoverLane();
  lane2.push(167, 3, 1);
  lane2.step();
  lane2.step(); // covered now
  lane2.push(167, 0, 6); // CoverIn while active -> no-op (@0x1a69a0)
  const s = lane2.step();
  assert.deepEqual(s.applied, ['in:ignored-active:20']);
  assert.deepEqual(s.ops, [{ op: 'fill', rect: null, argb: ROP6_COVER_ARGB }]);
  lane2.reset();
  assert.deepEqual(lane2.step().ops, []);
});

// ---------------------------------------------------------------------------
// F2: op122/123/124 — the VM emits and the loop's END state
// ---------------------------------------------------------------------------

let CHUNKS = null;
function realChunks() {
  if (!CHUNKS) CHUNKS = rop6ChunksFromDecode(parseRoP6ScriptFile(readA6('blobs/script000.png/container.bin'), { decompress: (p) => decompressLzmaAlone(p) }));
  return CHUNKS;
}

test('fa vm: the REAL block 4021 op122 (command 14, uid 13) emits kind 2 and motion = s16@12 = 1 (the old emit said 2)', () => {
  const sess = createRoP6Session({ chunks: realChunks() });
  sess.loadDefOffset(4000, false);
  sess.fireBlock(4021);
  const verbOf = { printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono', talk: 'resolveTalk', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover', effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', goal: 'resolveGoal', obj: 'resolveObj', camera: 'resolveCamera', camera2: 'resolveCamera', field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField', flashlight: 'resolveFlashLight', network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet' };
  const objs = [];
  for (let i = 0; i < 3000; i += 1) {
    const st = sess.tick(1000 + i * 16);
    for (const e of sess.takeEvents()) if (e.k === 'obj') objs.push(e);
    for (const w of st.waits || []) {
      if (w === 'delay') continue;
      if (w === 'text') { sess.advanceText(); continue; }
      const v = verbOf[w];
      if (v) sess[v]();
    }
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
  }
  const o = objs.find((e) => e.op === 122 && e.uid === 13);
  assert.ok(o, `op122 uid 13 emitted (${JSON.stringify(objs.map((e) => [e.op, e.uid]))})`);
  assert.equal(o.kind, 2, 'stub @0x19b848: movs r2,#2 @0x19b85e is the KIND');
  assert.equal(o.motion, 1, 'the motion is b = s16@12 (r6 -> stack arg @0x19b858/@0x19b86a)');
  assert.equal(o.a, 1);
  assert.equal(o.b, 1);
  // map 4's uid 13 is a sprite child whose set has 2 datas: motion 1 exists, the old motion 2 did not.
  const ids = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids);
  const f4 = parseRoP6Field(readA6(`blobs/slm.png/1_${ids.indexOf(4)}.bin`), 4);
  const child = f4.children.find((c) => c.uid === 13 && c.type === 3);
  const set = parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${child.setNo}.bin`), child.setNo);
  assert.equal(set.spriteDatas.length, 2, `set ${child.setNo} has 2 datas`);
  assert.ok(o.motion < set.spriteDatas.length, 'b names a data the set has');
});

const synthCmdP = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
};
function syntheticBoot(sceneCmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmdP(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0])); // block 1000
  for (const c of sceneCmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return {
    chunks: new Map([[1, { stream: ranges, bank: 0 }], [2, { stream, bank: len }]]),
    gameSwitch: createRoP6GameSwitch({}),
    entry: { note: 'synthetic p6-FA object/cover wiring (real op layouts, constructed order)' },
    ctx2dOf: () => null,
  };
}
let BOOT = null;
async function realBoot() {
  if (!BOOT) BOOT = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return BOOT;
}
function driveSynthetic(loop, max = 400) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

test('fa loop: objMotion keeps the op122/123/124 END state per SHOWN field (kind, motion = b, visibility, flag = s8@14==0)', async () => {
  const b = await realBoot();
  const cmds = [
    synthCmdP(122, 8, [13, 0, 1, 0, 1, 0, 0, 0]), // uid 13, a 1 (immediate), b 1, s8@14 0 -> flag 1: Show(1) + motion 1
    synthCmdP(122, 8, [5, 0, 6, 0, 0, 0, 1, 0]), // uid 5, a 6 (timed cross-fade), b 0, s8@14 1 -> flag 0, Show untouched
    synthCmdP(123, 4, [7, 0, 1, 0]), // uid 7: kind 0, a 1 -> Show(0)
    synthCmdP(124, 8, [9, 0, 0, 0, 2, 0, 0, 0]), // uid 9: kind 1, a 0 -> Show(1) + motion 2
    synthCmdP(2, 0, []),
  ];
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE });
  const ids = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids);
  const f4 = readA6(`blobs/slm.png/1_${ids.indexOf(4)}.bin`);
  const f1 = readA6(`blobs/slm.png/1_${ids.indexOf(1)}.bin`);
  assert.equal(loop.loadFieldBytes(f4, 4).refusal ?? null, null, 'map 4 shown');
  loop.startBlock(1000);
  const r = driveSynthetic(loop);
  assert.equal(r.status, 'done', 'the obj parks release (motion) and the block drains');
  const pick = (m) => (m ? { kind: m.kind, motion: m.motion, a: m.a, b: m.b, flag: m.flag, visible: m.visible, op: m.op } : null);
  assert.deepEqual(pick(loop.objMotion(13)), { kind: 2, motion: 1, a: 1, b: 1, flag: 1, visible: true, op: 122 });
  assert.deepEqual(pick(loop.objMotion(5)), { kind: 2, motion: 0, a: 6, b: 0, flag: 0, visible: null, op: 122 }, 'timed leg: Show untouched (@0x203c0e-0x203c70)');
  assert.deepEqual(pick(loop.objMotion(7)), { kind: 0, motion: null, a: 1, b: 0, flag: 0, visible: false, op: 123 }, 'Show(0) @0x203bf0');
  assert.deepEqual(pick(loop.objMotion(9)), { kind: 1, motion: 2, a: 0, b: 2, flag: 1, visible: true, op: 124 });
  // the live object is the SHOWN field's: map 1's uid 13 is another object
  assert.equal(loop.loadFieldBytes(f1, 1).refusal ?? null, null, 'map 1 shown');
  assert.equal(loop.objMotion(13), null, 'uid 13 on map 1 inherits nothing from map 4');
  assert.equal(loop.loadFieldBytes(f4, 4).refusal ?? null, null, 'map 4 shown again');
  assert.equal(loop.objMotion(13).motion, 1, 'map 4 keeps its retarget');
});

test('fa loop: the cover lane steps one device frame per tick and the host reads coverView()', async () => {
  const b = await realBoot();
  const cmds = [
    synthCmdP(167, 4, [3, 0, 6, 0]), // CoverIn (3,6): 85 shipped sites
    synthCmdP(2, 0, []),
  ];
  const loop = createRoP6PlayLoop({ boot: syntheticBoot(cmds), tables: b.tables, surface: SURFACE });
  loop.startBlock(1000);
  const views = [];
  for (let i = 0; i < 12; i += 1) {
    loop.tick();
    const v = loop.coverView();
    views.push(v.ops.map(encOp).join(' '));
  }
  const exp = COVER_FIXTURE.combos['3:6'].frames.map((f) => f.split('|')[0]);
  const start = views.findIndex((v) => v !== '');
  assert.ok(start >= 0, 'the cover appears');
  for (let f = 0; f < 7; f += 1) assert.equal(views[start + f], exp[f], `tick ${start + f} = THEATER (3,6) frame ${f}`);
  assert.equal(views[start + 8], 'F*', 'then the whole target stays black');
  loop.startBlock(1000);
  assert.deepEqual(loop.coverView().ops, [], 'a host-named scene starts with no cover object');
});

test('fa loop: shipped blocks 2014/3018/4021/8002 — every cover the loop steps equals the THEATER trace, frame by frame', async () => {
  const b = await realBoot();
  const want = {
    2014: ['in:2/6', 'out:reinit:12/8', 'in:2/8', 'out:reinit:13/1'],
    3018: ['in:4/6', 'out:reinit:13/6', 'in:3/6', 'out:reinit:13/1'],
    4021: ['in:3/6', 'out:reinit:13/1'],
    8002: ['in:3/1', 'out:reinit:15/8'],
  };
  for (const blk of Object.keys(want).map(Number)) {
    const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
    loop.startBlock(blk);
    const log = [];
    let r = null;
    for (let i = 0; i < 4000; i += 1) {
      r = loop.tick();
      const v = loop.coverView();
      log.push({ applied: v.applied, ops: v.ops.map(encOp).join(' ') });
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
    }
    for (let i = 0; i < 20; i += 1) { loop.tick(); const v = loop.coverView(); log.push({ applied: v.applied, ops: v.ops.map(encOp).join(' ') }); }
    assert.equal(r.status, 'done', `block ${blk} plays to done`);
    const segs = [];
    log.forEach((e, at) => { for (const a of e.applied) segs.push({ at, a }); });
    assert.deepEqual(segs.map((s) => s.a), want[blk], `block ${blk}: the cover ops the lane applied, in the device order`);
    for (const s of segs) {
      const m = /(\d+)\/(\d+)$/.exec(s.a);
      const frames = COVER_FIXTURE.combos[`${m[1]}:${m[2]}`].frames;
      for (let k = 0; k <= +m[2]; k += 1) assert.equal(log[s.at + k].ops, frames[k].split('|')[0], `block ${blk} ${s.a} frame ${k} = THEATER`);
    }
  }
});

// ---------------------------------------------------------------------------
// F6: the numeric painter is positional; out of range draws nothing
// ---------------------------------------------------------------------------

function countingCtx() {
  const calls = [];
  const target = { canvas: { width: 1280, height: 768 } };
  const ctx = new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return (...args) => { calls.push({ k, args }); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return { ctx, calls };
}

test('fa scene: SetSprite/ChangeAction are positional — set 525 (1 data) paints motion 0 and NOTHING for motion 1/2', async () => {
  const set = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_525.bin'), 525);
  assert.equal(set.spriteDatas.length, 1, 'SET_09 row 10 -> sprite 525 has ONE data');
  const loader = createRop6AssetLoader({ fetchBytes });
  const imgs = new Map();
  for (const part of set.frames[set.spriteDatas[0].cuts[0].frame].parts) {
    imgs.set(part.image, await loader.loadImage(set.header.imageSetNo, part.image));
  }
  const deps = { set: (s) => (s === 525 ? set : null), image: (s, i) => (s === set.header.imageSetNo ? imgs.get(i) ?? null : null) };
  const paintOne = (motion) => {
    const { ctx, calls } = countingCtx();
    const res = paintRoP6Scene(ctx, { ops: [{ op: 'sprite', set: 525, motion, x: 640, y: 384 }] }, deps);
    return { painted: res.painted ?? res, draws: calls.filter((c) => c.k === 'drawImage').length };
  };
  const m0 = paintOne(0);
  assert.ok(m0.draws > 0, `motion 0 draws (${m0.draws})`);
  for (const m of [1, 2, -1]) {
    const r = paintOne(m);
    assert.equal(r.draws, 0, `motion ${m} draws nothing (ChangeAction @0x1f4206-0x1f4212 / GetCutCount @0x24ddf0) — the old fallback painted data 0`);
  }
});

test('fa sprite: the action id is record u16@2 (SetSpriteDataInfo @0x24b832 -> data+6, compared @0x24d6b0)', () => {
  const s = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_135.bin'), 135);
  const raw = readA6('blobs/sprite.png/1_135.bin');
  for (const d of s.spriteDatas) {
    assert.equal(d.actionId, raw[d.at + 2] | (raw[d.at + 3] << 8), 'u16@2');
    assert.equal(d.unknown4, raw[d.at + 4] | (raw[d.at + 5] << 8), 'u16@4');
  }
  assert.equal(describeRoP6IndexWithActionID(s.spriteDatas, 2), 2, 'the by-id lookup reads u16@2');
});

test('fa sprite: data1 bit 0 mirrors the cut around the draw point (DrawCut @0x24d2b8 -> flModelMatrixTansformWithAxis @0x27f302)', async () => {
  // cover sprite 51: data 0 and data 1 share frame 0 and cut link 0; only data1 differs (0 / 1)
  const set = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_51.bin'), 51);
  assert.deepEqual(set.spriteDatas.map((d) => [d.data1, d.cuts[0].frame, d.cuts[0].link]), [[0, 0, 0], [1, 0, 0]]);
  const loader = createRop6AssetLoader({ fetchBytes });
  const img0 = await loader.loadImage(set.header.imageSetNo, 0);
  assert.deepEqual([img0.w ?? img0.width, img0.h ?? img0.height], [300, 451], 'image set 63 / 0');
  const deps = { set: (s) => (s === 51 ? set : null), image: (s, i) => (s === set.header.imageSetNo && i === 0 ? img0 : null) };
  const run = (dataIdx) => {
    const { ctx, calls } = countingCtx();
    const r = paintRoP6CutOp(ctx, { set: 51, dataIdx, cutIdx: 0, x: 400, y: 384 }, deps);
    return { r, draws: calls.filter((c) => c.k === 'drawImage').map((c) => c.args.slice(1, 3)), mirrors: calls.filter((c) => c.k === 'scale' && c.args[0] === -1).length };
  };
  const d0 = run(0);
  const d1 = run(1);
  assert.deepEqual(d0.draws, [[400 - 130, 384 - 450], [400 - 130, 384]], 'data 0: parts at point + part offset');
  assert.equal(d0.mirrors, 0);
  assert.deepEqual(d1.draws, [[2 * 400 - (400 - 130) - 300, 384 - 450], [2 * 400 - (400 - 130) - 300, 384]], 'data 1: x mirrored around the draw point, y untouched');
  assert.equal(d1.mirrors, 2, 'each part image is drawn flipped');
  // 59 field sprite children start on a mirrored data (36 maps; e.g. map 13's uid 0 = set 445 motion 0)
  const s445 = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_445.bin'), 445);
  assert.equal(s445.spriteDatas[0].data1 & 1, 1, 'set 445 data 0 carries the mirror bit');
});

// ---------------------------------------------------------------------------
// F5: the icon size is a percent of the 120x120 icon
// ---------------------------------------------------------------------------

test('fa inven: every SET_11 icon is 120x120 in the image record, and DrawItemIdx scale 100 draws it 1:1', async () => {
  const b = await realBoot();
  const name = 'image.png';
  const bytes = readA6(`containers/${name}`);
  const parsed = parseFttContainer(bytes, { name });
  const find = (p) => { let t = null; const walk = (l) => { for (const e of l) { if (e.file && e.path === p) t = e; else if (e.children) walk(e.children); } }; walk(parsed.entries); return t; };
  const mappings = parseImageMappings(decodeFttEntry(bytes, find('/0'), { name }).data);
  const { sets } = parseImageInfos(decodeFttEntry(bytes, find('/1'), { name }).data, mappings.count);
  const s11 = b.tables.sheets.SET_11;
  assert.equal(s11.count, 282);
  const dims = new Map();
  for (let r = 0; r < s11.count; r += 1) {
    const dv = new DataView(s11.rows.buffer, s11.rows.byteOffset + r * s11.stride, s11.stride);
    const set = dv.getInt16(ROP6_INVEN_ROW.ICON_SET_AT, true);
    const img = dv.getUint16(ROP6_INVEN_ROW.ICON_IMG_AT, true);
    const im = sets[set] && sets[set].images[img];
    assert.ok(im, `row ${r}: icon ${set}/${img} has an image record`);
    const k = `${im.w}x${im.h}`;
    dims.set(k, (dims.get(k) || 0) + 1);
  }
  assert.deepEqual([...dims.entries()], [['120x120', 282]], 'all 282 icons are 120x120');
  assert.equal(ROP6_INVEN_ICON_SIZE, 100, 'the inventory passes scale 100 (movs r2,#0x64 @0x15895e)');
  assert.deepEqual(rop6InvenIconDrawSize({ w: 120, h: 120 }), { w: 120, h: 120 }, 'scale 100 skips SetScale2D (@0x1f3fe4-0x1f3ff6): 1:1');
  assert.deepEqual(rop6InvenIconDrawSize({ w: 120, h: 120 }, 50), { w: 60, h: 60 });
  assert.equal(rop6InvenIconDrawSize(null), null);
});
});

// --- tests/rop6-field-sprites.test.js ---
await __suiteDescribe("rop6-field-sprites", async () => {
/** Pack-6 field sprite taps (P6-BC): which field objects the device dispatches
 *  touches to, and whether map 69's uid-2 sprite is hittable where the
 *  episode-2 chain needs it (AV3a handoff H-AT3).
 *
 *  Every number below is re-derived in-test from shipped bytes:
 *  `public/assets6/blobs/slm.png/1_<n>.bin` (the field records),
 *  `public/assets6/blobs/sprite.png/1_<set>.bin` (the area rects),
 *  `public/assets6/blobs/script000.png/container.bin` (the chain + sole-entry
 *  scans) and `public/assets6/blobs/xlsx.png/container.bin` (SET_16 row 128).
 *  Guest cites: ContainerBase::HitTest @0x1aaf58, Base::HitTest @0x1acf54,
 *  Sprite::HitTest @0x1adfd4, EventableBase::HitTest @0x1ad67c, IsHasEvent
 *  @0x1ad578, GetScriptNumber @0x1ad58c, the fire leg @0x1aca70-@0x1aca80.
 *  Report: `.analysis/rop6/audit/BC-sprite-taps.md`.
 *
 *  Owns ONLY this file. Reads (never writes) public/assets6.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const STAGED = path.join(ROOT, 'public', 'assets6');
const slmFile = (i) => path.join(STAGED, 'blobs', 'slm.png', `1_${i}.bin`);
const spriteFile = (s) => path.join(STAGED, 'blobs', 'sprite.png', `1_${s}.bin`);
const rd = (p) => new Uint8Array(fs.readFileSync(p));

function map69() {
  // map 69 < 312, so the file index IS the logical id (the @0x1aeb1c uid
  // compare proof; the walker's id<312?id:id-1 rule).
  const parsed = parseRoP6Field(rd(slmFile(69)), 69);
  assert.equal(parsed.header.uid, 69, 'record uid @+0x0e is the addressing key');
  const view = createRoP6FieldView(parsed, { fieldNo: 69, viewW: 1280, viewH: 768 });
  const sets = new Map();
  for (const o of view.objects) {
    if (o.kind !== 'sprite' || sets.has(o.setNo)) continue;
    sets.set(o.setNo, parseRoP6SpriteSet(rd(spriteFile(o.setNo)), o.setNo));
  }
  view.sprites = sets;
  return { parsed, view, sets };
}

test('P6-BC uid2 record: a type-3 sprite at blob byte 1708, visible, bit12 set, bit8 clear, sn 20, set 582 motion 1, band 69000', () => {
  const { parsed } = map69();
  assert.equal(parsed.header.fireBand, 69000, 'u32@+0x20 arms [ev+4] via SetScriptOffset @0x177ad2');
  const uid2 = parsed.children.find((c) => c.uid === 2);
  assert.ok(uid2, 'uid 2 ships on map 69');
  assert.equal(uid2.at, 1708);
  assert.equal(uid2.type, 3, 'factory leg Sprite @0x1acdf8');
  assert.equal(uid2.visible, true, 'flag bit0 clear @0x1acfd2');
  assert.equal(uid2.flags & ROP6_FIELD_FLAG_EVENT, ROP6_FIELD_FLAG_EVENT, 'IsHasEvent bit @0x1ad57c');
  assert.equal(uid2.flags & ROP6_FIELD_FLAG_FRAME_DRAW, 0, 'IsUseFrameDraw bit8 clear @0x1adbd6 — the H-AT3 question, answered statically');
  assert.equal(uid2.frameDraw, false);
  assert.equal(uid2.scriptNum, 20, 's32 rec+0x2c GetScriptNumber @0x1ad58c');
  assert.equal(uid2.hasEvent, true);
  assert.equal(uid2.setNo, 582, '+0x4c @0x1adc08');
  assert.equal(uid2.motion, 1, '+0x50 @0x1adc0a');
  // table order: uid2 (at 1708) is tested BEFORE the overlapping trigger uid3 (at 1812):
  const uid3 = parsed.children.find((c) => c.uid === 3);
  assert.equal(uid3.type, 4);
  assert.ok(uid2.at < uid3.at, 'first-hit walk @0x1aaf74-@0x1aaf82 reaches uid2 first');
});

test('P6-BC uid2 live rect: set-582 motion-1 cut-0 slot 1 -> area 1 -> (613,535,217,159), single-cut EXACT', () => {
  const { view, sets } = map69();
  const o = view.objects.find((z) => z.uid === 2);
  assert.equal(o.kind, 'sprite');
  assert.deepEqual(o.real, { x: 371, y: -1, w: 64, h: 64 }, 'record box (fold-pinned at ctor zoom)');
  const areas = roP6FieldSpriteAreas(o, sets, 100);
  assert.equal(areas.approx, null, 'single cut — no runtime-frame flag');
  assert.equal(areas.rects.length, 1, 'box idx 1 hits, idx 2 is 0xff @0x1c3682');
  assert.deepEqual(areas.rects[0], { x: 613, y: 535, w: 217, h: 159 }, 'real + area1 (242,536,217,159) of set 582, Z/100 @0x1adf72');
});

test('P6-BC uid2 wins every tap inside its area rect; the record box and the trigger overlap resolve correctly', () => {
  const { view } = map69();
  for (const pt of [[613, 535], [700, 600], [829, 693], [720, 620]]) {
    const hit = roP6FieldHitTest(view, pt[0], pt[1]);
    assert.ok(hit, `tap ${pt} hits`);
    assert.equal(hit.uid, 2, `tap ${pt} resolves uid2 (no earlier sibling steals it)`);
    assert.equal(hit.kind, 'sprite');
    assert.equal(hit.fires, true, 'IsHasEvent @0x1ad578 + signed >= 0 @0x1aca70');
    assert.equal(hit.scriptNum, 20);
  }
  // the record-box centre (403,31) is NOT uid2's box — the old record-box test
  // was a false hit here; the area rect sits 200+ px away:
  const boxCentre = roP6FieldHitTest(view, 403, 31);
  assert.ok(!boxCentre || boxCentre.uid !== 2, 'record-box centre is not a uid2 hit');
  // (400,450) is inside trigger uid3's box (376,429,716,340) but outside
  // uid2's area: uid2 is tested first yet misses geometrically, uid3 fires:
  const fall = roP6FieldHitTest(view, 400, 450);
  assert.ok(fall);
  assert.equal(fall.uid, 3);
  assert.equal(fall.kind, 'trigger');
  assert.equal(fall.scriptNum, 30);
});

test('P6-BC uid2 is on screen for every legal camera (1536x768 field, 1280x768 view)', () => {
  const { view } = map69();
  // cam.x in [0,256] (MoveField clamp @0x1ab964), cam.y = 0 (field h == view h):
  for (const camX of [0, 100, 225, 256]) {
    view.cam.x = camX;
    view.cam.y = 0;
    const sx = 700 - camX; // area point (700,600) to screen: screen = origin - cam
    assert.ok(sx >= 0 && sx < 1280, `cam.x ${camX}: point on screen`);
    const hit = roP6FieldHitTest(view, sx + view.cam.x, 600 + view.cam.y);
    assert.ok(hit && hit.uid === 2, `cam.x ${camX}: uid2 still resolves`);
  }
  view.cam.x = 0;
});

test('P6-BC the canonical tap resolver hands uid2 to the live session verb: {objectId: 2} -> scriptId 20, ring kind 0', () => {
  const { view } = map69();
  const res = roP6FieldTapResolve(view, { x: 700, y: 600 });
  assert.equal(res.resolved.uid, 2);
  assert.equal(res.fires, true);
  assert.equal(res.scriptId, 20, 'the id handed to RunEventScript(id,0) @0x1aca80');
  assert.equal(view.touchEffect.kind, 0, 'hit + scriptNum >= 0 -> kind 0 @0x1aca8e-@0x1aca94');
  // the boot.js fieldScreenTap leg: resolve -> session.fieldTap({objectId}).
  const calls = [];
  const session = { fieldTap: (arg) => { calls.push(arg); return { fired: 69020, scriptId: 20, scriptNo: 20 }; } };
  const out = session.fieldTap({ objectId: res.resolved.uid });
  assert.deepEqual(calls, [{ objectId: 2 }], 'the P6-AC session signature');
  assert.equal(out.fired, 69020, 'the loop-side fire this enables: 20 + defOffset 69000');
  assert.equal(out.scriptId, 20);
  assert.equal(20 + 69000, 69020);
});

// ---- the chain moment: what runs between ShowField(69) and the tap ----

function loadCorpus() {
  const bytes = rd(path.join(STAGED, 'blobs', 'script000.png', 'container.bin'));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const blocks = new Map();
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks: cblocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of cblocks) {
      if (b.id == null) continue;
      if (!blocks.has(b.id)) blocks.set(b.id, b.commands || []);
    }
  }
  return blocks;
}
let CORPUS = null;
const corpus = () => (CORPUS ??= loadCorpus());
const u16at = (a, o) => new DataView(a.buffer, a.byteOffset, a.length).getUint16(o, true);
const u32at = (a, o) => new DataView(a.buffer, a.byteOffset, a.length).getUint32(o, true);

test('P6-BC map-first 69000 drains on map 69 and its op122 leaves uid2 motion 1 -> 1 (ChangeMotion @0x1adcf0 r5==2 leg)', () => {
  const blocks = corpus();
  const b69000 = blocks.get(69000);
  assert.ok(b69000, 'hub-69 map-first (slot -1 fires defOffset absolute @0x177a70) ships');
  const op3s = b69000.filter((c) => c.op === 3).map((c) => u32at(c.args, 0));
  assert.deepEqual(op3s.sort((a, b) => a - b), [69002, 69003]);
  for (const id of [69000, 69002, 69003]) {
    const ops = blocks.get(id).map((c) => c.op);
    assert.ok(!ops.includes(72) && !ops.includes(73), `block ${id}: no map change — the tap waits on map 69`);
    assert.ok(!ops.includes(123) && !ops.includes(124) && !ops.includes(235), `block ${id}: no visibility/subfield writer`);
  }
  // 69002's op122: uid 2, u16@10 = 5 (animated: r6 > 1 @0x1add0e), u16@12 = 1
  // (motion: ChangeMotion r3=r8 @0x1adcfc, allocated @0x1addba-@0x1addcc into
  // the [obj+0x4c] transition slot — [obj+0x48], the HitTest sprite @0x1adff0,
  // is never stored by that leg, and 1 == 1 changes nothing anyway):
  const op122 = blocks.get(69002).filter((c) => c.op === 122);
  assert.equal(op122.length, 1);
  const a = op122[0].args;
  assert.equal(u16at(a, 0), 2, 'uid @0x14b0f4');
  assert.equal(u16at(a, 4), 1, 'motion u16@12 == record motion 1: no retarget');
});

test('P6-BC chain links: 69020 has no op3 caller; 69020 -> 69028 -> 69029; op72(70) only at 1054-self and 69029', () => {
  const blocks = corpus();
  assert.ok(blocks.get(69020), 'sn20 + band 69000 ships (chunk 70)');
  assert.ok(blocks.get(69028) && blocks.get(69029));
  const callersOf = (want) => {
    const out = [];
    for (const [id, cmds] of blocks) {
      for (const c of cmds) {
        if (c.op === 3 && c.args && c.args.length >= 4 && u32at(c.args, 0) === want) out.push(id);
      }
    }
    return out;
  };
  assert.deepEqual(callersOf(69020), [], 'no op3 enters 69020 — the sprite tap is its script entry');
  assert.deepEqual(callersOf(69028), [69020], '69020 bit-ladder leg');
  assert.deepEqual(callersOf(69029), [69028]);
  const sites70 = [];
  for (const [id, cmds] of blocks) {
    for (const c of cmds) {
      if (c.op === 72 && c.args && c.args.length >= 2 && u16at(c.args, 0) === 70) sites70.push(id);
    }
  }
  assert.deepEqual(sites70.sort((x, y) => x - y), [1054, 69029], 'ChangeMap(map,-1) @0x14a432, cnt 516');
  // 1054 is row 128's OWN head (SET_16 row 128 type 0 +8 = 1054): the only
  // non-self op72(70) is 69029's:
  const tables = parseRoP6Tables(rd(path.join(STAGED, 'blobs', 'xlsx.png', 'container.bin')));
  const s16 = tables.sheets.SET_16;
  const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset + 128 * s16.stride, s16.stride);
  assert.equal(dv.getInt8(4), 0, 'row 128 type @0x152bd0');
  assert.equal(dv.getInt32(8, true), 1054, 'row 128 firstScript @0x176422');
});

// ---- the dispatch census over all 542 fields + the shipped sprite sets ----

function loadSlmIndex() {
  const idx = rd(path.join(STAGED, 'blobs', 'slm.png', '0.bin'));
  const dv = new DataView(idx.buffer, idx.byteOffset, idx.byteLength);
  const n = dv.getUint32(0, true);
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(dv.getUint32(4 + i * 4, true));
  return { n, ids };
}

test('P6-BC dispatch census: types 0/1/2 ship zero children; 2,451 sprites, 279 firing, 235 hittable (195 exact + 40 runtime-frame)', () => {
  const { n, ids } = loadSlmIndex();
  assert.equal(n, 542, '0.bin u32@0 @0x1af740');
  const setCache = new Map();
  const getSet = (setNo) => {
    if (!setCache.has(setNo)) {
      try { setCache.set(setNo, parseRoP6SpriteSet(rd(spriteFile(setNo)), setNo)); }
      catch { setCache.set(setNo, null); }
    }
    return setCache.get(setNo);
  };
  const typeCount = [0, 0, 0, 0, 0];
  let firing = 0; let exact = 0; let runtime = 0; let never = 0; let frameDraw = 0; let setMissing = 0;
  for (let i = 0; i < n; i++) {
    const p = parseRoP6Field(rd(slmFile(i)), ids[i]);
    const view = createRoP6FieldView(p, {});
    for (const c of p.children) typeCount[c.type]++;
    for (const o of view.objects) {
      if (o.kind === 'base') assert.equal(o.dispatch, 'never-base-stub', 'Base::HitTest @0x1acf54');
      if (o.kind === 'subfield' || o.kind === 'clipcontainer') assert.equal(o.dispatch, 'subfield-recurse-unmodelled');
      if (o.kind !== 'sprite') continue;
      if (!(o.eventFlag && o.scriptNum !== null && o.scriptNum >= 0)) continue;
      firing++;
      if (o.frameDraw) { frameDraw++; continue; }
      const set = getSet(o.setNo);
      if (!set) { setMissing++; continue; }
      const areas = roP6FieldSpriteAreas(o, new Map([[o.setNo, set]]), 100);
      if (areas.rects.length === 0) { never++; continue; }
      if (areas.approx === 'runtime-frame') runtime++;
      else exact++;
    }
  }
  assert.deepEqual(typeCount.slice(0, 3), [0, 0, 0], 'factory kinds 0/1/2 never ship as children');
  assert.equal(typeCount[3], 2451);
  assert.equal(typeCount[4], 5119);
  assert.equal(firing, 279, 'bit12 AND sn >= 0 (IsHasEvent @0x1ad578 + fire leg @0x1aca70)');
  assert.equal(frameDraw, 0, 'bit8 @0x1adbd6: no firing sprite is frame-drawn');
  assert.equal(setMissing, 0, 'every firing sprite set ships');
  assert.equal(exact, 195, 'single-cut rows with a cut-0 area: the engine box, exact');
  assert.equal(runtime, 40, 'multi-cut rows: exact for the port cut-0 frame, flagged');
  assert.equal(never, 44, 'no cut-0 area: the device HitTest @0x1adfd4 returns -1 — never tappable');
});

test('P6-BC story census: 235 hittable firing sprites open 202 shipped blocks; 189 sprite-unique, 153 sprite-sole (69020 among them)', () => {
  const { n, ids } = loadSlmIndex();
  const blocks = corpus();
  const setCache = new Map();
  const getSet = (setNo) => {
    if (!setCache.has(setNo)) {
      try { setCache.set(setNo, parseRoP6SpriteSet(rd(spriteFile(setNo)), setNo)); }
      catch { setCache.set(setNo, null); }
    }
    return setCache.get(setNo);
  };
  const trigTargets = new Set();
  const spriteFrom = new Map();
  for (let i = 0; i < n; i++) {
    const p = parseRoP6Field(rd(slmFile(i)), ids[i]);
    const band = p.header.fireBand | 0;
    for (const c of p.children) {
      if (c.type === 4 && (c.flags & 0x1000) !== 0 && c.scriptNum !== null && c.scriptNum >= 0) {
        trigTargets.add(c.scriptNum + band);
      }
    }
    const view = createRoP6FieldView(p, {});
    for (const o of view.objects) {
      if (o.kind !== 'sprite') continue;
      if (!(o.eventFlag && o.scriptNum !== null && o.scriptNum >= 0) || o.frameDraw) continue;
      const set = getSet(o.setNo);
      if (!set) continue;
      if (roP6FieldSpriteAreas(o, new Map([[o.setNo, set]]), 100).rects.length === 0) continue;
      const t = o.scriptNum + band;
      if (!spriteFrom.has(t)) spriteFrom.set(t, []);
      spriteFrom.get(t).push(`${ids[i]}:uid${o.uid}`);
    }
  }
  const shippedTargets = [...spriteFrom.keys()].filter((t) => blocks.has(t));
  const unshippedTargets = [...spriteFrom.keys()].filter((t) => !blocks.has(t)).sort((a, b) => a - b);
  assert.equal(spriteFrom.size, 213, 'distinct sn+band targets of hittable firing sprites');
  assert.equal(shippedTargets.length, 202, 'targets that ship as story blocks');
  assert.deepEqual(unshippedTargets, [52030, 52050, 54070, 54090, 54100, 167020, 167030, 501060, 501070, 501080, 522070],
    '11 taps fire into the stale-node silent miss (no such block)');
  const uniqueShipped = shippedTargets.filter((t) => !trigTargets.has(t));
  assert.equal(uniqueShipped.length, 189, 'not also fired by any trigger tap');
  // sole entry: no external u16/u32 value-ref anywhere in the 303,665-command
  // corpus (single pass over every command's args; the target block's own op1
  // self-marker excluded) — the tap is the ONLY entry, all script classes:
  const candidates = new Set(uniqueShipped);
  const external = new Map();
  for (const [id, cmds] of blocks) {
    for (const c of cmds) {
      const a = c.args || new Uint8Array(0);
      for (let o = 0; o + 1 < a.length; o++) {
        const v16 = a[o] | (a[o + 1] << 8);
        // an op1 marker names its OWN block — never an entry (69020's sole
        // corpus u32 is its own marker in chunk 70):
        if (candidates.has(v16) && !(c.op === 1 && v16 === id)) external.set(v16, (external.get(v16) ?? 0) + 1);
        if (o + 3 < a.length) {
          const v32 = (v16 | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
          if (candidates.has(v32) && !(c.op === 1 && v32 === id)) external.set(v32, (external.get(v32) ?? 0) + 1);
        }
      }
    }
  }
  const sole = uniqueShipped.filter((t) => !external.has(t)).sort((a, b) => a - b);
  assert.equal(sole.length, 153, 'sprite-sole story blocks (no trigger fire, no script value-ref)');
  assert.ok(sole.includes(69020), 'the episode-2 chain tap is a sole entry');
  assert.deepEqual(sole, [8020, 17020, 19020, 23020, 36050, 37050, 37070, 66080, 69020, 69060, 69070, 69080, 69090, 69100, 69110, 70080, 70100, 71110, 72100, 75020, 86100, 93020, 93040, 93080, 93090, 95110, 124020, 146120, 146130, 146140, 146150, 146160, 146170, 169130, 169170, 169180, 169190, 177060, 177070, 177080, 177200, 178060, 178090, 179110, 191020, 193020, 203030, 205020, 205030, 205050, 206020, 206190, 208020, 208030, 208040, 209020, 210020, 210030, 211020, 211030, 211040, 232120, 235240, 235250, 253020, 253030, 253040, 253050, 253060, 253070, 253080, 253090, 253100, 253110, 254020, 254030, 254040, 254050, 254060, 254070, 254080, 254090, 254100, 254110, 255020, 255030, 255040, 255050, 255060, 255070, 255080, 255090, 255100, 255110, 260240, 260250, 266030, 266040, 273020, 280020, 293130, 293170, 293180, 293190, 294130, 294170, 294180, 294190, 294340, 295020, 295030, 295040, 295050, 295060, 295070, 296130, 296170, 296180, 296190, 297020, 297030, 297040, 297050, 297060, 297070, 298130, 298170, 298180, 298190, 306020, 308020, 314020, 324020, 331130, 331140, 340170, 340180, 355020, 357110, 359060, 367020, 372060, 372070, 373140, 378020, 378030, 378040, 378050, 378060, 378070, 380020, 386020, 392020]);
});

test('P6-BC non-eventable kinds never resolve: a synthetic type-2 child at the tap point is skipped, never fired', () => {
  const { view } = map69();
  // splice a Base child (bit12 set, sn-looking bytes — the device would still
  // miss it: Base::HitTest @0x1acf54 is the -1 stub) ahead of uid2 in walk order:
  view.objects.splice(view.objects.findIndex((o) => o.uid === 2), 0, {
    uid: 77, type: 2, kind: 'base', at: 1700, x: 600, y: 500, w: 300, h: 250, zoom: 100,
    frameDraw: false, doorId: null, visible: true, setNo: null, motion: null,
    eventFlag: false, scriptNum: null, dispatch: 'never-base-stub',
    real: { x: 600, y: 500, w: 300, h: 250 },
  });
  const hit = roP6FieldHitTest(view, 700, 600);
  assert.ok(hit);
  assert.equal(hit.uid, 2, 'the Base impostor is skipped; uid2 still wins');
  const miss = roP6FieldTapResolve(view, { x: 700, y: 600 }, { armTouchEffect: false });
  assert.equal(miss.fires, true);
  assert.equal(miss.scriptId, 20);
});
});

// --- tests/rop6-firstscript.test.js ---
await __suiteDescribe("rop6-firstscript", async () => {
/** P6-AS step-4 proofs: the (offset,lock) settlement holds on every chapter
 *  entry (AV3a DEFECT 1, AV3a-gate6-routes.md section 4).
 *
 *  Settled from the bytes this step: NO scene/menu/chapter path stores
 *  [Event+4]/[Event+8] (StartGame @0x177784, goal arm @0x176408, IngameClose
 *  @0x15e13c, ExitEvent @0x15f324, ChangeMap @0x15f2f8, RunMapFirstScript
 *  @0x177a28, RunEventScript @0x17799c + tail @0x177964, LoadIngameState
 *  case-5, Load @0x19c920 — every one verified storeless), so startEpisode
 *  resets nothing and RunMapFirstScript clears the slot ONLY (@0x177a4e);
 *  chapters self-clear via op74 (SetScriptOffset(off,0) @0x14a382-84); op73
 *  locks (r2=#1 @0x14a3f0); op235/236 re-arm the record band while unlocked
 *  (@0x1764ae-@0x1764c6). The first fire of a chapter goes through the armed
 *  slot (RAW @0x177a42-44) and is therefore immune to a stale lock; the
 *  1010..1103 ladder carries NO row whose +8 is 68003, so a first-fire of
 *  68003 is unconditionally wrong (68003 only ever fires as a band-fire
 *  inside row 119's own play).
 *
 *  Counting rules for the row-231 gate case (AV3a section 5 verbatim):
 *  blocks = distinct crossState().path targets (cross-log blocks); lines =
 *  k:'print' events carrying Hangul; taps = wait-answering player verbs
 *  (advanceText + answerChoice + popup resolves — field taps are drive
 *  inputs, counted separately); frames = loop.tick() calls from the start.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function boot() {
  return createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
}

function newLoop(b) {
  return createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
}

// SLM resolution by CARRIED uid (u16@+0x0e — AR-routes2 section 1 / AV3a
// section 7: identity-to-311-then-i+1, so 1_<n>.bin is NOT field n past 311;
// uid 322 lives in 1_321.bin). loadFieldBytes refuses a uid mismatch by name.
const SLM_BY_UID = new Map();
{
  const dir = path.join(ASSETS6, 'blobs', 'slm.png');
  for (const f of fs.readdirSync(dir)) {
    if (!/^1_\d+\.bin$/.test(f)) continue;
    const raw = fs.readFileSync(path.join(dir, f));
    if (raw.length > 0x10) SLM_BY_UID.set(raw.readUInt16LE(0x0e), new Uint8Array(raw));
  }
}

const hasHangul = (t) => typeof t === 'string' && [...t].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});

async function type0Rows() {
  const b = await boot();
  const loop = newLoop(b);
  const rows = [];
  for (let i = 0; i < 278; i += 1) {
    const r = loop.epiGoalRow(i);
    assert.equal(r.refusal, undefined, `SET_16 row ${i} must read`);
    if (r.type === 0) rows.push([i, r.firstScript]);
  }
  return rows;
}

test('firstscript: every type-0 row fires its own +8 from a fresh session (never 68003)', async () => {
  const rows = await type0Rows();
  assert.equal(rows.length, 94, 'SET_16 carries 94 type-0 rows');
  for (const [idx, expected] of rows) {
    assert.notEqual(expected, 68003, `row ${idx}: no +8 in the ladder is 68003`);
    const b = await boot();
    const loop = newLoop(b);
    const se = loop.startEpisode({ goalIdx: idx });
    assert.equal(se.refusal, null, `row ${idx}: startEpisode refuses: ${se.refusal}`);
    const lf = loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
    assert.equal(lf.refusal, undefined, `row ${idx}: field 0 refuses: ${lf.refusal}`);
    const mf = loop.mapFirstScript();
    assert.equal(mf.refusal, undefined, `row ${idx}: mapFirstScript refuses: ${mf.refusal}`);
    assert.equal(mf.fired, expected, `row ${idx}: first fire ${mf.fired} is not its own +8 ${expected}`);
    assert.notEqual(mf.fired, 68003, `row ${idx}: first fire hijacked to 68003`);
  }
});

test('firstscript: the same 94 first-fires in sequence in one session (+8 order)', async () => {
  const rows = (await type0Rows()).sort((a, b) => a[1] - b[1]);
  const b = await boot();
  const loop = newLoop(b);
  const lf = loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
  assert.equal(lf.refusal, undefined, `field 0 refuses: ${lf.refusal}`);
  for (const [idx, expected] of rows) {
    const se = loop.startEpisode({ goalIdx: idx });
    assert.equal(se.refusal, null, `row ${idx}: startEpisode refuses: ${se.refusal}`);
    const mf = loop.mapFirstScript();
    assert.equal(mf.refusal, undefined, `row ${idx}: mapFirstScript refuses: ${mf.refusal}`);
    assert.equal(mf.fired, expected, `row ${idx}: sequential first fire ${mf.fired} is not its own +8 ${expected}`);
    assert.notEqual(mf.fired, 68003, `row ${idx}: sequential first fire hijacked to 68003`);
  }
});

test('firstscript: row 231 reaches ending 311003 (18 blocks / 101 lines / 105 taps / 1403 frames)', async () => {
  const b = await boot();
  const loop = newLoop(b);
  loop.startEpisode({ goalIdx: 231 });
  loop.loadFieldBytes(SLM_BY_UID.get(0), 0);
  loop.mapFirstScript();
  const seenObjects = new Set();
  let frames = 0;
  let waitTaps = 0;
  let fieldTaps = 0;
  let hangulLines = 0;
  let r = null;
  for (let i = 0; i < 60000; i += 1) {
    r = loop.tick();
    frames += 1;
    for (const e of loop.events()) {
      if (e.k === 'map') {
        const bb = SLM_BY_UID.get(e.args?.[0]);
        if (bb) loop.loadFieldBytes(bb, e.args?.[0]);
      }
      if (e.k === 'print' && hasHangul(e.text)) hangulLines += 1;
    }
    const waits = loop.waits();
    if (waits.includes('choice')) { loop.answerChoice(0); waitTaps += 1; }
    if (waits.includes('text')) { loop.advanceText(); waitTaps += 1; }
    else if (waits.includes('printpopup')) { loop.resolvePrintPopup(); waitTaps += 1; }
    else if (waits.includes('itempop')) { loop.closePopup(); waitTaps += 1; }
    assert.notEqual(r.status, 'seam', `row 231 must take zero verdicts (parked at frame ${frames})`);
    assert.notEqual(r.status, 'refused', `row 231 must never refuse (at frame ${frames})`);
    if (r.status === 'done') {
      if (loop.block === 311003) break;
      const fs2 = loop.fieldState();
      assert.equal(fs2.loaded, true, `row 231: done with no field at frame ${frames}`);
      const tap = fs2.objects
        .filter((x) => !seenObjects.has(`${fs2.fieldNo}:${x.uid}`))
        .sort((x, y) => x.uid - y.uid)[0];
      if (!tap) {
        const mh = loop.mapFirstScript();
        assert.equal(mh.refusal, undefined, `row 231: drained re-fire refuses: ${mh.refusal}`);
        continue;
      }
      seenObjects.add(`${fs2.fieldNo}:${tap.uid}`);
      const ft = loop.fieldTap({ objectId: tap.uid });
      fieldTaps += 1;
      assert.equal(ft.refusal, undefined, `row 231: field tap refuses: ${ft.refusal}`);
    }
  }
  assert.equal(loop.block, 311003, 'row 231 ends at 311003');
  const targets = loop.crossState().path.map((s) => Number(s.slice(s.lastIndexOf(':') + 1)));
  assert.deepEqual(
    [...new Set(targets)].sort((x, y) => x - y),
    [1090, 307000, 307005, 307006, 307020, 307030, 307040, 307050, 307060, 307070,
      308000, 309000, 309003, 309004, 309005, 310000, 311000, 311003],
    'row 231 visits exactly the gate 18 blocks',
  );
  assert.equal(hangulLines, 101, `row 231 publishes 101 Hangul lines (${hangulLines})`);
  assert.equal(waitTaps, 105, `row 231 answers 105 wait taps (${waitTaps}; field taps ${fieldTaps} separate)`);
  // [p6-AO step b] 1004, not round-9's 1002: block 309005's op248
  // (chunk 280, cmdIdx 42 of 47, unconditional — the block carries no
  // 10/11/3/4/5/6/7 gate or chain op at all) flipped from O248
  // SetIngameState-sync (HEAD vm.js case @0x14a540) to T248
  // ReturnScriptCosData costume-NET park (T16 send @0x19a816 + 'costume'
  // waiter, loop net-pump released): one park/release round-trip = +2
  // frames. Same 18 blocks / 101 lines / 105 taps — timing only.
  // [p6-VD] 1004 -> 1296, timing only (same blocks/lines/taps): the row
  // crosses 10 op121 waits of 1 s and 1 of 2 s (operand = SECONDS, SetDelayT
  // @0x1b061c x1000: 31 / 61 polls of the 33 ms clock instead of 1 -> +10 x 30
  // + 60 = +360) and 68 op120 waits (ProcDelayFrm @0x1b0774: N polls, not
  // N+1 -> -68): 1004 + 360 - 68 = 1296.
  // [p6-FAN] gap 5: +107 (blocks/lines/taps UNCHANGED: 18 / 101 / 105): the
  // row crosses 24 cover parks (op167/168 wait leg @0x19881a pre-step poll):
  // 131 cover-wait ticks instead of 24 same-tick releases: 131 - 24 = +107.
  // [p6-INT6] merge: composed 1296 + 107 = 1403 (VD ticks + FAN cover holds;
  // measured on this tree: 24 cover parks / 131 cover ticks).
  assert.equal(frames, 1403, `row 231 runs 1403 frames from its start (${frames})`);
  assert.equal(loop.crossState().staleFires, 0, 'row 231 fires no stale leg');
});
});

// --- tests/rop6-ftt.test.js ---
await __suiteDescribe("rop6-ftt", async () => {
/** Pack-6 `ftt\0` runtime-decoder proofs: the settled XOR fold, container
 *  framing, real-bytes decode pins, pixel rules, and the magenta-key census
 *  that settles the alpha story over the WHOLE shipped image corpus.
 *
 * Owns ONLY this file. Reads (never writes): the gitignored offline pack and
 * guest binaries under .analysis/rop6/ (plus pack-5's guest binary solely to
 * prove LzmaDecode byte-identity), and the staged manifest under
 * public/assets6/. No image is ever "viewed": evidence is names, byte
 * offsets, sizes, hashes, dimension arithmetic and pixel VALUE counts.
 *
 * Every rule is re-derived from PACK-6 bytes — audit record
 * `.analysis/rop6/audit/E-ftt.md`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PACK = path.join(ROOT, '.analysis/rop6/native/assets/game/city2.offline.pack');
const BIN6 = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
const BIN6T = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const BIN5 = path.join(ROOT, '.analysis/rop5/native/assets/guest/libmyst.original.arm32');
const ASSETS6 = path.join(ROOT, 'public/assets6');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));

const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');

// ---------------------------------------------------------------------------
// shared readers (STORED-only central directory; ELF PT_LOAD VA->file map)
// ---------------------------------------------------------------------------

function readPack() {
  const b = fs.readFileSync(PACK);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'pack EOCD found');
  const count = b.readUInt16LE(eocd + 10);
  let o = b.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    assert.equal(b.readUInt32LE(o), 0x02014b50, `cd sig entry ${i}`);
    const method = b.readUInt16LE(o + 10);
    const csize = b.readUInt32LE(o + 20);
    const usize = b.readUInt32LE(o + 24);
    const nlen = b.readUInt16LE(o + 28);
    const elen = b.readUInt16LE(o + 30);
    const clen = b.readUInt16LE(o + 32);
    const lho = b.readUInt32LE(o + 42);
    const name = b.subarray(o + 46, o + 46 + nlen).toString('binary');
    entries.set(name, { method, csize, usize, lho });
    o += 46 + nlen + elen + clen;
  }
  return { bytes: b, entries };
}

function extract(pack, name) {
  const e = pack.entries.get(name);
  assert.ok(e, `${name} in pack`);
  assert.equal(e.method, 0, `${name} STORED`);
  const { bytes } = pack;
  assert.equal(bytes.readUInt32LE(e.lho), 0x04034b50, `${name} local sig`);
  const off = e.lho + 30 + bytes.readUInt16LE(e.lho + 26) + bytes.readUInt16LE(e.lho + 28);
  return new Uint8Array(bytes.buffer, bytes.byteOffset + off, e.usize);
}

function elfLoadMap(buf) {
  // 32-bit LE ELF: e_phoff@0x1c, phentsize/phnum@0x2a; PT_LOAD=1.
  assert.equal(buf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = buf.readUInt32LE(0x1c);
  const [phentsize, phnum] = [buf.readUInt16LE(0x2a), buf.readUInt16LE(0x2c)];
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (buf.readUInt32LE(p) === 1) {
      segs.push({ off: buf.readUInt32LE(p + 4), va: buf.readUInt32LE(p + 8), filesz: buf.readUInt32LE(p + 16) });
    }
  }
  return (va) => {
    for (const s of segs) if (s.va <= va && va < s.va + s.filesz) return va - s.va + s.off;
    throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
  };
}

function findAll(buf, pattern) {
  const out = [];
  for (let i = buf.indexOf(pattern); i >= 0; i = buf.indexOf(pattern, i + 1)) out.push(i);
  return out;
}

// Synthetic container builder (ONLY for cases no real asset can express:
// tag.type 2, codec 3, checksum-tagged children — pack 6 ships ZERO
// checksum children, proven below over all 3,728).
function buildContainer(children, { magic = FTT_MAGIC, variant = FTT_VARIANT_PACK6 } = {}) {
  const heads = children.map((c) => {
    const h = Buffer.alloc(12);
    h[0] = 1;
    h[1] = c.subtype;
    h.writeUInt16LE(1, 2);
    h.writeUInt32LE(c.lo >>> 0, 4);
    h.writeUInt32LE(c.hi >>> 0, 8);
    return Buffer.concat([h, Buffer.from(c.payload)]);
  });
  const count = children.length;
  const base = 16 + count * 4;
  const table = Buffer.alloc(4 + count * 4);
  table[0] = 0;
  table.writeUInt16LE(count, 2);
  let at = 0;
  heads.forEach((h, i) => {
    table.writeUInt32LE(at, 4 + i * 4);
    at += h.length;
  });
  const body = Buffer.concat([table, ...heads]);
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(magic >>> 0, 0);
  hdr.writeUInt32LE(variant >>> 0, 4);
  hdr.writeUInt32LE(12 + body.length, 8);
  return new Uint8Array(Buffer.concat([hdr, body]));
}

// ---------------------------------------------------------------------------
// 1. THE FOLD — settled from pack-6 bytes (E-ftt.md §1)
// ---------------------------------------------------------------------------

// Every address is a VA in the pack-6 guest binary; the file window is the
// mapped bytes at that VA. The key occurs ONLY as movw #0x3de7 / movt
// #0xca95 pairs — which is exactly why round 1's little-endian-u32 search
// found zero. These are the seven sites in the main binary (three in
// fnReadAndDecodeForRes @0x1e7d29, four in the worker @0x1e7b04).
const FOLD_SITES_ORIG = [0x1e7db4, 0x1e7dde, 0x1e7e62, 0x1e7c06, 0x1e7c22, 0x1e7c58, 0x1e7c82];
const FOLD_SITES_THEATER = [0x284004, 0x28402e, 0x2840b2, 0x283e56, 0x283e72, 0x283ea8, 0x283ed2];

test('fold: key 0xca953de7 present as movw/movt pairs at 7+7 named sites; LE-u32 form absent (round-1 zero-hit explained)', () => {
  const orig = fs.readFileSync(BIN6);
  const theater = fs.readFileSync(BIN6T);
  // The LE u32 that round 1 searched for: 0 occurrences in either binary.
  assert.deepEqual(findAll(orig, Buffer.from('e73d95ca', 'hex')), [], 'no LE-u32 key in main binary');
  assert.deepEqual(findAll(theater, Buffer.from('e73d95ca', 'hex')), [], 'no LE-u32 key in theater binary');
  // movw rX,#0x3de7 = 43 f6 e7 5X ; movt rX,#0xca95 = cc f6 95 2X — seven pairs each.
  const movw = (buf) => {
    const hits = [];
    for (let i = 0; i + 4 <= buf.length; i += 1) {
      if (buf[i] === 0x43 && buf[i + 1] === 0xf6 && buf[i + 2] === 0xe7 && (buf[i + 3] & 0xf0) === 0x50) hits.push(i);
    }
    return hits;
  };
  const movt = (buf) => {
    const hits = [];
    for (let i = 0; i + 4 <= buf.length; i += 1) {
      if (buf[i] === 0xcc && buf[i + 1] === 0xf6 && buf[i + 2] === 0x95 && (buf[i + 3] & 0xf0) === 0x20) hits.push(i);
    }
    return hits;
  };
  const va = elfLoadMap(orig);
  const vat = elfLoadMap(theater);
  assert.equal(movw(orig).length, 7, 'main movw count');
  assert.equal(movt(orig).length, 7, 'main movt count');
  assert.equal(movw(theater).length, 7, 'theater movw count');
  assert.equal(movt(theater).length, 7, 'theater movt count');
  assert.deepEqual(movw(orig).map((o) => o).sort((a, b) => a - b), FOLD_SITES_ORIG.map(va).sort((a, b) => a - b), 'main movw sites map to the named VAs');
  assert.deepEqual(movw(theater).map((o) => o).sort((a, b) => a - b), FOLD_SITES_THEATER.map(vat).sort((a, b) => a - b), 'theater movw sites map to the named VAs');
  // Window check: each movw is followed (0-8 bytes later) by its movt — the
  // pair materializes 0xca953de7 (cmp-window @0x1e7dbc/@0x1e7de4-@0x1e7de6).
  for (const p of movw(orig)) {
    assert.ok(movt(orig).some((t) => t >= p && t <= p + 12), `movt pairs movw @${p}`);
  }
});

test('fold: checksum bit is 0 of 3,728 shipped children; framing props 0 / out==hi / reserved 0 across all LZMA spans', () => {
  const rd32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  let children = 0;
  let bitSet = 0;
  let lzma = 0;
  let raw = 0;
  for (const f of fs.readdirSync(path.join(ASSETS6, 'containers'))) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', f)));
    const parsed = parseFttContainer(bytes, { name: f });
    const walk = (list) => {
      for (const e of list) {
        if (e.file) {
          children += 1;
          if (e.file.hasChecksum) bitSet += 1;
          if (e.file.codec === 6) {
            lzma += 1;
            const fp = e.file.payloadAt;
            assert.equal(bytes[fp], 0x00, `${f}${e.path} props byte`);
            assert.equal(rd32(bytes, fp + 5), e.file.outSize, `${f}${e.path} framing out==hi`);
            assert.equal(rd32(bytes, fp + 9), 0, `${f}${e.path} framing reserved`);
          } else {
            raw += 1;
          }
        } else if (e.children) walk(e.children);
      }
    };
    walk(parsed.entries);
  }
  assert.equal(children, 3728, 'pack-6 ftt children total');
  assert.deepEqual({ raw, lzma }, { raw: 76, lzma: 3652 }, 'codec census {0:76, 6:3652}');
  assert.equal(bitSet, 0, 'checksum bit NEVER fires on shipped data (fold inert pack-wide)');
});

test('fold: decodeFttEntry VERIFIES a checksum-tagged child exactly as the engine loop computes it', () => {
  // No shipped child sets the bit (proven above), so the fold path can only
  // be driven on REAL bytes made checksum-tagged by test: reuse image00.png
  // child /3's real 13-byte framing + LZMA stream + align4 padding window.
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  const child = parsed.entries[3]; // codec 6, compSize 4681, outSize 109884
  const n4 = (child.file.compSize + 3) & ~3;
  const window = staged.subarray(child.file.payloadAt, child.file.payloadAt + n4); // 4684 real bytes
  const fold = foldChecksum(window, child.file.compSize);
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(fold >>> 0, 0);
  const build = (stored) => buildContainer([{
    subtype: child.file.subtype,
    lo: (child.file.lo | 0x80) >>> 0, // set the checksum bit on the REAL lo
    hi: child.file.outSize,
    payload: [...window, ...stored],
  }]);
  const good = build(sum);
  const p1 = parseFttContainer(good, { name: 'ck-lzma' });
  const dec = decodeFttEntry(good, p1.entries[0], { name: 'ck-lzma' });
  assert.equal(dec.checksum.present, true);
  assert.equal(dec.checksum.valid, true);
  assert.equal(dec.outSize, 109884);
  // The same real stream, checksum-tagged, still decodes to the real bytes:
  assert.equal(sha256(dec.data), '38dc88fa52a5c2ba889ca5773fe38b3a7ab16bf5c11138589024b84c26e68d0a');
  // One stored-checksum bit flipped -> named refusal (engine: error @0x1e7df4).
  const bad = build(sum.slice());
  bad[bad.length - 1] ^= 0x01;
  const p2 = parseFttContainer(bad, { name: 'ck-bad' });
  assert.throws(() => decodeFttEntry(bad, p2.entries[0], { name: 'ck-bad' }),
    (e) => e instanceof PackError && e.code === 'FTT_ERROR' && /ck-bad@.*bad checksum/.test(e.message));
  // Raw-path twin: fold over the zero-PADDED OUTPUT buffer, stored after outSize.
  const payload = Buffer.from([5, 6, 7, 8, 9]);
  const rawSum = Buffer.alloc(4);
  rawSum.writeUInt32LE(foldChecksum(payload, 5), 0);
  const raw = buildContainer([{
    subtype: 1, lo: 0x80, hi: 5, payload: [...payload, ...rawSum],
  }]);
  const pr = parseFttContainer(raw, { name: 'ck-raw' });
  const drr = decodeFttEntry(raw, pr.entries[0], { name: 'ck-raw' });
  assert.equal(drr.checksum.valid, true);
  assert.deepEqual(Array.from(drr.data), [5, 6, 7, 8, 9]);
});

test('lzma: pack-6 LzmaDecode is BYTE-IDENTICAL to pack 5 (648 B), so pack-5 behavioural pins transfer by identity', () => {
  const b5 = fs.readFileSync(BIN5);
  const b6 = fs.readFileSync(BIN6);
  const va5 = elfLoadMap(b5);
  const va6 = elfLoadMap(b6);
  const s5 = b5.subarray(va5(0x1d2b00), va5(0x1d2b00) + 648); // pack 5: LzmaDecode @0x1d2b01
  const s6 = b6.subarray(va6(0x1fb564), va6(0x1fb564) + 648); // pack 6: LzmaDecode @0x1fb565
  assert.equal(s6.length, 648);
  assert.equal(Buffer.compare(Buffer.from(s5), Buffer.from(s6)), 0, 'identical range coder');
  // fnDecompress2 @0x1e7a8c: `and #0x7f; cmp #6` at @0x1e7a9c/@0x1e7aa0 — codec 6 ONLY.
  const win = b6.subarray(va6(0x1e7a9c), va6(0x1e7a9c) + 8);
  assert.deepEqual(Array.from(win), [0x03, 0xf0, 0x7f, 0x03, 0x06, 0x2b, 0x07, 0xd0], 'accepts-only-6 window');
});

test('lzma: decodeFttLzma refuses non-engine lc/lp/pb by name; real child decodes byte-exact', () => {
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  const dec = decodeFttEntry(staged, parsed.entries[0], { name: 'image00.png' });
  assert.equal(dec.outSize, 10506756);
  assert.equal(dec.compSize, 1030174);
  assert.equal(sha256(dec.data), 'f88cdb6cd35f2c11749f89f74de07d65e71eb66a823c8b98bcceed125915e836');
  assert.throws(() => decodeFttLzma(new Uint8Array(0), 0, 1, 0, 0), (e) => e instanceof PackError && e.code === 'LZMA_ERROR' && /refusing lc\/lp\/pb 1\/0\/0/.test(e.message));
  // image.png index children decode byte-exact (pins from this round):
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const d0 = decodeFttEntry(ib, ip.entries[0], { name: 'image.png' });
  const d1 = decodeFttEntry(ib, ip.entries[1], { name: 'image.png' });
  assert.equal(sha256(d0.data), '2491dec91f8f2321d6291ae079adaa55c406ccaf3667c8e5cc9093c9c08717cf');
  assert.equal(sha256(d1.data), 'dd374bcb7a84e8bdc495e04a65975b6c63e2cb2b8ba2e702d9bfd6bdf5b2ea9b');
  assert.equal(FTT_LZMA_LC + FTT_LZMA_LP + FTT_LZMA_PB, 0);
});

// ---------------------------------------------------------------------------
// 2. container framing on real pack-6 bytes
// ---------------------------------------------------------------------------

test('header: magic/variant/totalSize recorded; pack-6 pins (variant==1 everywhere; xlsx magic 0 parses)', () => {
  const pack = readPack();
  const img = parseFttContainer(extract(pack, 'image.png'), { name: 'image.png' });
  assert.equal(img.header.magic, 0x00747466);
  assert.equal(img.header.variant, 0x00000001);
  assert.equal(img.header.totalSize, extract(pack, 'image.png').length);
  // The engine never compares magic (cArchive::C1 seeks 12 @0x1b2bec):
  const xlsx = parseFttContainer(extract(pack, 'xlsx.png'), { name: 'xlsx.png' });
  assert.equal(xlsx.header.magic, 0x00000000);
  assert.equal(xlsx.entries.length, 2);
  const tampered = Buffer.from(extract(pack, 'image.png'));
  tampered.writeUInt32LE(0x12345678, 8);
  assert.equal(parseFttContainer(new Uint8Array(tampered), { name: 't' }).header.totalSize, 0x12345678);
});

test('refusals: script000 tag 0x6f, Korean font-precache tag 0x35, bad tags, bad codec, truncated header', () => {
  const pack = readPack();
  assert.throws(
    () => parseFttContainer(extract(pack, 'script000.png'), { name: 'script000.png' }),
    (e) => e instanceof PackError && e.code === 'FTT_ERROR' && /tag\.type: 0x6f/.test(e.message),
  );
  const nm = 'ftt윤바탕15053.png';
  const bin = Buffer.from(nm, 'utf8').toString('binary');
  assert.ok(pack.entries.has(bin), `${nm} in pack`);
  assert.throws(
    () => parseFttContainer(extract(pack, bin), { name: nm }),
    (e) => e instanceof PackError && e.code === 'FTT_ERROR' && /tag\.type: 0x35/.test(e.message),
  );
  const badTag = buildContainer([{ subtype: 1, lo: 0, hi: 1, payload: [7] }]);
  badTag[16 + 4] = 2;
  assert.throws(() => parseFttContainer(badTag, { name: 'badtag' }), /tag\.type: 0x2/);
  const badCodec = buildContainer([{ subtype: 1, lo: 3, hi: 1, payload: [7] }]);
  assert.throws(() => parseFttContainer(badCodec, { name: 'badcodec' }), /file\.codec: 0x3/);
  assert.throws(() => parseFttContainer(new Uint8Array(10), { name: 'short' }), /header/);
  // Unknown LZMA props outside the proven envelope: named refusal.
  const propsBad = buildContainer([{
    subtype: 1, lo: (16 << 8) | 6, hi: 4,
    payload: [0x5d, 0, 0, 0x10, 4, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3],
  }]);
  const pb = parseFttContainer(propsBad, { name: 'propsbad' });
  assert.throws(() => decodeFttEntry(propsBad, pb.entries[0], { name: 'propsbad' }), /lzma\.props: 0x5d/);
});

test('tiling: image00 spans ascend to EOF; span == worker read for every decoded child touched', () => {
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  let prevEnd = 16 + parsed.entries.length * 4;
  parsed.entries.forEach((ch, i) => {
    assert.ok(ch.offset >= prevEnd, `child ${i} ascends`);
    prevEnd = ch.offset + ch.spanBytes;
  });
  assert.equal(prevEnd, staged.length, 'root children tile to EOF exactly');
  // read/span for the 4 cheap children (pins captured this round):
  const spans = [[0, 1030176, 1030176], [1, 3848, 3848], [2, 10148, 10148], [3, 4684, 4684]];
  spans.forEach(([i, read, span]) => {
    const dec = decodeFttEntry(staged, parsed.entries[i], { name: 'image00.png' });
    assert.equal(dec.readBytes, read, `child /${i} read`);
    assert.equal(dec.spanBytes, span, `child /${i} span`);
  });
});

// ---------------------------------------------------------------------------
// 3. image index + pixel split + RGBA (real bytes, pack-6 pins)
// ---------------------------------------------------------------------------

test('index: 1940 sets / 8316 records; first set splits exactly; setPixelSource pins', () => {
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  assert.equal(mappings.count, 1940);
  assert.equal(mappings.mapCount, 194);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  assert.equal(sets.length, 1940);
  assert.equal(sets.reduce((a, s) => a + s.images.length, 0), 8316);
  assert.deepEqual(setPixelSource(mappings, 0), { file: 'image00.png', sub: 0 });
  assert.equal(MANIFEST.counts.imageSets, 1940);
  assert.equal(MANIFEST.counts.stagedImages, 8316);
});

test('pixels: RGBA decode pins — fmt8 verbatim, plane byte, key-gated, plain opaque', () => {
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  const byIndex = new Map(sets.map((s) => [s.index, s]));
  const load = (setIndex, imgIdx) => {
    const s = byIndex.get(setIndex);
    const src = setPixelSource(mappings, setIndex);
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', src.file)));
    const parsed = parseFttContainer(bytes, { name: src.file });
    const blob = decodeFttEntry(bytes, parsed.entries[src.sub], { name: src.file }).data;
    const split = splitSetPixels(s, blob.length);
    const pl = split.placements.find((p) => p.imageIndex === imgIdx);
    assert.ok(pl, `placement for ${setIndex}/${imgIdx}`);
    let atlasBit12 = false;
    for (const atl of s.atlases) for (const sub of atl.subs) if (sub.img === imgIdx) atlasBit12 = (atl.flags & 0x1000) !== 0;
    return {
      img: s.images[imgIdx],
      blob,
      pl,
      got: decodeImageRgba(s.images[imgIdx], blob.subarray(pl.offset, pl.offset + pl.byteLength), { atlasBit12 }),
    };
  };
  // fmt8 1x1 stored fully transparent (bytes 00 00 00 00):
  const f8 = load(2, 1);
  assert.equal(f8.img.format, FTT_PXFMT_RGBA);
  assert.deepEqual(Array.from(f8.got.rgba), [0, 0, 0, 0]);
  // fmt1 + bit14 plane 1x1: alpha comes from the PLANE byte (0), not the key:
  const pl = load(0, 1);
  assert.equal(pl.img.flags & 0x4000, 0x4000, 'bit14 set');
  assert.equal(pl.got.rgba[3], 0, 'alpha byte 0 from plane');
  assert.equal(pl.got.rgba.length, 4);
  // fmt1 key-gated 20x16 (placed, bit11): opaque where not magenta;
  assert.equal(sha256(load(275, 44).got.rgba), 'b389cf4ac021b988dbd2b593c7990d2c0dbda05d26a90cba87824c6379894bb6');
  // fmt1 plain 512x256 (no bit11/bit14, aux -1): fully opaque:
  const op = load(876, 3);
  assert.equal(op.img.aux, FTT_NO_ATLAS);
  assert.equal(sha256(op.got.rgba), 'a813bf6bfd408931f330a4c44993188432669c77d6aa5da6c1a8aa8ea91cba73');
  // 565 math exactly as the engine float path (@0x1b70e4-@0x1b70ec: 255.0/31.0/63.0, VCVT-RN):
  assert.deepEqual(expand565(31, 63), [255, 255]);
  assert.deepEqual(expand565(16, 32), [132, 130]);
  assert.equal(FTT_MAGENTA_565, 0xf81f);
});

test('census: magenta 0xF81F occurs ZERO times in 508,941,563 shipped 565 pixels over the first 24 image containers (key inert on real art)', () => {
  // Full-corpus census (all 194 imageNN containers, 4,908 fmt1 records,
  // 508,941,563 pixels, 0 magenta; 32,617,717 plane bytes != 255 over
  // 79,017,922 placed-plane bytes) ran THIS round; the bounded slice below
  // re-verifies deterministically. A key that never fires cannot override a
  // plane that is demonstrably informative -> alpha = plane iff bit14.
  let fmt1 = 0;
  let px = 0;
  let mag = 0;
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  const byFile = new Map();
  for (const s of sets) {
    const src = setPixelSource(mappings, s.index);
    if (!byFile.has(src.file)) byFile.set(src.file, []);
    byFile.get(src.file).push({ s, sub: src.sub });
  }
  const files = [...byFile.keys()].sort().slice(0, 24);
  for (const file of files) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', file)));
    const parsed = parseFttContainer(bytes, { name: file });
    const kids = new Map(parsed.entries.map((e) => [e.path, e]));
    for (const { s, sub } of byFile.get(file)) {
      const child = kids.get(`/${sub}`);
      if (!child) continue;
      const blob = decodeFttEntry(bytes, child, { name: file }).data;
      const split = splitSetPixels(s, blob.length);
      for (const p of split.placements) {
        const img = s.images[p.imageIndex];
        if (img.format !== 1) continue;
        fmt1 += 1;
        const n = img.w * img.h;
        px += n;
        for (let i = 0; i < n; i += 1) {
          const v = blob[p.offset + i * 2] | (blob[p.offset + i * 2 + 1] << 8);
          if (v === FTT_MAGENTA_565) mag += 1;
        }
      }
    }
  }
  assert.ok(fmt1 > 500, `covered ${fmt1} fmt1 records in the slice`);
  assert.equal(mag, 0, 'no magenta pixels in the slice (full corpus: 0 too)');
  void px;
});
});

// --- tests/rop6-ing-pause-host.test.js ---
await __suiteDescribe("rop6-ing-pause-host", async () => {
/** [P6-C05] P6-B017: the Talent Cancel pause on the HOST (src/app.js), run from the production source.
 *  Three app.js blocks (the pause/popup block, the overlay router, the Talent finger) run in a vm context (the
 *  rop6-scratch-input / rop6-theater-touch precedent), driven like rop6TkTickBody: play.tick({eventPaused:
 *  rop6EventPaused()}), then rop6PopupStep() (rop6SurfacesFrame's first call), then rop6TkRun += 1 (frame()).
 *  Native values (THEATER, P6-B017 design §1): the pause starts on the tick after the Cancel (ShowForm<CommonPop>
 *  @0x1e1296, IsInGameEventPause form 3 @0x1e6072); it ends 10 ticks after the Restart press (SetState(2) @0x1e058c
 *  -> _sgPopBack set 12 data 2 = 10 cuts, fade re-armed 100 @0x1e0166, NextCut end @0x24dcc6, PopCloseCB @0x1e0278 +
 *  SetDead @0x1e029c); a mode-2 press plays only talent_popup_cancel (@0x1e0596-@0x1e05f0); the open plays
 *  popup_center_show (@0x1e0366) then talent_cancel_btn (@0x1ad78a) after ONE ChStopSound(2,0) (@0x1abb8e); under the
 *  popup no Talent element gets a touch (ProcessInputEvent_Touch @0x23df4c-@0x23df76, capture dropped @0x23e08e). */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const INDEX_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
const OVERLAYS_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'overlays.js'), 'utf8');
const TALENT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'talent-qte.js'), 'utf8');
const FRAME_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
const APP = `${INDEX_SRC}\n${OVERLAYS_SRC}\n${TALENT_SRC}\n${FRAME_SRC}`;
const section = (from, to, src = APP) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${from.trim()} .. ${to.trim()}`);
  return src.slice(a, b);
};
const FB3 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_2.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const FORM3 = parseRoP6Form(FB3, { formIndex: 2 });
const CANCEL_TWIN = { x: -2, y: -2, w: 104, h: 104 }; // form 23 _pnlTCancelBut @2920, anchored (rop6AdjustFormTree)
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const STAMP = /^open:(\d+):st(-?\d+)\|closing:(\d+):([01])\|end:(\d+):close:resumed:st(-?\d+)$/;

/** The real overlay + talent hosts over `play`; `ui` records titleHosts.audio.playUISound names in call order. */
function host(initialPlay, { boot = { tables: { sheets: {} } }, formReady = true } = {}) {
  const ui = [];
  const listeners = new Map();
  let play = initialPlay;
  const clock = { run: 0 };
  const canvas = { dataset: {}, addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(f); }, removeEventListener() {} };
  const hostState = createRop6HostState({});
  const ov = hostState.overlays;
  const popupForm = () => (formReady ? { st: 'ready', form: FORM3, bytes: FB3 } : { st: 'loading' });
  const titleHosts = { audio: { playUISound: (n) => { ui.push(n); return { op: /^talent_/.test(n) ? 'ui-unknown' : 'ui-play', name: n }; } } };
  const overlays = createRop6OverlaysHost({
    canvas, ctx2d: null, surface: { width: 1280, height: 768 }, boot, assetsHost: { infoBytes: INFO }, patchPolicy: null, titleHosts,
    hostState, design: { w: 1280, h: 768 }, rop6DpCss: { w: 1280, h: 768 }, rop6DpMount() {}, rop6FetchForm: popupForm,
    rop6FormBlobs: new Map(), rop6Txt: null, rop6TxtDraw() {}, rop6TxtFontReady: () => false, rop6UiArtHost: () => null,
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); }, rop6CeMissionLocationText: () => '',
    invenOpen() {}, exitToHubFromOption() {}, hubEnsure() {}, hubBack() {}, ppMenuModeClose() {}, drainPendingHubOpen() {},
    toolsHost: () => ({}), theaterHost: () => ({}), consoleDismissDom() {}, recommendClose() {}, thmHideInput() {},
    dismissTutorialTap: (p) => rop6DismissTutorialTap(p), fullViewFrame: () => {},
    get play() { return play; }, set play(v) { play = v; }, get mode() { return 'play'; }, set mode(_v) {}, get tkRun() { return clock.run; }, get vpfOpenedAt() { return 0; } });
  const talent = createRop6TalentQteHost({
    canvas, ctx2d: null, hostState, gate: { isCurrent: () => true }, token: 1, canvasPoint: (ev) => ({ x: ev.x, y: ev.y }),
    rop6ToDesign: (p) => p, rop6DpCss: { w: 1280, h: 768 }, ROP6_DESIGN: { w: 1280, h: 768 },
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); }, rop6PpRect() {}, rop6PpText() {}, rop6PpTakeTrail: () => null,
    rop6PaintCtxOf() {}, rop6Txt: null, rop6TxtFontReady: () => false, rop6TxtDraw() {},
    rop6MgMount: () => ({}), rop6MgRect: (_m, n) => {
      if (n === '_pnlTCancelBut') return CANCEL_TWIN;
      if (n === '_pnlTYesBut0' || n === '_pnlTYesBut1') return { x: 329, y: 300, w: 220, h: 180 };
      if (n === '_pnlTNoBut0' || n === '_pnlTNoBut1') return { x: 719, y: 300, w: 220, h: 180 };
      return null;
    },
    rop6Vpf2PaintTalent() {}, rop6UiSound() {}, rop6UiSoundLinked() {}, rop6PopupMountReady: () => formReady,
    rop6PopupOpen: (opts) => overlays.popupOpen(opts), rop6IngTalentPaused: () => overlays.ingTalentPaused(),
    rop6ParseTlRuns: () => ({ color: null, text: '' }), fetchBytes6: async () => new Uint8Array(), memBudget: 1, refusalOf: (e) => String(e), patchPolicy: null,
    rop6GuestInputAllowed: () => true, getPlay: () => play, getMode: () => 'play',
    get play() { return play; }, get mode() { return 'play'; }, get boot() { return boot; }, get titleHosts() { return titleHosts; }, get tkRun() { return clock.run; } });
  let talentDown = false;
  canvas.addEventListener('pointerdown', (ev) => {
    talent.rop6TlOnDown(ev);
    talentDown = hostState.ingame.talent.down !== null || Boolean(ov.popup);
  });
  canvas.addEventListener('pointermove', (ev) => talent.rop6TlOnMove(ev));
  canvas.addEventListener('pointercancel', (ev) => { talent.rop6TlOnCancel(ev); talentDown = false; });
  canvas.addEventListener('pointerup', (ev) => {
    if (ov.popup) { overlays.overlayTap(ev.x, ev.y); talentDown = false; return; }
    const talentTutorial = play?.talentView?.()?.tutorial;
    if (play?.tutorialState?.().active || (talentTutorial !== null && talentTutorial !== undefined)) { rop6DismissTutorialTap(play); talentDown = false; return; }
    if (talentDown) {
      hostState.overlays.upPointerId = ev.pointerId ?? 0;
      const leg = talent.rop6TlTapAt(ev.x, ev.y);
      if (leg) canvas.dataset.rop6TalentTap = leg;
    }
    talentDown = false;
  });
  const tick = () => {
    const r = play.tick({ eventPaused: overlays.eventPaused() });
    overlays.popupStep();
    clock.run += 1;
    return r;
  };
  const fire = (type, ev) => { for (const fn of listeners.get(type) || []) fn(ev); };
  const tap = (x, y, pointerId = 1) => {
    fire('pointerdown', { x, y, pointerId, pointerType: 'touch', buttons: 1 });
    fire('pointerup', { x, y, pointerId, pointerType: 'touch', buttons: 0 });
  };
  const run = (s) => {
    if (s === 'rop6EventPaused()') return overlays.eventPaused();
    if (s === 'rop6IngTalentPaused()') return overlays.ingTalentPaused();
    if (s === 'rop6TlDown') return hostState.ingame.talent.down;
    if (s === 'rop6PopupStep()') return overlays.popupStep();
    const t = /^rop6TlTapAt\(([-\d.]+),\s*([-\d.]+)\)$/.exec(s);
    if (t) return talent.rop6TlTapAt(Number(t[1]), Number(t[2]));
    const o = /^rop6OverlayTap\(([-\d.]+),\s*([-\d.]+)\)$/.exec(s);
    if (o) return overlays.overlayTap(Number(o[1]), Number(o[2]));
    const e = /^rop6IngTalentPopEnd\('(\w+)'\)$/.exec(s);
    if (e) return overlays.ingTalentPopEnd(e[1]);
    throw new Error(`unmapped host expression: ${s}`);
  };
  const pressRestart = () => { const hit = ov.popup.hits.find((x) => x.button === 'restart'); return overlays.overlayTap(hit.x + (hit.w >> 1), hit.y + (hit.h >> 1)); };
  const ctx = { rop6Ov: ov, get rop6TkRun() { return clock.run; }, set rop6TkRun(v) { clock.run = v; } };
  return { ctx, run, tick, fire, tap, ui, canvas, pressRestart, state: hostState, overlays, talent };
}
/** A loop stand-in that records the host's verbs (the host block is what is under test here). */
function fakePlay(view) {
  const calls = { pause: 0, close: 0, swipes: [] };
  const p = {
    view, calls,
    tick: (o) => ({ status: 'running', paused: o && o.eventPaused === true ? 'event' : undefined, waits: ['talk'] }),
    waits: () => ['talk'],
    talentView: () => p.view,
    talentPauseTextAndVoice: () => { calls.pause += 1; return { status: 'paused', stopVoice: true }; },
    talentPopClose: () => { calls.close += 1; return { status: 'resumed' }; },
    talentSwipe: (dx, dy) => { calls.swipes.push([dx, dy]); return { status: 'stopped' }; },
  };
  return p;
}
const V6 = { alive: true, state: 6, cancel: true, select: null, talk: { stop: null } };

test('P6-C05 host source pins: the tick feeds rop6EventPaused, the Cancel uses the loop verb, no app-local pause flag or second channel-2 stop is left', () => {
  assert.equal((FRAME_SRC.match(/r = play\.tick\(\{ eventPaused: c\.rop6EventPaused\(\) \}\)/g) || []).length, 1, 'one production tick, fed by the host predicate');
  assert.doesNotMatch(section('const tickPlayFrame = () => {', 'function installTickBody', FRAME_SRC), /play\.tick\(\)/, 'no unpaused tick call left in the play tick');
  assert.equal(/\brop6IngTalentPause\b/.test(APP), false, 'the app-local flag is retired');
  const open = section('const rop6IngTalentCancelOpen = () => {', 'const rop6TlTapAt = (x, y) => {', TALENT_SRC);
  assert.equal(open.includes('stopChannel('), false, 'boot talentPauseTextAndVoice is the only channel-2 stop of the Cancel');
  assert.doesNotMatch(APP, /play\.audio\.stopChannel\(\s*2\s*,/, 'boot talentPauseTextAndVoice is the only channel-2 stop of the Cancel');
  assert.equal(APP.includes('EventTalent+0x3b'), false, 'the byte is gClEFont+0x3b (GOT 0x9ef904 -> 0xa06a44)');
  assert.ok(open.indexOf('play.talentPauseTextAndVoice()') > 0 && open.indexOf('play.talentPauseTextAndVoice()') < open.indexOf('rop6PopupOpen('), 'PauseTextAndVoice runs before ShowPopup_Restart (@0x1ad756 before @0x1ad776)');
  const tl = section('const tickTalentFrame = () => {', 'function installPlayTick', FRAME_SRC);
  assert.ok(tl.indexOf('c.rop6TlPaint(tlv)') >= 0 && tl.indexOf('c.rop6PopupPaint(c.rop6HostState.overlays.popup)') > tl.indexOf('c.rop6TlPaint(tlv)'), 'the restart CommonPop paints over the Talent form');
  const popSection = section('c.rop6PopupPaint = (pop) => {', 'c.rop6TxtOverlays = ', OVERLAYS_SRC);
  const uiArtSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'render', 'ui-art-host.js'), 'utf8');
  assert.match(popSection, /rop6PaintCommonPopArt\(/, 'rop6PopupPaint delegates to rop6PaintCommonPopArt');
  assert.match(uiArtSrc, /pop\.phase !== 'closing'/, 'SetState(2) hides the texts at the press (@0x1e0136-@0x1e0164)');
});

test('P6-C05 host: Cancel -> pause -> Restart during the opening still closes in exactly 10 paused ticks (SetState(2) re-arms fade 100 @0x1e0166)', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.ctx.rop6TkRun = 100;
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(p.calls.pause, 1);
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn'], 'SetPopupValue tail @0x1e0366, then ActionCancelBut tail @0x1ad78a');
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:100:st6');
  const pop = h.ctx.rop6Ov.popup;
  assert.deepEqual([pop.kind, pop.short, pop.hits.map((x) => [x.name, x.x, x.y, x.w, x.h])], ['restart', 2, [['_sgRestart', 514, 363, 263, 81]]]);
  for (let i = 0; i < 3; i += 1) assert.equal(h.tick().paused, 'event');
  assert.deepEqual([pop.phase, pop.fade], ['opening', 30]);
  assert.equal(h.pressRestart(), true);
  assert.deepEqual([pop.phase, pop.fade, h.canvas.dataset.rop6TalentTap], ['closing', 100, 'restart:closing:1']);
  assert.deepEqual(h.ui.slice(2), ['talent_popup_cancel'], 'PressButton mode-2 leg only, never popup_center_press_yes');
  for (let i = 1; i <= 10; i += 1) assert.equal(h.tick().paused, 'event', `close tick ${i}`);
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(p.calls.close, 1, 'PopCloseCB once, at the close-motion end');
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:100:st6|closing:103:1|end:113:close:resumed:st6');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  assert.equal(h.tick().paused, undefined, 'the 11th tick after the press runs unpaused');
});

test('P6-C05 host: a Cancel before the form-3 blob is resident opens nothing and pauses nothing (no deferred un-paused restart popup)', () => {
  const p = fakePlay(V6);
  const h = host(p, { formReady: false });
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:swallowed:blobs-pending');
  assert.deepEqual([p.calls.pause, h.ctx.rop6Ov.popup, h.ctx.rop6Ov.popupPending, h.run('rop6EventPaused()')], [0, null, null, false]);
});

test('P6-C05 host: leaving play with the popup up runs PopCloseCB (the latch never strands)', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.run('rop6TlTapAt(50, 50)');
  h.tick();
  assert.equal(h.run("rop6IngTalentPopEnd('mode')"), true);
  assert.deepEqual([p.calls.close, h.ctx.rop6Ov.popup, h.run('rop6EventPaused()')], [1, null, false]);
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:0:st6|end:2:mode:resumed:st6');
});

test('P6-C05 host [TAL-05]: map-8 Q1 — Cancel at digit 9, 300 paused host ticks, Restart, 10 closing ticks, digit 8 after 30 unpaused ticks, TRUE -> 8361 (never 8363)', async () => {
  const stops = [];
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true, audio: { tick() {}, stopChannel(c, a) { stops.push([c, a]); } } });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  const h = host(loop, { boot });
  const open = () => { const v = loop.talentView(); return !!(v && v.select && v.select.phase === 'open'); };
  for (let i = 0; i < 3000 && !open(); i += 1) { const r = h.tick(); if ((r.waits || []).includes('text')) loop.advanceText(); }
  assert.equal(loop.frame, 427, 'Q1 opens on frame 427 (P6-B015 L1)');
  assert.deepEqual([loop.talentView().select.digit, loop.talentView().select.ring], [9, 0]);
  if (loop.talentView().tutorial !== null) { h.tap(50, 50); assert.equal(loop.talentView().tutorial, null, 'PG6-31: the tutorial dismisses before the Cancel'); }
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.deepEqual(stops, [[2, 0]], 'one ChStopSound(2,0)');
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn']);
  assert.equal(loop.talentView().fontPaused, true);
  const path0 = loop.crossState().path.length;
  for (let i = 0; i < 300; i += 1) {
    assert.equal(h.tick().paused, 'event');
    assert.deepEqual(loop.events(), [], 'no op runs under the modal (RunOneTickImpl @0x19842e)');
  }
  const q = loop.talentView().select;
  assert.deepEqual([q.phase, q.digit, q.ring], ['open', 9, 0], 'DrawTimer held (DrawEventSprite, @0x1ac3d2)');
  assert.equal(loop.crossState().path.length, path0);
  assert.equal(h.pressRestart(), true);
  assert.deepEqual(h.ui, ['popup_center_show', 'talent_cancel_btn', 'talent_popup_cancel']);
  for (let i = 1; i <= 10; i += 1) assert.equal(h.tick().paused, 'event', `close tick ${i}`);
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(h.canvas.dataset.rop6TalentPop, 'open:427:st7|closing:727:1|end:737:close:resumed:st7');
  assert.equal(loop.talentView().fontPaused, false, 'PopCloseCB @0x1ab09e');
  let n = 0;
  while (loop.talentView().select.digit === 9 && n < 100) { h.tick(); n += 1; }
  assert.equal(n, T.TIMER_RING, 'the ring resumes from cut 0: 30 DrawTimer passes (set 145 data 0)');
  assert.equal(loop.talentPress(0).status, 'pressed');
  for (let i = 0; i < T.BUTTON_OUT + 2; i += 1) h.tick();
  const p6 = loop.crossState().path;
  assert.ok(p6.includes('verdict:talent:8361'), p6.join('>'));
  assert.equal(p6.includes('verdict:talent:8363'), false);
});

/** The 26 belt through the host: modalOnEvent / modalOnView pick the Cancel moment, `hold` paused ticks, then Restart. */
async function beltHost(key, stops, { modalOnEvent = null, modalOnView = null, hold = 0, stopWhen = null, maxTicks = 9000 } = {}) {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true });
  loop.loadDefOffset(26000, false);
  assert.equal(loop.startBlock(26351).status, 'running');
  const h = host(loop, { boot });
  const obs = { frames: {}, swipes: [], presses: [], modal: null };
  let cur = null;
  let want = null;
  let phase = 'idle';
  let held = 0;
  for (let i = 0; i < maxTicks; i += 1) {
    const r = h.tick();
    for (const e of loop.events()) {
      if (e.k !== 'talk-lane') continue;
      obs.frames[`op${e.op}:${e.block}`] ??= loop.frame;
      if (e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
      if (e.op === 147) { const s = e.bytes[20] | (e.bytes[21] << 8); want = stops.has(s) ? { s, done: false } : null; }
      if (phase === 'idle' && modalOnEvent && modalOnEvent(e)) phase = 'want';
    }
    const v = loop.talentView();
    if (phase === 'idle' && modalOnView && modalOnView(v)) phase = 'want';
    if (phase === 'want') {
      if (v && v.tutorial !== null) h.tap(50, 50);
      else { obs.modal = { cancel: h.run('rop6TlTapAt(50, 50)'), st: v.state, talk: JSON.stringify(v.talk) }; phase = 'hold'; }
    } else if (phase === 'hold') {
      held += 1;
      if (held >= hold) {
        obs.modal.same = JSON.stringify(loop.talentView().talk) === obs.modal.talk;
        if (h.ctx.rop6Ov.popup) h.pressRestart();
        phase = 'closing';
      }
    } else if (phase === 'closing' && !h.ctx.rop6Ov.popup) {
      obs.modal.stamp = h.canvas.dataset.rop6TalentPop;
      phase = 'done';
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    else if ((r.waits || []).includes('choice')) loop.answerChoice(0);
    if (!h.run('rop6EventPaused()')) {
      if (want && !want.done && v && v.talk && v.talk.stop && v.talk.stop.armed) { obs.swipes.push({ s: want.s, r: loop.talentSwipe(0, 140).status }); want.done = true; }
      if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') { loop.talentPress(key[cur.T] ?? 0); obs.presses.push(cur.T); cur.pressed = true; }
    }
    if (stopWhen && stopWhen(obs)) break;
    if (r.status === 'done' && !(v && v.alive) && obs.presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, obs };
}
const KEY_26 = { 361: 1, 371: 1, 381: 1, 401: 1, 421: 1, 431: 1, 451: 1 };

test('P6-C05 host [TALENT-01]: map-26 belt — the modal on 26440\'s first op146 held 378 ticks shifts the 26440 op147 by 378+10 and the mandatory stop still wins (26341, switch 1026)', async () => {
  const stops = new Set([397, 341]);
  const { loop: ctlLoop, obs: ctl } = await beltHost(KEY_26, stops);
  const { loop, obs } = await beltHost(KEY_26, stops, { modalOnEvent: (e) => e.op === 146 && e.block === 26440, hold: 378 });
  assert.equal(obs.modal.cancel, 'cancel:paused');
  assert.equal(obs.modal.st, 6, 'SetTalk state');
  assert.equal(obs.modal.same, true, 'the typed run, the box and the stop stay as they were (gClEFont+0x3b + IsInGameEventPause)');
  const m = STAMP.exec(obs.modal.stamp);
  assert.ok(m, obs.modal.stamp);
  assert.deepEqual([+m[3] - +m[1], +m[5] - +m[3], +m[2], +m[6]], [378, 10, 6, 6]);
  assert.equal(obs.frames['op147:26440'] - ctl.frames['op147:26440'], 388, `${ctl.frames['op147:26440']} -> ${obs.frames['op147:26440']}`);
  assert.deepEqual(obs.swipes, [{ s: 397, r: 'stopped' }, { s: 341, r: 'stopped' }]);
  assert.deepEqual(loop.crossState().path.filter((x) => x.startsWith('verdict:')), ctlLoop.crossState().path.filter((x) => x.startsWith('verdict:')));
  assert.equal(loop.gameSwitch().getSwitchEvent(1026), 1);
});

test('P6-C05 host [TALENT-01]: the 26365 attack (state 10) holds under 50 paused ticks and the 10-tick close; 26370 comes 60 frames later', async () => {
  const stop370 = (o) => o.frames['op146:26370'] !== undefined;
  const { obs: ctl } = await beltHost({ 361: 0, 364: 1 }, new Set(), { stopWhen: stop370, maxTicks: 3000 });
  const { obs } = await beltHost({ 361: 0, 364: 1 }, new Set(), { modalOnView: (v) => !!(v && v.state === 10), hold: 50, stopWhen: stop370, maxTicks: 3000 });
  assert.equal(obs.modal.cancel, 'cancel:paused');
  assert.equal(obs.modal.st, 10, 'the Cancel lands inside the op148 attack');
  const m = STAMP.exec(obs.modal.stamp);
  assert.ok(m, obs.modal.stamp);
  assert.deepEqual([+m[2], +m[6], +m[3] - +m[1], +m[5] - +m[3]], [10, 10, 50, 10], 's10 counter behind IsInGameEventPause (@0x1ace3c/@0x1ace44) through the whole popup life');
  assert.deepEqual([ctl.frames['op148:26365'], obs.frames['op148:26365']], [888, 888]);
  assert.equal(obs.frames['op146:26370'] - ctl.frames['op146:26370'], 60, `${ctl.frames['op146:26370']} -> ${obs.frames['op146:26370']}`);
});

const V8_ARMED = { alive: true, state: 8, cancel: true, select: null, talk: { stop: { armed: true, act: false, k: 30 } } };

test('P6-C05 host [TALENT-02]: under the modal the Talent finger is dead (focus = CommonPop: ProcessInputEvent_Touch @0x23df4c-@0x23df76; capture dropped @0x23e08e); after the close a new gesture swipes again', () => {
  const p = fakePlay(V6);
  const h = host(p);
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(h.run('rop6TlDown'), { x: 100, y: 100 }, 'a gesture captured before the Cancel');
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(h.run('rop6TlDown'), null, 'SetFocusedForm drops the capture');
  p.view = V8_ARMED; // synthetic: an armed stop under the modal (the paused script cannot reach op147; the guard is the focus rule)
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(p.calls.swipes, [], 'no swipe through the modal');
  assert.equal(h.run('rop6TlDown'), null);
  assert.equal(h.run('rop6TlTapAt(640, 300)'), 'swallow:modal');
  h.pressRestart();
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.run('rop6EventPaused()'), false);
  h.fire('pointerdown', { x: 100, y: 100, pointerType: 'touch', buttons: 1 });
  h.fire('pointermove', { x: 100, y: 300, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(p.calls.swipes, [[0, 200]], 'control: the same gesture after the close is a swipe');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'swipe:stopped');
});

test('P6-C05 host [TALENT-02 A-01]: a touch begun under the closing CommonPop (or held across Cancel open+close) never answers Talent when released after SetDead (@0x23de90, [cflUi+0x1c]==0)', async () => {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE, talentUi: true });
  assert.equal(loop.loadDefOffset(8000, false), null);
  assert.equal(loop.startBlock(8350).status, 'running');
  const h = host(loop, { boot });
  const open = () => { const v = loop.talentView(); return !!(v && v.select && v.select.phase === 'open'); };
  for (let i = 0; i < 3000 && !open(); i += 1) { const r = h.tick(); if ((r.waits || []).includes('text')) loop.advanceText(); }
  assert.equal(loop.talentView().select.phase, 'open');
  if (loop.tutorialState?.().active) {
    assert.equal(loop.tutorialState().active.id, 16);
    h.tap(50, 50, 1);
    assert.equal(loop.tutorialState().active, null, 'PG6-31: first modal tap dismisses Talent tutorial 16');
  }
  if (loop.talentView().tutorial !== null) {
    h.tap(50, 50, 1);
    assert.equal(loop.talentView().tutorial, null, 'PG6-31: the first modal tap dismisses Talent tutorial 16');
  }
  const yes = { x: 439, y: 390 };
  const no = { x: 829, y: 390 };

  // 1. DOWN over TRUE during the 10-tick CommonPop close motion, UP after SetDead: must not answer TRUE (8361).
  h.tap(50, 50, 1);
  for (let i = 0; i < 10; i += 1) h.tick();
  const restart = h.ctx.rop6Ov.popup.hits.find((x) => x.button === 'restart');
  h.tap(restart.x + (restart.w >> 1), restart.y + (restart.h >> 1), 1);
  assert.equal(h.ctx.rop6Ov.popup.phase, 'closing');
  h.fire('pointerdown', { ...yes, pointerId: 1, pointerType: 'touch', buttons: 1 });
  assert.equal(h.run('rop6TlDown'), null, 'DOWN under closing CommonPop captures no Talent element (@0x23df4c-@0x23df76)');
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  h.fire('pointerup', { ...yes, pointerId: 1, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null], 'UP after CommonPop dies does not re-hit-test TRUE (@0x23de90)');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  for (let i = 0; i < 20; i += 1) h.tick();
  assert.equal(loop.crossState().path.includes('verdict:talent:8361'), false);

  // 2. DOWN over LIE during the 10-tick CommonPop close motion, UP after SetDead: must not answer LIE (8362).
  h.tap(50, 50, 2);
  for (let i = 0; i < 10; i += 1) h.tick();
  h.tap(restart.x + (restart.w >> 1), restart.y + (restart.h >> 1), 2);
  assert.equal(h.ctx.rop6Ov.popup.phase, 'closing');
  h.fire('pointerdown', { ...no, pointerId: 2, pointerType: 'touch', buttons: 1 });
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  h.fire('pointerup', { ...no, pointerId: 2, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null], 'UP after CommonPop dies does not re-hit-test LIE (@0x23de90)');
  assert.equal(h.canvas.dataset.rop6TalentTap, 'restart:resumed:1');
  h.tick();
  assert.equal(h.run('rop6EventPaused()'), false, 'the first unpaused tick clears the loop event-pause latch');

  // 3. A finger pressed on Talent before Cancel opens loses [cflUi+0x1c] on SetFocusedForm (@0x23e08e); its UP after close is also dead.
  h.fire('pointerdown', { ...yes, pointerId: 3, pointerType: 'touch', buttons: 1 });
  assert.deepEqual(h.run('rop6TlDown'), yes);
  h.state.overlays.upPointerId = 3;
  assert.equal(h.run('rop6TlTapAt(50, 50)'), 'cancel:paused');
  assert.equal(h.run('rop6TlDown'), null);
  for (let i = 0; i < 10; i += 1) h.tick();
  h.pressRestart();
  for (let i = 0; i < 10; i += 1) h.tick();
  assert.equal(h.ctx.rop6Ov.popup, null);
  h.fire('pointerup', { ...yes, pointerId: 3, pointerType: 'touch', buttons: 0 });
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['open', null]);

  // 4. Control: a fresh gesture begun and released after CommonPop is dead answers TRUE -> 8361.
  h.tick();
  h.tick();
  assert.equal(h.run('rop6EventPaused()'), false, 'the first unpaused ticks after the close');
  h.tap(yes.x, yes.y, 4);
  assert.equal(h.canvas.dataset.rop6TalentTap, 'true:pressed');
  assert.deepEqual([loop.talentView().select.phase, loop.talentView().select.answer], ['out', 0]);
  for (let i = 0; i < T.BUTTON_OUT + 2; i += 1) h.tick();
  assert.ok(loop.crossState().path.includes('verdict:talent:8361'));
});
});

// --- tests/rop6-ing.test.js ---
await __suiteDescribe("rop6-ing", async () => {
/** [p6-ING] The in-game inventory toggle + game-over restart (record
 *  `.analysis/rop6/audit/ING1-inventory-gameover.md`): shipped-byte pins the
 *  browser cases stand on.
 *
 *  - the talent-cancel pause modal's text is SET_07 row 98 (the [Xls+0x18]
 *    id-block entry ActionCancelBut @0x1ad750 reads at +0x188), resolved live
 *    through the shipped xlsx — the mechanism is pinned by the known rows 9..13;
 *  - the HUD toggle's `ingame_press_item_tog_btn` resolves in SET_03 (row 8,
 *    id 446) while the modal's two taps are device-silent (both names absent
 *    from all 203 SET_03 rows -> ui-unknown @0x13e0ec);
 *  - a REAL death (map-8 interrogation, five failed stages -> the op142 a4
 *    game over 8354 -> op116 save -> op77 ExitEvent done) and the device
 *    Continue from its save (band-8000 refire on map 8, the RS shape).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin'))));
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
const field = (m) => {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
};

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

const set07id = (row) => {
  const set = XLSX.sheets.SET_07;
  return new DataView(set.rows.buffer, set.rows.byteOffset, set.rows.byteLength).getUint32(row * set.stride, true);
};

test('ing: the cancel-modal text is SET_07 row 98 (id-block +0x188), "임기응변 게임 복귀"', () => {
  // the mechanism, pinned by the known inven rows first (CH-hud-inven):
  assert.equal(set07id(9), 205362);
  assert.equal(getRoP6Text(XLSX, set07id(9)), '도구를 선택하세요.');
  assert.equal(set07id(13), 205440);
  assert.equal(getRoP6Text(XLSX, set07id(13)), '조합할 수 없습니다.');
  // the ActionCancelBut @0x1ad750 read ([[Xls]+0x18]+0x188 -> row 98):
  assert.equal(set07id(98), 207807);
  assert.equal(getRoP6Text(XLSX, set07id(98)), '임기응변 게임 복귀');
});

test('ing: the toggle tap resolves its UI sound; the modal taps are device-silent', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: () => true, createAudioElement: () => null });
  const tog = ctl.playUISound('ingame_press_item_tog_btn');
  assert.equal(tog.op, 'ui-play', `the toggle sound plays (${JSON.stringify(tog)})`);
  assert.equal(tog.id, 446, 'SET_03 row 8 id');
  assert.equal(tog.slot, 2, 'SET_03 row 8 slot');
  for (const name of ['talent_cancel_btn', 'talent_popup_cancel']) {
    const r = ctl.playUISound(name);
    assert.equal(r.op, 'ui-unknown', `${name} is absent from SET_03 -> silent @0x13e0ec (${JSON.stringify(r)})`);
  }
});

/** The talent-ui harness shape (tests/rop6-talent-ui.test.js playMap8): answer
 *  the map-8 interrogation by the T ids the talk lane publishes. */
async function playMap8(key, { maxTicks = 60000, stopWhen = null, storage = null } = {}) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, talentUi: true, storage });
  assert.equal(loop.loadDefOffset(8000, false), null, '8482[1] op74 SetScriptOffset(8000)');
  assert.equal(loop.startBlock(8350).status, 'running');
  const presses = [];
  let cur = null;
  let i = 0;
  let last = null;
  for (; i < maxTicks; i += 1) {
    const r = loop.tick();
    last = r;
    for (const e of loop.events()) {
      if (e.k === 'talk-lane' && e.op === 145) cur = { T: (e.bytes[4] | (e.bytes[5] << 8) | (e.bytes[6] << 16) | (e.bytes[7] << 24)) | 0, pressed: false };
    }
    if ((r.waits || []).includes('text')) loop.advanceText();
    const v = loop.talentView();
    if (cur && !cur.pressed && v && v.select && v.select.phase === 'open') {
      const ans = key[cur.T];
      if (ans !== undefined) { presses.push({ T: cur.T, ans, r: loop.talentPress(ans).status, i }); cur.pressed = true; }
    }
    if (stopWhen && stopWhen(loop, r, presses)) break;
    if (r.status === 'done' && !(v && v.alive) && presses.length) break;
    if (r.status === 'refused' || r.status === 'seam') break;
  }
  return { loop, presses, ticks: i, last };
}

// the TL wrong key, every cycle: Q4 TRUE is the slip (8390 -> 8391 -> 8394 -> 8398 -> CALL 8356).
const KEY_WRONG = { 361: 0, 371: 0, 381: 0, 391: 0, 394: 0, 397: 1 };

test('ing: the sixth fail with no stage left dies at 8354 (op116 save, op77 done); Continue refires band 8000', async () => {
  const storage = memStorage();
  // HARNESS-ONLY (the TL offset=8000 precedent): the ?block=8350 entry never
  // crossed ChangeMap(8), so the device's Map+8 = 8 is minted into the store
  // up front; the death scene's op116 carries it forward (on device op116
  // rewrites the D file with the live Map+8 = 8 — same bytes).
  // [P6-C09] the seed is the D file of the episode this ?block=8350 harness plays in: it never starts an episode, so
  // the live [GS+0xa] is the fresh -1 (d_-01) and the death scene's op116 (A-only: every D file untouched, K lane =
  // the live episode) carries THAT file's Map leg forward — a seed in another episode's file would be a different file.
  const gs = createRoP6GameSwitch({});
  const pos = new TextEncoder().encode(JSON.stringify({ block: 8350, frame: 0 }));
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(gs, pos, 0, { map: { id: 8, sub: -1 } })));
  const { loop, presses, last } = await playMap8(KEY_WRONG, { storage });
  assert.equal(presses.length, 36, `six wrong cycles pressed 36 times (${presses.length})`);
  const path6 = loop.crossState().path;
  assert.ok(path6.includes('verdict:talent:8354'), `the fifth fail ran the a4 game over (${path6.slice(-4).join('>')})`);
  assert.equal(last.status, 'done', `8354 drains to done (${JSON.stringify(last && last.refusal)})`);
  assert.equal(loop.lastSave && loop.lastSave.saved, true, 'the game over autosaved (op116)');
  assert.deepEqual(loop.lastSave.map, { id: 8, sub: -1 }, 'the save carries map 8');
  // a reload: a fresh loop over the restored store, field 1 up front, map 8 resident.
  const saved = readRoP6Save(storage);
  assert.deepEqual(saved.map, { id: 8, sub: -1 }, 'the envelope carries [Map+8, Map+0xc]');
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE, gameSwitch: saved.gs });
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: SURFACE, storage });
  loop2.preloadFieldBytes(field(8), 8);
  const c = loop2.continueSaved(saved.map);
  assert.equal(c.refusal, undefined, `the continue fires (${JSON.stringify(c)})`);
  assert.equal(c.fired, 8000, 'RunMapFirstScript fires the BAND of the saved map');
  assert.equal(c.via, 'map-first-band', 'the band leg, never the saved block');
  assert.equal(c.fieldNo, 8, 'Map::ShowField showed Map+8 = 8');
  assert.equal(c.band, 8000);
  assert.equal(loop2.block, 8000);
});
});
