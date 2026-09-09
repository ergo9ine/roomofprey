/** [p6-EP] the episode screen by touch (THEATER build): episode switch,
 *  mission-type tabs, the finger-scrolled row list.
 *
 *  Byte pins read `.analysis/rop6/native/assets/guest/
 *  libmyst2.theater.5579f076.arm32` (the build the device runs); form rects
 *  read the staged gameui blobs (public/assets6/blobs/gameui.png); the
 *  integration cases drive the REAL SET_15/SET_16 sheets. Record:
 *  .analysis/rop6/audit/EP1-episode-touch.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import { rop6AdjustFormTree } from '../src/ui/rop6/summary.js';
import {
  ROP6_EP_ARROWS,
  ROP6_EP_TABS,
  ROP6_EP_GESTURE,
  ROP6_EP_FADE,
  ROP6_MISSION_LIST,
  ROP6_EPISODE_FORM,
  createRoP6ScrollContainer,
  createRoP6EpisodeListInput,
  createRoP6EpisodeTransition,
  mountRoP6EpisodeScreen,
  roP6EpisodeRowsModel,
  rop6EpArrowHit,
  rop6EpArrowTarget,
  rop6EpSubGoalParents,
  rop6EpTabHit,
  rop6TouchFlickEvent,
} from '../src/ui/rop6/screens.js';
// V-EP mustFix 1/2: the anchored list area and the tab-tap sounds (namespace
// import: a missing export fails its own test, not the whole file).
import * as screens from '../src/ui/rop6/screens.js';
import { createRoP6AudioController } from '../src/game/rop6/audio.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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
  const { createRoP6EpisodeWiring, parseRoP6MenuForms } = await import('../src/game/rop6/boot.js');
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
