// Consolidated unit suite (1 source file): tests/unit/rop5/rop5-native-p4.test.js
import { audioHandle, createRoP5Audio, ROP5_OPT_VOL_DEFAULTS, rop5MixVol } from '../../../src/packs/rop5/core/audio.js';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { createRoP5EmptyPayload, installRoP5Save, readRoP5Save, writeRoP5Save } from '../../../src/packs/rop5/core/save.js';
import { getRoP5InsightRightIdx, getRoP5InsightStr, getRoP5SubsAns, getRoP5SubsClue, getRoP5SubsPointX, getRoP5SubsPointY, getRoP5Text, parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import { beenHit, isTouchable } from '../../../src/packs/rop5/ui/hittest.js';
import { assertLiveForm, buildRoP5CollectionState, buildRouteNodes, canActivateSubChapter, continueAvailable, createOptionState, createRoP5CollectionView, createRoP5ConfirmView, GAMEMENU_WIRING, gameMenuPress, hitRowAt, isNodePlayable, loadingBtnCallback, LOADMENU_WIRING_DEAD, offlineFreshProgress, OPTION_ROWS, OPTION_WIRING, optionAppearEnd, optionClose, optionDefaultConfirm, optionLabels, optionOpen, optionPress, POPUP_TYPES, POPUP_WIRING, popupYesNo, popupYesNoLabels, readRoP5CollectionItem, ROP5_COLLECTION_CATEGORY, ROP5_COLLECTION_COUNTS, ROP5_COLLECTION_NATIVE, ROP5_COLLECTION_SHEETS, ROP5_COMMON_POPUP_ROWS, ROP5_FORM_COLLECTION_CHAR, ROP5_FORM_COLLECTION_COMMON, ROP5_FORM_COLLECTION_COMMON_DRIVER, ROP5_FORM_COLLECTION_INTRO, ROP5_FORM_COLLECTION_MAIN, ROP5_FORM_COLLECTION_OTHER, ROP5_FORM_COMMONPOPUP, ROP5_FORM_GAMEMENU, ROP5_FORM_LOADMENU_DEAD, ROP5_FORM_OPTIONS, ROP5_FORM_REACHABILITY, ROP5_FORM_ROUTE, ROP5_FORM_SYSTEMMENU, ROP5_FORM_USERSAVE_DEAD, ROP5_GAMEMENU_STATE, ROP5_NODE_STATE, ROP5_OPTION_LEVEL_MAX, ROP5_OPTION_LEVEL_MIN, ROP5_OPTION_MODE_GAMEPLAY, ROP5_OPTION_MODE_INITIAL, ROP5_OPTION_MODE_ROWS, ROP5_OPTION_MODE_SOUND, ROP5_OPTION_PUSH_UNKNOWN, ROP5_OPTION_VOL_STEP, ROP5_POPUP_CALLBACKS, ROP5_SAVE_POPUP_TEXT_ROWS, ROP5_SMALLPOPUP_CALLBACKS, ROP5_SYS_TOUCH_ACTIVATE, ROP5_SYSMENU_EXIT, ROP5_TOUCH_ACTIVATE, roP5CollectionActivate, roP5CollectionHit, roP5CollectionPageCount, roP5CollectionUnlocksFromGameSwitch, roP5CollectionViewRows, roP5ConfirmActivate, roP5ConfirmRows, rop5FormControlCensus, rop5RouterReachability, ROUTE_CLOSE_DESTINATIONS, ROUTE_WIRING, routeButtonPress, routeChapterContinueLands, routeCloseDestination, routeNodeRows, selectRoP5CollectionCategory, selectRoP5CollectionItem, selectRouteNode, SUBCHAPTER_KIND_MAIN, SUBCHAPTER_KIND_SUB, summarizeSaveSlots, SYSTEMMENU_WIRING, systemMenuBackToMain, systemMenuPress, wiredRegsFor, wiringForScreen } from '../../../src/packs/rop5/ui/screens.js';
import { paintRoP5Collection } from '../../../src/packs/rop5/render/collection-paint.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { loadGameui } from '../../fixtures/rop5-ui/regen.mjs';
import { referencePackEntry } from '../../helpers/rop5-reference-pack.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** RoP5 screens (P5-L): route select, save, options — proofs from real bytes.
 *
 * Conventions (see tests/rop5-ui.test.js): the pack is read directly with
 * test-only scaffolding. MOVE BACK: if `scripts/rop5-pack.mjs` ever gains a
 * test-exported `extractEntry`, replace `readStored` below with it.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PACK = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');
const GUEST = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'guest', 'libmyst.original.arm32');
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-screens', 'census.json'), 'utf8'));

// MOVE BACK: test-only stored-entry reader; replace with a
// scripts/rop5-pack.mjs export if one ever exists (same note as elsewhere).
function readStored(zipPath, want) {
  if (!fs.existsSync(zipPath)) return referencePackEntry(want); // clean checkout: committed bytes, sha256-checked against the reference pin
  const buf = fs.readFileSync(zipPath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  const lo = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= lo; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD found');
  const count = view.getUint16(eocd + 10, true);
  const cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for (let i = 0; i < count; i += 1) {
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const nlen = view.getUint16(p + 28, true);
    const elen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const nm = dec.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nlen));
    const localOff = view.getUint32(p + 42, true);
    if (nm === want) {
      assert.equal(method, 0, `${want} is stored`);
      const llen = view.getUint16(localOff + 26, true);
      const xlen = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + llen + xlen;
      return new Uint8Array(buf.buffer, buf.byteOffset + start, csize);
    }
    p += 46 + nlen + elen + clen;
  }
  assert.fail(`pack entry ${want} not found`);
}

function classesOf(s) {
  const h = { hangul: 0, digit: 0, latin: 0, space: 0, punct: 0, other: 0 };
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) h.hangul += 1;
    else if (c >= 0x30 && c <= 0x39) h.digit += 1;
    else if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) h.latin += 1;
    else if (c === 0x20) h.space += 1;
    else if (c < 0x80) h.punct += 1;
    else h.other += 1;
  }
  return h;
}

const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};

// --- screens: form ids + control census from the real bytes ---------------

test('screens: form ids and control census (gameui bytes)', async () => {
  assert.equal(ROP5_FORM_ROUTE, 43); // ID @0x2b6088
  assert.equal(ROP5_FORM_OPTIONS, 14); // ID @0x2b60fc
  assert.equal(ROP5_FORM_GAMEMENU, 4); // ID @0x2b6124
  assert.equal(ROP5_FORM_COMMONPOPUP, 8); // ID @0x2b6114
  assert.equal(ROP5_FORM_LOADMENU_DEAD, 16); // ID @0x2b60f4
  assert.equal(ROP5_FORM_USERSAVE_DEAD, 10); // ID @0x2b6108
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  assert.equal(parsed.forms.length, 76);
  for (const [id, want] of Object.entries(CENSUS.forms)) {
    const f = parsed.forms[Number(id) - 1];
    assert.equal(f.regOrder.length, want.regOrder, `form ${id} registered`);
    assert.equal(f.children.length, want.top, `form ${id} top-level`);
    assert.deepEqual([f.header.w, f.header.h], want.header, `form ${id} header`);
  }
});

test('screens: wired regs exist with pinned kinds/rects (gameui bytes)', async () => {
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  for (const [id, regs] of Object.entries(CENSUS.wired)) {
    const f = parsed.forms[Number(id) - 1];
    for (const [reg, kind, idHex, rect] of regs) {
      const c = f.regOrder[reg];
      assert.ok(c, `form ${id} reg ${reg} exists`);
      assert.equal(c.kind, kind, `form ${id} reg ${reg} kind`);
      assert.equal(`0x${c.idWord.toString(16)}`, idHex, `form ${id} reg ${reg} id`);
      assert.deepEqual([c.x, c.y, c.w, c.h], rect, `form ${id} reg ${reg} rect`);
    }
  }
});

test('screens: wiring tables match the OnConstruct decodes', () => {
  assert.equal(ROUTE_WIRING.length, 22); // OnConstruct @0x105058
  assert.equal(OPTION_WIRING.length, 30); // OnConstruct @0x102614
  assert.equal(GAMEMENU_WIRING.length, 10); // OnConstruct @0x101da4
  assert.equal(POPUP_WIRING.length, 14); // OnConstruct @0x10208c
  assert.equal(LOADMENU_WIRING_DEAD.length, 11); // OnConstruct @0x102b28
  // Keypress counts per screen.
  assert.equal(ROUTE_WIRING.filter((w) => w.event === 1).length, 12);
  assert.equal(OPTION_WIRING.filter((w) => w.event === 1).length, 19);
  assert.equal(GAMEMENU_WIRING.filter((w) => w.event === 1).length, 5);
  assert.equal(POPUP_WIRING.filter((w) => w.event === 1).length, 4);
  // Thunk step is 12 B on every form (12 B thunks).
  for (const table of [ROUTE_WIRING, OPTION_WIRING, GAMEMENU_WIRING, POPUP_WIRING]) {
    const codes = table.map((w) => parseInt(w.code, 16));
    for (let i = 1; i < codes.length; i += 1) {
      assert.equal(codes[i] - codes[i - 1], 12, `${table[i].panel} thunk step`);
    }
  }
  // Regs are unique per (screen, event), except popup reg 0 (draw+process).
  for (const table of [ROUTE_WIRING, OPTION_WIRING, GAMEMENU_WIRING, POPUP_WIRING, LOADMENU_WIRING_DEAD]) {
    const seen = new Set();
    for (const w of table) {
      const key = `${w.reg}:${w.event}`;
      assert.ok(!seen.has(key), `dup ${key}`);
      seen.add(key);
    }
  }
  assert.deepEqual(wiringForScreen(43), ROUTE_WIRING);
  assert.deepEqual(wiringForScreen(14), OPTION_WIRING);
  assert.deepEqual(wiringForScreen(4), GAMEMENU_WIRING);
  assert.deepEqual(wiringForScreen(8), POPUP_WIRING);
});

// --- screens: vtable handler resolution from the guest binary -------------
// MOVE BACK: test-only ELF/dynsym reader. If tools/rop-audit ever grows a
// JS-callable symbol API, replace `guestSyms` with it.

function guestSyms() {
  const buf = fs.readFileSync(GUEST);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = (o) => view.getUint16(o, true);
  const u32 = (o) => view.getUint32(o, true);
  const phoff = u32(0x1c);
  const phentsize = u16(0x2a);
  const phnum = u16(0x2c);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (u32(p) === 1) segs.push([u32(p + 8), u32(p + 4), u32(p + 16)]); // vaddr, off, filesz
  }
  const off = (va) => {
    for (const [v, o, s] of segs) if (va >= v && va < v + s) return va - v + o;
    throw new Error(`vaddr 0x${va.toString(16)} unmapped`);
  };
  const shoff = u32(0x20);
  const shentsize = u16(0x2e);
  const shnum = u16(0x30);
  const shstrndx = u16(0x32);
  const sh = (i) => {
    const p = shoff + i * shentsize;
    return { name: u32(p), type: u32(p + 4), addr: u32(p + 12), off: u32(p + 16), size: u32(p + 20), link: u32(p + 24) };
  };
  const strSec = sh(shstrndx);
  const secName = (i) => {
    const s = sh(i);
    let e = strSec.off + s.name;
    while (view.getUint8(e) !== 0) e += 1;
    return Buffer.from(buf.subarray(strSec.off + s.name, e)).toString('utf8');
  };
  let dynsym = null;
  for (let i = 0; i < shnum; i += 1) if (secName(i) === '.dynsym') dynsym = sh(i);
  assert.ok(dynsym, '.dynsym found');
  const strtab = sh(dynsym.link);
  const byAddr = new Map();
  const byName = new Map();
  for (let o = 0; o < dynsym.size; o += 16) {
    const p = dynsym.off + o;
    const nm = u32(p);
    const val = u32(p + 4);
    const size = u32(p + 8);
    if (nm === 0) continue;
    let e = strtab.off + nm;
    while (view.getUint8(e) !== 0) e += 1;
    const name = Buffer.from(buf.subarray(strtab.off + nm, e)).toString('utf8');
    byAddr.set(val, { name, size });
    byName.set(name, { val, size });
  }
  return {
    u32at: (va) => u32(off(va)),
    bytesAt: (va, n) => Buffer.from(buf.subarray(off(va), off(va) + n)).toString('hex'),
    byAddr,
    byName,
  };
}

test('screens: game vtable slots resolve to the wired handlers (guest bytes)', () => {
  const { u32at, byName } = guestSyms();
  // [vtable, slotOffset(0x128+4k), handlerSymbol]: one pin per live form,
  // plus the dead-form purity pin.
  const pins = [
    [0x2a9998, 0x16c, '_ZN17cGameMainMenuForm31_pnlTouch_OptionBtn__OnKeypressEP13cflUiEventArg'],
    [0x2a9998, 0x128, '_ZN17cGameMainMenuForm18_pnlBGArea__OnDrawEP13cflUiEventArg'],
    [0x2a8e90, 0x188, '_ZN17cGameInOptionMenu25_pnlCancelBtn__OnKeypressEP13cflUiEventArg'],
    [0x2a8e90, 0x128, '_ZN17cGameInOptionMenu30_pnlGamePlay_TextLine1__OnDrawEP13cflUiEventArg'],
    [0x2a8b90, 0x13c, '_ZN15cGameInGameMenu23_pnlSaveBut__OnKeypressEP13cflUiEventArg'],
    [0x2a8b90, 0x14c, '_ZN15cGameInGameMenu22_customProc__OnProcessEP13cflUiEventArg'],
    [0x2a6cc0, 0x154, '_ZN16cGameCommonPopup26_pnlLeftButton__OnKeypressEP13cflUiEventArg'],
    [0x2a6cc0, 0x128, '_ZN16cGameCommonPopup18_cusUIDraw__OnDrawEP13cflUiEventArg'],
  ];
  for (const [vt, slot, sym] of pins) {
    const want = byName.get(sym);
    assert.ok(want, `${sym} in dynsym`);
    assert.equal(u32at(vt + 8 + slot), want.val, `${sym} @vt+${slot.toString(16)}`);
  }
  // Dead bases: every LoadMenu/UserSave handler slot is pure-virtual.
  const pure = byName.get('__cxa_pure_virtual');
  assert.ok(pure, '__cxa_pure_virtual in dynsym');
  for (let k = 0; k < 11; k += 1) {
    assert.equal(u32at(0x2a0940 + 8 + 0x128 + 4 * k), pure.val, `LoadMenu slot ${k} pure`);
  }
  for (let k = 0; k < 8; k += 1) {
    assert.equal(u32at(0x2a0138 + 8 + 0x128 + 4 * k), pure.val, `UserSave slot ${k} pure`);
  }
});

// --- screens: SUBCHAPTER rows vs the decoded sheets ------------------------

function loadTables() {
  return parseRoP5Tables(readStored(PACK, 'xlsx.png'));
}

test('screens: SUBCHAPTER census from shipped bytes', () => {
  const t = loadTables();
  const s32 = t.sheets.SET_32;
  assert.equal(s32.count, CENSUS.subchapter.count);
  assert.equal(s32.stride, CENSUS.subchapter.stride);
  assert.equal(s32.fileOffset, CENSUS.subchapter.fileOffset);
  const sha = crypto.createHash('sha256').update(s32.rows).digest('hex').slice(0, 16);
  assert.equal(sha, CENSUS.subchapter.sha16);
  const v = new DataView(s32.rows.buffer, s32.rows.byteOffset, s32.rows.byteLength);
  const kinds = [];
  for (let r = 0; r < s32.count; r += 1) kinds.push(v.getInt16(r * 48 + 2, true));
  assert.deepEqual(kinds, CENSUS.subchapter.kinds);
  assert.equal(SUBCHAPTER_KIND_MAIN, 1);
  assert.equal(SUBCHAPTER_KIND_SUB, 2);
  // Sub-chapter parents (s16 row+4) and gates (u16 row+0x24 pair).
  for (const [row, parent] of Object.entries(CENSUS.subchapter.parents)) {
    assert.equal(v.getInt16(Number(row) * 48 + 4, true), parent, `row ${row} parent`);
  }
  for (const [row, oc] of Object.entries(CENSUS.subchapter.openCheck)) {
    assert.equal(v.getUint16(Number(row) * 48 + 0x24, true), oc[0], `row ${row} oc0`);
    assert.equal(v.getUint16(Number(row) * 48 + 0x26, true), oc[1], `row ${row} oc1`);
  }
  // Main rows carry no gate (0xFFFF).
  for (const r of [1, 6, 11, 16]) {
    assert.equal(v.getUint16(r * 48 + 0x24, true), 0xffff, `row ${r} oc0 empty`);
  }
});

test('screens: chapter strings are real Korean, structurally (never viewed)', () => {
  const t = loadTables();
  const s32 = t.sheets.SET_32;
  const v = new DataView(s32.rows.buffer, s32.rows.byteOffset, s32.rows.byteLength);
  const at = (row, off) => getRoP5Text(t, 'pool', v.getUint32(row * 48 + off, true));
  // Summaries (s5 @+0x14: the briefing text `__DrawSummaryText` reads).
  for (const [row, len] of Object.entries(CENSUS.subchapter.s5len)) {
    const s = at(Number(row), 0x14);
    assert.equal(s.length, len, `row ${row} s5 length`);
    assert.ok(classesOf(s).hangul > 0, `row ${row} s5 has Hangul`);
    assert.equal(Buffer.from(s, 'utf8').toString('utf8'), s, `row ${row} s5 round-trips`);
  }
  // Numerals (s7 @+0x1c) carry a digit; titles (s8 @+0x20) are Hangul.
  for (const r of [1, 2, 3, 4]) {
    const num = at(r, 0x1c);
    const title = at(r, 0x20);
    assert.equal(classesOf(num).digit, 1, `row ${r} numeral has one digit`);
    assert.ok(classesOf(title).hangul >= 3, `row ${r} title is Hangul`);
    assert.equal(Buffer.from(title, 'utf8').toString('utf8'), title, `row ${r} title round-trips`);
  }
  // Every other main row: numeral is len 5 with 2 Hangul (census).
  for (const r of [6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19]) {
    const num = at(r, 0x1c);
    assert.equal(num.length, 5, `row ${r} numeral length`);
    assert.equal(classesOf(num).hangul, 2, `row ${r} numeral Hangul`);
  }
});

test('screens: SUBS quiz corners belong to the Subs event (handoff pins)', () => {
  const t = loadTables();
  assert.equal(t.sheets.SET_24.count, CENSUS.subs.set24.count);
  assert.equal(t.sheets.SET_24.stride, CENSUS.subs.set24.stride);
  assert.equal(t.sheets.SET_25.count, CENSUS.subs.set25.count);
  assert.equal(t.sheets.SET_25.stride, CENSUS.subs.set25.stride);
  assert.equal(getRoP5SubsClue(t, 0, 0).length, CENSUS.subs.clue00len);
  assert.equal(getRoP5SubsAns(t, 0, 0), CENSUS.subs.ans00);
  assert.equal(getRoP5SubsPointX(t, 0, 0), CENSUS.subs.px00);
  assert.equal(getRoP5SubsPointY(t, 0, 0), CENSUS.subs.py00);
  assert.equal(getRoP5SubsClue(t, 5, 4).length, CENSUS.subs.clue54len);
  assert.equal(getRoP5SubsAns(t, 5, 4), CENSUS.subs.ans54);
});

// --- screens: route nodes, locks, selection -------------------------------

function zeroCompletion() {
  // Caller-supplied zeros for every row index incl. the -1 spacers
  // (native keys completion by s16 row+0 @0x15dc56).
  const c = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) c[i] = 0;
  return c;
}

test('screens: node gate and sub gate mirror the predicates', () => {
  assert.equal(ROP5_NODE_STATE.CURRENT, 0);
  assert.equal(ROP5_NODE_STATE.LOCKED, 1);
  assert.equal(ROP5_NODE_STATE.NEWOPEN, 2);
  assert.equal(ROP5_NODE_STATE.CLEARED, 3);
  // `__IsPlayableNode` @0x15bc34.
  assert.equal(isNodePlayable(1, 0), true);
  assert.equal(isNodePlayable(1, 1), false);
  assert.equal(isNodePlayable(1, 2), true);
  assert.equal(isNodePlayable(1, 3), true);
  assert.equal(isNodePlayable(3, 1), false);
  assert.equal(isNodePlayable(2, 0), true);
  assert.equal(isNodePlayable(2, 1), true);
  assert.equal(isNodePlayable(0, 0), false);
  assert.equal(isNodePlayable(4, 0), false);
  assert.throws(() => isNodePlayable('1', 0), (e) => e instanceof PackError && e.pack === 'rop5' && e.kind === 'screens' && e.code === 'node-shape');
  // `__IsCanActivateSubChapter` @0x15bc5a.
  const full = { 0: 100, 1: 100, 2: 100, 3: 100 };
  assert.equal(canActivateSubChapter([0, 3], full), true);
  assert.equal(canActivateSubChapter([0, 3], { ...full, 2: 99 }), false);
  const capped = {};
  for (let i = 0; i <= 16; i += 1) capped[i] = 100;
  assert.equal(canActivateSubChapter([0, 99], capped), true); // capped at 16
  assert.throws(() => canActivateSubChapter([0, 3], { 0: 100 }), (e) => e.code === 'missing-completion');
  assert.throws(() => canActivateSubChapter([0], full), (e) => e.code === 'open-check-shape');
});

test('screens: fresh-offline route is all-open mains, locked subs', () => {
  const t = loadTables();
  const progress = offlineFreshProgress({ curChapter: 0, completion: zeroCompletion() });
  assert.deepEqual(progress.clear, []);
  assert.equal(progress.open.length, 25);
  const route = buildRouteNodes(t, progress);
  // 26 main-loop nodes (30 rows minus 4 kind-2); no sub nodes (locked).
  assert.equal(route.nodes.length, 26);
  assert.equal(route.newOpen.length, 0);
  const mains = route.nodes.filter((n) => n.kind === 1);
  assert.equal(mains.length, 16);
  assert.ok(mains.every((n) => n.state === ROP5_NODE_STATE.CURRENT), 'fresh mains are current/open by policy');
  assert.ok(mains.every((n) => n.playable), 'fresh mains are playable');
  // Locked subs re-insert their parents at 16..19 (@0x15ddca quirk).
  assert.equal(route.vector.length, 25);
  const v16 = route.vector[16];
  assert.equal(v16.kind, 1);
  assert.equal(v16.chapter, 3); // parent of sub row 20 (chain pos 4)
  assert.equal(v16.vectorIndex, 3); // first occurrence wins
  assert.equal(route.vector[3], route.nodes.find((n) => n.index === 3 && n.kind === 1));
  // Chain parents: sub-gate rows point at chain positions 4/9/14/19.
  assert.equal(route.nodes[4].chapter, 3);
  assert.equal(route.nodes[9].chapter, 7);
  assert.equal(route.nodes[14].chapter, 11);
  assert.equal(route.nodes[19].chapter, 15);
  // Layout chain advances from x=0 (@0x15dd4c).
  assert.equal(route.nodes[0].layout.x, 0);
  assert.ok(route.nodes[1].layout.x > 0, 'x advances');
});

test('screens: cleared group activates its sub chapter', () => {
  const t = loadTables();
  const completion = zeroCompletion();
  for (let i = 0; i <= 3; i += 1) completion[i] = 100;
  const progress = offlineFreshProgress({ curChapter: 4, completion });
  progress.clear.push(0, 1, 2, 3);
  const route = buildRouteNodes(t, progress);
  const sub = route.nodes.find((n) => n.kind === 2 && n.index === 16);
  assert.ok(sub, 'sub 16 created');
  assert.equal(sub.chapter, 3);
  assert.equal(sub.parent, 4);
  assert.deepEqual([...sub.openCheck], [0, 3]);
  assert.equal(sub.playable, true);
  assert.equal(sub.layout.x, route.nodes[4].layout.x);
  assert.equal(sub.layout.y, (route.nodes[4].layout.y + 0x92) & 0xffff);
  assert.equal(route.vector[16], sub);
  // Other subs stay locked (parents duplicated instead).
  assert.equal(route.vector[17].kind, 1);
  assert.equal(route.vector[17].chapter, 7);
  // Cleared mains carry state 3 (@0x15dc86).
  for (const i of [0, 1, 2, 3]) {
    assert.equal(route.nodes.find((n) => n.index === i && n.kind === 1).state, 3);
  }
});

test('screens: new-open state queues ChapterOpen acks', () => {
  const t = loadTables();
  // Server-closed chapter past a cleared chain -> state 2 + map insert.
  const progress = {
    curChapter: 0,
    clear: [0],
    open: [],
    completion: zeroCompletion(),
  };
  const route = buildRouteNodes(t, progress);
  const ch1 = route.nodes.find((n) => n.index === 1 && n.kind === 1);
  assert.equal(ch1.state, ROP5_NODE_STATE.NEWOPEN);
  assert.deepEqual([...route.newOpen], [1]);
  // Server-open instead -> state 0, no queue.
  const route2 = buildRouteNodes(t, { ...progress, open: [1] });
  assert.equal(route2.nodes.find((n) => n.index === 1 && n.kind === 1).state, 0);
  assert.deepEqual([...route2.newOpen], []);
});

test('screens: selection reducer (tap latch, voice gate, continue)', () => {
  const t = loadTables();
  const route = buildRouteNodes(t, offlineFreshProgress({ curChapter: 0, completion: zeroCompletion() }));
  // Playable tap, voice fine -> ChapterContinue req 0x44.
  const go = selectRouteNode(route, 0, { tapped: true, voiceBought: false, voiceFileExists: false });
  assert.deepEqual(go.fx, [{ type: 'net', req: 0x44, name: 'cGameMainMenuRouteMap::NetCB_ChapterContinue' }]);
  // Bought-but-missing voice -> OnlyText popup (@0x15bffa).
  const pop = selectRouteNode(route, 0, { tapped: true, voiceBought: true, voiceFileExists: false });
  assert.deepEqual(pop.fx, [{ type: 'popup', kind: 'only-text', at: '0x15bffa' }]);
  // Bought-and-present -> network as well.
  const go2 = selectRouteNode(route, 0, { tapped: true, voiceBought: true, voiceFileExists: true });
  assert.equal(go2.fx[0].req, 0x44);
  // Latch==0 defensive branch -> close(0), marked untraced.
  const shut = selectRouteNode(route, 0, { tapped: false, voiceBought: false, voiceFileExists: false });
  assert.deepEqual(shut.fx, [{ type: 'close', selector: 0, traced: false }]);
  // Locked node: all server-closed, nothing cleared -> ch1+ lock (@0x15dcee).
  const locked = buildRouteNodes(t, { curChapter: 0, clear: [], open: [], completion: zeroCompletion() });
  assert.equal(locked.vector[1].state, ROP5_NODE_STATE.LOCKED);
  assert.throws(
    () => selectRouteNode(locked, 1, { tapped: true, voiceBought: false, voiceFileExists: false }),
    (e) => e instanceof PackError && e.pack === 'rop5' && e.kind === 'screens' && e.code === 'unplayable-node',
  );
  assert.throws(() => selectRouteNode(route, 999, { tapped: true, voiceBought: false, voiceFileExists: false }), (e) => e.code === 'no-node');
  assert.throws(() => selectRouteNode(route, 0, null), (e) => e.code === 'select-input');
});

test('screens: route node tiles (p5-GC world-map crossing by tap)', () => {
  const t = loadTables();
  const route = buildRouteNodes(t, offlineFreshProgress({ curChapter: 0, completion: zeroCompletion() }));
  const tiles = routeNodeRows(route, 960, 640);
  // All 26 native SET_32 main-loop nodes tile the map: the 21 playable chapter
  // nodes (16 kind-1 mains, index == op83 clear node 0..15, plus 5 kind-3 rows
  // indices 20..24 incl. node 22; all-open policy: state != 1, playable;
  // locked-sub re-inserted parents are deduped by index) plus the 5 kind-0
  // (`1부`/`2부`/`3부`/`4부` …) part divider medallions, which are inert.
  assert.equal(tiles.length, 26, '21 playable chapter nodes plus 5 kind-0 part dividers tile the map');
  const playableTiles = tiles.filter((r) => r.nodeKind !== 0);
  const partTiles = tiles.filter((r) => r.nodeKind === 0);
  assert.equal(playableTiles.length, 21, 'exactly 21 playable chapter tiles');
  assert.equal(partTiles.length, 5, 'exactly 5 inert kind-0 part divider tiles');
  assert.ok(playableTiles.every((r) => r.clickable === true && r.playable === true),
    'every chapter tile is clickable/playable');
  assert.ok(partTiles.every((r) => r.clickable === false && r.playable === false),
    'every kind-0 part divider is inert (not clickable, not playable)');
  assert.ok(partTiles.every((r) => r.panel.startsWith('RoutePart#')), 'part dividers carry RoutePart panels');
  assert.deepEqual(partTiles.map((r) => r.partIdx), [0, 1, 2, 3, -1],
    'part dividers carry the shipped s16@+8 part indices (epilogue divider is -1)');
  assert.equal(new Set(partTiles.map((r) => r.partIdx)).size, 5, 'the 5 part dividers are distinct parts');
  assert.deepEqual(playableTiles.map((r) => r.nodeIndex), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24],
    'the playable tiles carry the SET_32 s16@+0 ids (rop5RouteNodes mains.index)');
  const partNodes = route.nodes.filter((n) => n.kind === 0);
  assert.equal(partNodes.length, 5, 'the model holds exactly 5 kind-0 part divider nodes');
  assert.ok(partNodes.every((n) => n.playable === false && n.clickable === false && !isNodePlayable(n.kind, n.state)),
    'kind-0 nodes fail the __IsPlayableNode gate @0x15bc34');
  const tile22 = tiles.find((r) => r.nodeIndex === 22);
  assert.ok(tile22, 'node 22 (kind 3) tiles once open');
  assert.equal(tile22.chapter, 22);
  assert.notEqual(tile22.state, 1);
  assert.equal(route.vector[tile22.vectorIndex].index, 22);
  const go22 = selectRouteNode(route, tile22.vectorIndex, { tapped: true, voiceBought: false, voiceFileExists: false });
  assert.equal(go22.fx[0].req, 0x44, 'node 22 selects into ChapterContinue -> __CloseForm(2)');
  // Locked (nothing open/cleared): node 22 is state 1 and tiles nothing, but
  // the 5 inert part dividers still mount (they are medallions, not chapters).
  const locked = buildRouteNodes(t, { curChapter: 0, clear: [], open: [], completion: zeroCompletion() });
  assert.equal(locked.nodes.find((n) => n.index === 22).state, 1);
  const lockedTiles = routeNodeRows(locked, 960, 640);
  assert.ok(!lockedTiles.some((r) => r.nodeIndex === 22), 'locked node 22 has no tile');
  assert.equal(lockedTiles.length, 6, 'locked route mounts node 0 plus the 5 part dividers');
  assert.deepEqual(lockedTiles.filter((r) => r.nodeKind !== 0).map((r) => r.nodeIndex), [0],
    'only the current node 0 is playable on a locked route');
  assert.ok(lockedTiles.filter((r) => r.nodeKind === 0)
    .every((r) => r.clickable === false && r.playable === false),
    'the locked-route dividers are all inert');
  assert.ok(playableTiles.every((r) => r.kind === 'route-node' && r.panel === `RouteNode#${r.nodeIndex}`),
    'each playable tile is a route-node row keyed by its node id');
  assert.ok(tiles.every((r) => r.rect.x >= 0 && r.rect.y >= 0
    && r.rect.x + r.rect.w <= 960 && r.rect.y + r.rect.h <= 640), 'every tile rests inside the surface');
  assert.ok(playableTiles.every((r) => Number.isInteger(r.vectorIndex) && r.vectorIndex >= 0),
    'each playable tile carries its vector index (selectRouteNode input)');
  assert.ok(partTiles.every((r) => r.vectorIndex === -1),
    'part dividers are not in the selectable vector');
  // The tile is the input to the crossing reducer: vector index -> that node.
  const five = tiles.find((r) => r.nodeIndex === 5);
  assert.equal(route.vector[five.vectorIndex].index, 5, 'the tile points back at node 5 in the vector');
  // Port placement is named (the native rest layout is sprite + scroll — refused).
  assert.match(tiles[0].placement, /rop5-route-node-layout-port-placed/);
  // A malformed model fails closed by name (never a crash in the touch path).
  assert.throws(() => routeNodeRows(null, 960, 640), (e) => e.code === 'route-model');
  assert.throws(() => routeNodeRows({ nodes: [] }, 960, 640), (e) => e.code === 'route-model');
});

test('[p5-S12 mfix A-06] route tile geometry: 26 tiles fully on screen on desktop and phone profiles', () => {
  const t = loadTables();
  const route = buildRouteNodes(t, offlineFreshProgress({ curChapter: 0, completion: zeroCompletion() }));
  for (const [surfW, surfH] of [[960, 640], [390, 844], [358, 239]]) {
    const tiles = routeNodeRows(route, surfW, surfH);
    assert.equal(tiles.length, 26, `${surfW}x${surfH}: 26 tiles (21 playable + 5 part dividers)`);
    const playableTiles = tiles.filter((r) => r.nodeKind !== 0);
    const partTiles = tiles.filter((r) => r.nodeKind === 0);
    assert.equal(playableTiles.length, 21, `${surfW}x${surfH}: 21 playable tiles`);
    assert.equal(partTiles.length, 5, `${surfW}x${surfH}: 5 part divider tiles`);
    assert.ok(playableTiles.every((r) => r.clickable === true && r.playable === true),
      `${surfW}x${surfH}: playable tiles are clickable`);
    assert.ok(partTiles.every((r) => r.clickable === false && r.playable === false),
      `${surfW}x${surfH}: part dividers are inert`);
    // Wave 2 native timeline: one scrollable row. The HIT rect clips to the
    // viewport (zero-width off-screen); the paintRect keeps the full card.
    // Every tile (playable or divider) rests cleanly inside the surface;
    // tappable-size/centre checks apply to the playable tiles a finger taps.
    for (const r of tiles) {
      assert.ok(r.rect.x >= 0 && r.rect.y >= 0 && r.rect.x + r.rect.w <= surfW && r.rect.y + r.rect.h <= surfH,
        `${surfW}x${surfH}: node ${r.nodeIndex} hit rect inside (${JSON.stringify(r.rect)})`);
      assert.ok(r.paintRect.x >= 0 && r.paintRect.y >= 0, `${surfW}x${surfH}: node ${r.nodeIndex} paint box anchored`);
      assert.ok(r.paintRect.w >= 20 && r.paintRect.h >= 20, `${surfW}x${surfH}: node ${r.nodeIndex} full card size`);
      if (r.nodeKind !== 0 && r.rect.w > 0) {
        assert.ok(r.rect.w >= 20 && r.rect.h >= 20, `${surfW}x${surfH}: node ${r.nodeIndex} tappable size`);
        const cx = r.rect.x + r.rect.w / 2;
        const cy = r.rect.y + r.rect.h / 2;
        assert.ok(cx > 0 && cx < surfW && cy > 0 && cy < surfH, `${surfW}x${surfH}: node ${r.nodeIndex} centre on screen`);
      }
    }
    // Hit-rect disjointness is a playable-tile contract: inert dividers share
    // the native spine x of their neighbouring chapter and are skipped by the
    // router hit test, so they never steal a tap.
    for (let i = 0; i < playableTiles.length; i += 1) {
      for (let j = i + 1; j < playableTiles.length; j += 1) {
        const a = playableTiles[i].rect; const b = playableTiles[j].rect;
        if (a.w <= 0 || b.w <= 0 || a.h <= 0 || b.h <= 0) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        assert.ok(!overlap, `${surfW}x${surfH}: nodes ${playableTiles[i].nodeIndex}/${playableTiles[j].nodeIndex} do not overlap`);
      }
    }
    // Single-row timeline: later nodes paint further right on the same spine.
    const n0 = tiles.find((r) => r.nodeIndex === 0);
    const n5 = tiles.find((r) => r.nodeIndex === 5);
    const n4 = tiles.find((r) => r.nodeIndex === 4);
    assert.ok(n5.paintRect.x > n0.paintRect.x, `${surfW}x${surfH}: node 5 paints right of node 0`);
    assert.equal(n5.paintRect.y, n4.paintRect.y, `${surfW}x${surfH}: node 5 shares node 4's spine row`);
    assert.ok(tiles.some((r) => r.nodeIndex === 22), `${surfW}x${surfH}: node 22 tiles`);
  }
});

test('screens: ChapterContinue 0x44 resolves offline -> __CloseForm(2) (p5-GC)', () => {
  const land = routeChapterContinueLands();
  assert.equal(land.lands, true, 'the gt0 gate @0x15b9ca is satisfied by the offline net answer');
  assert.equal(land.selector, 2, '__CloseForm selector 2 = game (movs r1,#2 @0x15b9ce)');
  assert.equal(land.req, 0x44);
  assert.ok(Number.isInteger(land.result) && land.result > 0, `result > 0 (got ${land.result})`);
  assert.match(land.cite, /@0x15b9c4/, 'the CB head is cited');
  assert.match(land.cite, /__CloseForm/, 'the cite names the crossing');
});

test('screens: close router cases 0..8 and button dests', () => {
  assert.equal(ROUTE_CLOSE_DESTINATIONS.length, 9); // tbh @0x15ff74
  assert.deepEqual(routeCloseDestination(0), { selector: 0, screen: 'intro', formId: 44, via: 'Intro::CreateForm @0x160082' });
  assert.equal(routeCloseDestination(1).formId, 14);
  assert.equal(routeCloseDestination(2).screen, 'game');
  assert.equal(routeCloseDestination(3).formId, 48);
  assert.throws(() => routeCloseDestination(9), (e) => e.code === 'router-range');
  assert.throws(() => routeCloseDestination(-1), (e) => e.code === 'router-range');
  const opt = routeButtonPress('OptionBtn');
  assert.equal(opt.reg, 107);
  assert.deepEqual(opt.fx, [
    { type: 'close', selector: 1, screen: 'options', formId: 14, origin: 'route', fromMainMenu: true },
    { type: 'sound', id: 98 },
  ]);
  assert.deepEqual(routeButtonPress('CollectionBtn').fx[0], { type: 'close', selector: 8, screen: 'collection', formId: null });
  assert.deepEqual(routeButtonPress('ExtraBtn').fx[0], { type: 'close', selector: 3, screen: 'extra', formId: 48 });
  // 117 buttons run PlayUISoundFx(117) before __CloseForm (ARM32 order).
  assert.deepEqual(routeButtonPress('ShopBtn').fx[0], { type: 'sound', id: 117 });
  assert.deepEqual(routeButtonPress('ShopBtn').fx[1], { type: 'close', selector: 4, screen: 'shop', formId: 62 });
  assert.deepEqual(routeButtonPress('InvitationBtn').fx[0], { type: 'sound', id: 117 });
  assert.deepEqual(routeButtonPress('InvitationBtn').fx[1], { type: 'close', selector: 5, screen: 'invitation', formId: 63 });
  assert.deepEqual(routeButtonPress('FriendBtn').fx[0], { type: 'sound', id: 117 });
  assert.deepEqual(routeButtonPress('FriendBtn').fx[1], { type: 'close', selector: 6, screen: 'friend', formId: 64 });
  assert.deepEqual(routeButtonPress('GiftBoxBtn').fx[1], { type: 'overlay', screen: 'postbox' });
  assert.deepEqual(routeButtonPress('FilmBuyBtn').fx[1], { type: 'overlay', screen: 'pointshop' });
  assert.deepEqual(routeButtonPress('CPI_Icon').fx[1], { type: 'overlay', screen: 'cpipop' });
  assert.deepEqual(routeButtonPress('ReflashBtn').fx[1], { type: 'refresh' });
  assert.throws(() => routeButtonPress('NopeBtn'), (e) => e.code === 'unknown-button');
  // Tutorial gates: drawable swallows every button (@0x15f73e shape).
  for (const w of ROUTE_WIRING) {
    if (w.event !== 1 || w.panel === 'ShopBtn') continue;
    assert.deepEqual(routeButtonPress(w.panel, { tutorialDrawable: true }).fx, [
      { type: 'swallowed', by: 'tutorial' },
    ]);
  }
  // ShopBtn: active menu-tutorial proceeds + hides it; neither-active
  // falls back to the drawable gate (@0x15f8e4).
  const shopT = routeButtonPress('ShopBtn', { shopMenuTutorial: 0x7f, tutorialDrawable: true });
  assert.deepEqual(shopT.fx[2], { type: 'tutorial-hide', id: 0x7f });
  assert.deepEqual(routeButtonPress('ShopBtn', { tutorialDrawable: true }).fx, [
    { type: 'swallowed', by: 'tutorial' },
  ]);
  // CPI_Icon needs the input flag too (@0x15edd0).
  assert.deepEqual(routeButtonPress('CPI_Icon', { cpiInput: false }).fx, [
    { type: 'swallowed', by: 'input-disabled' },
  ]);
  assert.throws(() => routeButtonPress('ShopBtn', { shopMenuTutorial: 9 }), (e) => e.code === 'button-input');
});

// --- screens: option rows, labels, reducer ---------------------------------

test('screens: option labels from set-39 rows (never viewed)', () => {
  const t = loadTables();
  const labels = optionLabels(t);
  const rows = CENSUS.set39.rows;
  const check = (s, want) => {
    assert.equal(s.length, want.len);
    assert.deepEqual(classesOf(s), want.classes);
    assert.equal(Buffer.from(s, 'utf8').toString('utf8'), s);
  };
  check(labels.gameplay[0].title, rows[102]);
  check(labels.gameplay[0].on, rows[105]);
  check(labels.gameplay[0].off, rows[106]);
  check(labels.gameplay[1].title, rows[107]);
  check(labels.gameplay[1].on, rows[103]);
  check(labels.gameplay[1].off, rows[104]);
  check(labels.sound[0].title, rows[99]);
  check(labels.sound[1].title, rows[100]);
  check(labels.sound[2].title, rows[101]);
  check(labels.sound[0].mute, rows[104]);
  check(labels.version, rows[108]);
  assert.equal(t.sheets.SET_39.count, CENSUS.set39.count);
});

test('screens: option state fresh levels (4/6/10)', () => {
  assert.equal(ROP5_OPTION_LEVEL_MIN, 0);
  assert.equal(ROP5_OPTION_LEVEL_MAX, 10);
  assert.equal(ROP5_OPTION_VOL_STEP, 10);
  assert.equal(ROP5_OPTION_MODE_INITIAL, 0xff);
  assert.equal(OPTION_ROWS.length, 5);
  const s = createOptionState({ push: 0 });
  assert.deepEqual({ ...s.vol }, { bg: 40, eff: 60, voice: 100 }); // InitOptionData
  assert.deepEqual({ ...s.level }, { bg: 4, eff: 6, voice: 10 }); // trunc(vol/10)
  assert.equal(s.vib, 1);
  assert.equal(s.mode, 0xff);
  assert.equal(createOptionState().push, ROP5_OPTION_PUSH_UNKNOWN);
  assert.throws(() => createOptionState({ vol: { bg: 101 }, push: 0 }), (e) => e.code === 'option-vol');
  assert.throws(() => createOptionState({ vib: 2, push: 0 }), (e) => e.code === 'option-vib');
  assert.throws(() => createOptionState({ push: 7 }), (e) => e.code === 'option-push');
});

test('screens: volume reducer clamps and steps by 10', () => {
  const s = createOptionState({ push: 1 });
  // BG 4 -> R -> 5 (vol 50) with the option-line feedback.
  const r1 = optionPress(s, 'Sound_Line1_RBtn');
  assert.equal(r1.state.level.bg, 5);
  assert.equal(r1.state.vol.bg, 50);
  assert.deepEqual(r1.fx, [
    { type: 'sound-option', line: 0, id: 106 },
    { type: 'volume', bus: 'bg', value: 50 },
  ]);
  // Fresh voice 10 -> R clamps to 10 (min(cur+1, 10) @0x14d280).
  const r2 = optionPress(s, 'Sound_Line3_RBtn');
  assert.equal(r2.state.level.voice, 10);
  assert.equal(r2.state.vol.voice, 100);
  // Eff uses the plain FX feedback (@0x14d1ca).
  const r3 = optionPress(s, 'Sound_Line2_LBtn');
  assert.equal(r3.state.level.eff, 5);
  assert.deepEqual(r3.fx[0], { type: 'sound', id: 106 });
  // Bottom clamp: level 0 stays 0.
  const lo = createOptionState({ vol: { bg: 0, eff: 0, voice: 0 }, push: 0 });
  const r4 = optionPress(lo, 'Sound_Line1_LBtn');
  assert.equal(r4.state.level.bg, 0);
  assert.equal(r4.state.vol.bg, 0);
  // Type 1/2 touches arm visuals only (no state change, no effects).
  const r5 = optionPress(s, 'Sound_Line1_RBtn', 1);
  assert.equal(r5.state, s);
  assert.deepEqual([...r5.fx], []);
});

test('screens: toggles, mode, default, close, refusals', () => {
  const s = createOptionState({ push: 1 });
  // Vibration toggles + mirrors (@0x14d5de); L and R both toggle.
  const v1 = optionPress(s, 'GamePlay_Line1_RBtn');
  assert.equal(v1.state.vib, 0);
  assert.deepEqual(v1.fx, [{ type: 'sound', id: 106 }, { type: 'vib', value: 0 }]);
  assert.equal(optionPress(v1.state, 'GamePlay_Line1_LBtn').state.vib, 1);
  // Push toggles locally; close syncs when live != snapshot (@0x14e0b0).
  const p1 = optionPress(s, 'GamePlay_Line2_RBtn');
  assert.equal(p1.state.push, 0);
  assert.equal(p1.state.pushSnapshot, 1);
  assert.deepEqual(optionClose(p1.state).fx, [
    { type: 'close' },
    { type: 'sound', id: 99 },
    { type: 'net', req: 0x66, name: 'cGameInOptionMenu::NetCB_ChangePushOnOff', push: 0 },
    { type: 'save-data', saveType: 1, via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc22' },
  ]);
  assert.deepEqual(optionClose(s).fx, [{ type: 'close' }, { type: 'sound', id: 99 }]);
  assert.deepEqual(optionPress(s, 'CancelBtn').fx, [{ type: 'close' }, { type: 'sound', id: 99 }]);
  // Unknown push refuses loudly.
  assert.throws(() => optionPress(createOptionState(), 'GamePlay_Line2_RBtn'), (e) => e.code === 'unknown-push');
  // Mode switch; BtnB stubs are no-ops.
  assert.equal(optionPress(s, 'SoundBtnA').state.mode, ROP5_OPTION_MODE_SOUND);
  assert.equal(optionPress(s, 'GamePlayBtnA').state.mode, ROP5_OPTION_MODE_GAMEPLAY);
  assert.equal(optionPress(s, 'GamePlayBtnB').state, s);
  assert.equal(optionPress(s, 'SoundBtnB').state, s);
  // Default asks, then reseeds (push untouched).
  const d0 = optionPress(s, 'DefaultBtn');
  assert.deepEqual(d0.fx, [
    { type: 'sound', id: 99 },
    { type: 'popup', kind: 'only-text', callback: 'NoticeDefaultTouched' },
  ]);
  const moved = optionPress(
    optionPress(optionPress(optionOpen(s), 'Sound_Line1_RBtn').state, 'GamePlay_Line1_RBtn').state,
    'GamePlay_Line2_RBtn',
  ).state;
  const d1 = optionDefaultConfirm(moved, true);
  assert.deepEqual({ ...d1.state.vol }, { bg: 40, eff: 60, voice: 100 });
  assert.deepEqual({ ...d1.state.level }, { bg: 4, eff: 6, voice: 10 });
  assert.equal(d1.state.vib, 1);
  assert.equal(d1.state.push, 0); // toggled value kept, not reseeded
  assert.equal(d1.state.entry, moved.entry); // entry snapshot kept across Default
  assert.deepEqual(d1.fx, [
    { type: 'vib', value: 1, via: 'InitOptionData @0x11b2a4' },
    { type: 'volume', bus: 'bg', value: 40, via: 'SetBGSndVol @0x11b2a8' },
    { type: 'volume', bus: 'eff', value: 60, via: 'SetEffSndVol @0x11b2b0' },
    { type: 'volume', bus: 'voice', value: 100, via: 'SetVoiceSndVol @0x11b2bc' },
  ]);
  assert.equal(optionDefaultConfirm(moved, false).state, moved);
  assert.deepEqual(optionDefaultConfirm(moved, false).fx, []);
  // Account rows refuse offline.
  assert.deepEqual(optionPress(s, 'Touch_LogoutBtn').fx[2], { type: 'refusal', reason: 'online-only' });
  assert.deepEqual(optionPress(s, 'Touch_WithdrawalBtn').fx[2], { type: 'refusal', reason: 'online-only' });
  assert.deepEqual(optionPress(s, 'Touch_CustomerCenterBtn').fx[1], { type: 'popup', kind: 'only-text', callback: 'CustomerCenter' }); // [P5-G27] visible notice fx
  assert.deepEqual(optionPress(s, 'Touch_CustomerCenterBtn').fx[2], { type: 'refusal', reason: 'online-only' });
  assert.throws(() => optionPress(s, 'NopeBtn'), (e) => e.code === 'unknown-button');
  assert.throws(() => optionPress(null, 'CancelBtn'), (e) => e.code === 'option-state');
});


// --- screens: save slots, popup, game menu ---------------------------------

test('screens: save slots fresh vs populated (save lanes)', () => {
  const fresh = readRoP5Save(memStorage(), []);
  assert.deepEqual(summarizeSaveSlots(fresh.state), { sfa: {}, b: {}, dg: {}, agree: null });
  assert.equal(continueAvailable(fresh.state, 0), false);
  const storage = memStorage();
  const ed = createRoP5EmptyPayload('ed');
  const state = {
    sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
    b: {},
    dg: { 1: { stamp: new Array(8).fill(0), ed } },
    agree: 2,
  };
  writeRoP5Save(storage, state, 777);
  const back = readRoP5Save(storage, [1]);
  const summary = summarizeSaveSlots(back.state);
  assert.deepEqual(summary.sfa, { 0: true });
  assert.deepEqual(summary.dg, { 1: true });
  assert.equal(summary.agree, 2);
  assert.equal(continueAvailable(back.state, 1), true);
  assert.equal(continueAvailable(back.state, 0), false);
  assert.throws(() => continueAvailable(back.state), (e) => e.code === 'continue-chapter');
  assert.throws(() => summarizeSaveSlots(null), (e) => e.code === 'save-state');
  assert.throws(() => continueAvailable(null, 0), (e) => e.code === 'save-state');
});

test('screens: popup Yes/No labels + reducer', () => {
  const t = loadTables();
  const labels = popupYesNoLabels(t);
  assert.equal(labels.yes.length, CENSUS.set39.rows[44].len);
  assert.deepEqual(classesOf(labels.yes), CENSUS.set39.rows[44].classes);
  assert.equal(labels.no.length, CENSUS.set39.rows[45].len);
  assert.deepEqual(classesOf(labels.no), CENSUS.set39.rows[45].classes);
  assert.equal(POPUP_TYPES.SAVE, 0); // SaveBut @0x14aa2a
  assert.equal(POPUP_TYPES.STORY, 9); // StoryBut @0x14a958
  // [p5-S10] P5-C41: SelectYesNo @0x12e400 has no type-0 arm (type 0 is a save
  // notice whose OnProcess @0x12e2d0 runs SaveDataType(0) at mode 1 and shows
  // only AllTouch).
  assert.deepEqual(popupYesNo(0, true).fx, [{ type: 'sound', id: 1 }, { type: 'close' }]);
  assert.deepEqual(popupYesNo(0, false).fx, [{ type: 'sound', id: 2 }, { type: 'close' }]);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[0], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[1], ['LeftButton', 'RightButton', 'IntuBut']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[2], ['LeftButton', 'RightButton']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[3], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[4], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[5], ['LeftButton', 'RightButton']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[6], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[7], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[8], ['AllTouch']);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[9], ['LeftButton', 'RightButton']);
  assert.deepEqual(ROP5_SAVE_POPUP_TEXT_ROWS, { 1: 42, 2: 43 });
  // Story confirm routes to the installed callback (types 5/9 @0x12e46e).
  assert.deepEqual(popupYesNo(9, true).fx[2], { type: 'callback', yes: true });
  // Type-specific clicks + event targets.
  assert.deepEqual(popupYesNo(1, true).fx[0], { type: 'sound', id: 81 });
  assert.deepEqual(popupYesNo(2, false).fx[0], { type: 'sound', id: 76 });
  assert.deepEqual(popupYesNo(1, true).fx[2], { type: 'event', target: 'subs', yes: true });
  assert.deepEqual(popupYesNo(2, false).fx[2], { type: 'event', target: 'inquiry', yes: false });
  assert.throws(() => popupYesNo(10, true), (e) => e.code === 'popup-type');
  assert.throws(() => popupYesNo(0, 1), (e) => e.code === 'popup-input');
});

test('screens: game menu reducer (save/system hub)', () => {
  assert.equal(ROP5_TOUCH_ACTIVATE, 3);
  const save = gameMenuPress('SaveBut');
  assert.equal(save.reg, 59);
  assert.deepEqual(save.fx, [
    { type: 'sound', id: 19 },
    { type: 'popup', formId: 8, popupType: 0 },
    { type: 'sound', id: 0 },
  ]);
  const story = gameMenuPress('StoryBut');
  assert.equal(story.reg, 60);
  assert.deepEqual(story.fx[1], { type: 'popup', formId: 8, popupType: 9 });
  const sys = gameMenuPress('SystemBut');
  assert.equal(sys.reg, 62);
  assert.deepEqual(sys.fx, [
    { type: 'sound', id: 19 },
    { type: 'dead' },
    { type: 'game-state', state: 8, arg: 1 },
  ]);
  const coll = gameMenuPress('CollBut');
  assert.deepEqual(coll.fx[2], { type: 'game-state', state: 7, arg: 1 });
  const cancel = gameMenuPress('CancelBut');
  assert.deepEqual(cancel.fx, [
    { type: 'sound', id: 18 },
    {
      type: 'menu-close',
      via: 'CancelBut @0x14a538: hide reg 58 @0x14a56e-78, ChangeMotSpr(4,[0x128]) @0x14a582 -> OnSpriteEnd [0x184]=3 @0x14a7a0 -> SetDead @0x14a7e0 + SetGameState @0x14a7fe',
    },
  ]);
  // [0x184] state gate: APPEAR (1) and CLOSING (3) do nothing.
  assert.deepEqual([...gameMenuPress('StoryBut', 3, ROP5_GAMEMENU_STATE.APPEAR).fx], []);
  assert.deepEqual([...gameMenuPress('StoryBut', 3, ROP5_GAMEMENU_STATE.CLOSING).fx], []);
  // Non-activate touches do nothing.
  assert.deepEqual([...gameMenuPress('SaveBut', 1).fx], []);
  assert.throws(() => gameMenuPress('NopeBut'), (e) => e.code === 'unknown-button');
});

// --- screens: hit-test rows over the parsed forms --------------------------

test('screens: wired regs are touchable rects (hittest reuse)', async () => {
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  // Shown-state override (same device as tests/rop5-ui.test.js): CLEAR
  // bit 15 on every control so hit-testing sees the live layout.
  const shown = { idWordOf: (c) => c.idWord & ~0x8000 };
  const forms = { 43: ROUTE_WIRING, 14: OPTION_WIRING, 4: GAMEMENU_WIRING, 8: POPUP_WIRING };
  for (const [id, wiring] of Object.entries(forms)) {
    const f = parsed.forms[Number(id) - 1];
    for (const w of wiring) {
      if (w.event !== 1) continue;
      const c = f.regOrder[w.reg];
      assert.ok(isTouchable(c, shown), `form ${id} reg ${w.reg} touchable when shown`);
      // Interior point hits [X,X+W) x [Y,Y+H); far corner misses.
      const rect = { idWord: (c.idWord & ~0x8000) >>> 0, x: c.x, y: c.y, w: c.w, h: c.h };
      assert.equal(beenHit(rect, c.x, c.y, null, shown), true, `form ${id} reg ${w.reg} top-left hits`);
      assert.equal(beenHit(rect, c.x + c.w - 1, c.y + c.h - 1, null, shown), true, `form ${id} reg ${w.reg} inner corner hits`);
      assert.equal(beenHit(rect, c.x + c.w, c.y + c.h, null, shown), false, `form ${id} reg ${w.reg} outer corner misses`);
    }
  }
});

test('screens: hitRowAt resolves wired buttons under show-all', async () => {
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const shown = { originX: 0, originY: 0, idWordOf: (c) => c.idWord & ~0x8000 };
  // Spot resolutions (grid-probed; reverse-construction z @0x19f45c).
  const spots = [
    [42, 43, 0, 0, 105, 'ShopBtn'],
    [42, 43, 0, 280, 106, 'ReflashBtn'],
    [42, 43, 128, 128, 108, 'CollectionBtn'],
    [13, 14, 0, 0, 144, 'DefaultBtn'],
    [13, 14, 0, 116, 146, 'GamePlayBtnB'],
    [13, 14, 176, 0, 91, 'Sound_Line2_RBtn'],
    [3, 4, 200, 0, 59, 'SaveBut'],
    [3, 4, 0, 176, 62, 'SystemBut'],
    [7, 8, 0, 68, 44, 'LeftButton'],
    [7, 8, 12, 68, 45, 'RightButton'],
  ];
  for (const [idx, id, x, y, reg, panel] of spots) {
    const hit = hitRowAt(parsed.forms[idx], id, x, y, shown);
    assert.ok(hit, `form ${id} @${x},${y} hits`);
    assert.equal(hit.reg, reg, `form ${id} @${x},${y} reg`);
    assert.equal(hit.panel, panel, `form ${id} @${x},${y} panel`);
    assert.equal(hit.event, 1);
  }
  // Reachable keypress sets under show-all (grid step 4 over 960x640).
  // Missing regs are covered by later-z siblings (e.g. 107/108 share
  // one rect so 108 wins; 98 sits fully offscreen) or sit behind bank
  // containers — the engine rule, not wiring errors.
  const reached = async (idx, id) => {
    const found = new Set();
    for (let y = 0; y < 640; y += 4) {
      for (let x = 0; x < 960; x += 4) {
        const hit = hitRowAt(parsed.forms[idx], id, x, y, shown);
        if (hit) found.add(hit.reg);
      }
    }
    return [...found].sort((a, b) => a - b);
  };
  assert.deepEqual(await reached(42, 43), [100, 101, 102, 103, 104, 105, 106, 108, 109]);
  assert.deepEqual(await reached(13, 14), [58, 90, 91, 104, 105, 144, 146, 148]);
  assert.deepEqual(await reached(3, 4), [58, 59, 60, 61, 62]);
  assert.deepEqual(await reached(7, 8), [43, 44, 45]);
  // Process rows never win hits (kind-7 leaves lack bit 14), but the
  // wiring still names them.
  assert.deepEqual(wiredRegsFor(4).filter((r) => r === 63), [63]);
  // Outside the form rect -> null; dead forms + bad shapes throw.
  assert.equal(hitRowAt(parsed.forms[3], 4, 2000, 2000, shown), null);
  assert.throws(() => hitRowAt(parsed.forms[3], 16, 10, 10, shown), (e) => e.code === 'dead-form');
  assert.throws(() => hitRowAt(null, 4, 10, 10, shown), (e) => e.code === 'form-shape');
});

test('screens: dead forms refuse with evidence', () => {
  assert.throws(() => assertLiveForm(16), (e) => e instanceof PackError && e.pack === 'rop5' && e.kind === 'screens' && e.code === 'dead-form');
  assert.throws(() => assertLiveForm(10), (e) => e.code === 'dead-form');
  assert.throws(() => assertLiveForm(44), (e) => e.code === 'unknown-screen');
  assert.throws(() => wiringForScreen(16), (e) => e.code === 'dead-form');
  assert.equal(LOADMENU_WIRING_DEAD.length, 11);
  assert.deepEqual(wiredRegsFor(8).filter((r) => r === 0), [0, 0]); // draw+process
});
// --- P5-P: the in-game menu the player opens during a scene -----------------

test('screens: system menu (form 13) rows from the real OnConstruct', async () => {
  assert.equal(ROP5_FORM_SYSTEMMENU, 13); // cBaseFormSystemMenu::ID @0x2b6100
  assert.equal(ROP5_SYS_TOUCH_ACTIVATE, 3); // handlers act on type 3 (@0x1523c8-ca)
  assert.equal(SYSTEMMENU_WIRING.length, 6); // base OnConstruct CODE @0x102418
  const kp = SYSTEMMENU_WIRING.filter((w) => w.event === 1)
    .map((w) => [w.reg, w.panel, w.code]);
  assert.deepEqual(kp, [
    [52, 'OptionBtn', '0x15244d'], // slot 0x154 -> (0x154-0x84)/4
    [53, 'HelpBtn', '0x151df9'],
    [54, 'MainMenuBtn', '0x151d79'],
    [55, 'CancelBtn', '0x1523bd'],
  ]);
  assert.deepEqual(wiredRegsFor(13), [46, 52, 53, 54, 55, 56]);
  assert.equal(assertLiveForm(13), 13); // live: driver cGameInSystemMenu (_ZTV @0x2a9090)
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const f = parsed.forms[12]; // form id 13 = slots index 12
  assert.equal(f.regOrder.length, CENSUS.forms['13'].regOrder);
  assert.equal(f.children.length, CENSUS.forms['13'].top);
  assert.deepEqual([f.header.w, f.header.h], CENSUS.forms['13'].header);
  // Show-all reachability on the real rects: Option/Help sit behind the
  // later-z MainMenu/Cancel siblings (L convention: covered regs resolve to
  // the covering control's wiring row).
  const shown = { originX: 0, originY: 0, idWordOf: (c) => c.idWord & ~0x8000 };
  const found = new Set();
  for (let y = 0; y < 640; y += 4) {
    for (let x = 0; x < 960; x += 4) {
      const hit = hitRowAt(f, 13, x, y, shown);
      if (hit) found.add(hit.reg);
    }
  }
  assert.deepEqual([...found].sort((a, b) => a - b), CENSUS.systemMenuReached);
});

test('screens: system menu press reducers (exit word @0x168 + sounds)', () => {
  // Non-ACT types are motion-only (@0x1523d1/@0x1523db swap sprites, no fx).
  assert.deepEqual(systemMenuPress('CancelBtn', 1).fx, []);
  assert.deepEqual(systemMenuPress('CancelBtn', 2).fx, []);
  assert.deepEqual(systemMenuPress('OptionBtn', 2).fx, []);
  // Cancel (@0x1523ef/@0x1523f7): exit 0, close, UI sound 18, and reopen GameMenu
  // (__CloseForm @0x152284 -> SetDead + SetGameState(5,1) @0x15229c).
  assert.deepEqual(systemMenuPress('CancelBtn', 3).fx, [
    { type: 'sound', id: 18 },
    { type: 'exit', code: ROP5_SYSMENU_EXIT.RESUME },
    { type: 'close' },
    {
      type: 'screen',
      screen: 'gameMenu',
      via: 'Trans_OutMenu @0x15239e -> CallBackTransMenu stage 6 @0x1522c8 -> __CloseForm @0x152284: SetDead + SetGameState(5,1) @0x15229c',
    },
  ]);
  // Option (@0x152489/@0x152493): exit 2, the option menu opens after the
  // disappear (@0x151ee1 arm: stat counter + option-menu hook + SetDead).
  assert.deepEqual(systemMenuPress('OptionBtn').fx, [
    { type: 'sound', id: 17 },
    { type: 'exit', code: ROP5_SYSMENU_EXIT.OPTIONS },
    { type: 'close' },
    { type: 'screen', screen: 'options', origin: 'menu', fromMainMenu: false },
  ]);
  // MainMenu (@0x151da4): confirm popup first (NOT an immediate
  // exit — the YES callback below writes the persist chain).
  assert.deepEqual(systemMenuPress('MainMenuBtn').fx, [
    { type: 'sound', id: 17 },
    {
      type: 'popup',
      kind: 'only-text',
      callback: 'BackToMainMenu',
      textRow: 279,
      sub: 2,
      via: '_pnlMainMenuBtn__OnKeypress @0x151da4: GetXlsString(SET_39 +0x45c @0x151dca) -> ShowPopup_OnlyText(str,2,0) @0x151dd6 + SetCallBack(PopupCB_BackToMainMenu) @0x151de2',
    },
  ]);
  // Help (@0x151e49): ShowWebView(GameSwitch+0x48 string) — offline the
  // shell answers it; sound NOT proven on this row, so none is emitted.
  assert.deepEqual(systemMenuPress('HelpBtn').fx, [
    { type: 'webview', urlFrom: 'GameSwitch+0x48', via: 'cGameInSystemMenu::_pnlHelpBtn__OnKeypress @0x151e49' },
  ]);
  assert.throws(() => systemMenuPress('QuitBtn'), (e) => e.code === 'unknown-button');
});

const TEXT279 = '게임을 중단하고 나가시겠습니까?\n저장되지 않은 내용은 삭제됩니다.';
const LEAVE_VIA = 'cEnvironmentWorld::Pop(1,-1) @0x151f16 -> cGameInGameState::Finalize @0x150310 (ChStopAll @0x15032a)';

test('screens: back-to-main YES persists the user lane, then CloseUI + leave-game + route', () => {
  // PopupCB_BackToMainMenu @0x15240c (YES): stat counter 5 @0x15241c,
  // SaveDataType(4,0) @0x15242c, exit 4 @0x152434, __DisApprear @0x15243c;
  // exit-4 arm (@0x151efe) runs CloseUI @0x151f0a, Pop(1,-1) @0x151f16, and
  // Push(3,1,0) @0x151f24 -> MainMenuForm::CreateForm(-1) @0x1603c0.
  const yes = systemMenuBackToMain(true);
  assert.deepEqual(yes.fx.map((f) => f.type),
    ['user-stat', 'save-data', 'exit', 'close', 'close-ui', 'leave-game', 'screen']);
  assert.equal(yes.fx[0].counter, 5);
  assert.equal(yes.fx[1].saveType, 4);
  assert.equal(yes.fx[2].code, ROP5_SYSMENU_EXIT.MAIN_MENU);
  assert.deepEqual(yes.fx[6], {
    type: 'screen',
    screen: 'route',
    via: 'cEnvironmentWorld::Push(3,1,0) @0x151f24 -> cGameMainMenuState::Initialize @0x160398 -> MainMenuForm::CreateForm(-1) @0x1603c0',
  });
  assert.ok(!yes.fx.some((f) => f.type === 'net'));
  // NO: nothing persists, nothing closes.
  assert.deepEqual(systemMenuBackToMain(false).fx, []);
  assert.throws(() => systemMenuBackToMain(1), (e) => e.code === 'popup-input');

  assert.deepEqual(ROP5_SMALLPOPUP_CALLBACKS.BackToMainMenu, {
    name: 'cGameInSystemMenu::PopupCB_BackToMainMenu',
    code: 0x15240c,
    owner: 'menu',
    textRow: 279,
  });
  const confirmView = createRoP5ConfirmView({ callback: 'BackToMainMenu', tables: loadTables() });
  assert.equal(confirmView.text, TEXT279);
  assert.deepEqual({ ...confirmView.labels }, { yes: '예', no: '아니오' });
  assert.equal(confirmView.sub, 2);
});

test('screens: game menu save chain opens CommonPopup type 0 save notice (P5-C41)', () => {
  // GameMenu SaveBut (@0x14a9ad) opens CommonPopup type 0 (@0x14aa24-@0x14aa2b)
  // + sound 19; the save itself runs in `_cusUIDraw__OnProcess` @0x12e2d0 (mode 1)
  // and `SetCommonType(0)` @0x12ecc0 shows only `AllTouch` (no YES/NO buttons).
  const press = gameMenuPress('SaveBut');
  assert.deepEqual(press.fx, [
    { type: 'sound', id: 19 },
    { type: 'popup', formId: 8, popupType: 0 },
    { type: 'sound', id: 0 },
  ]);
  assert.deepEqual(ROP5_COMMON_POPUP_ROWS[0], ['AllTouch']);
  assert.deepEqual(ROP5_SAVE_POPUP_TEXT_ROWS, { 1: 42, 2: 43 });
});

// --- screens: collection / gallery (P5-R) ---------------------------------

test('screens: collection form IDs and live status (forms 12, 55..58)', () => {
  assert.equal(ROP5_FORM_COLLECTION_MAIN, 12);
  assert.equal(ROP5_FORM_COLLECTION_INTRO, 55);
  assert.equal(ROP5_FORM_COLLECTION_CHAR, 56);
  assert.equal(ROP5_FORM_COLLECTION_OTHER, 57);
  assert.equal(ROP5_FORM_COLLECTION_COMMON, 58);

  // All 5 forms are live (do not throw dead-form)
  for (const id of [12, 55, 56, 57, 58]) {
    assert.equal(assertLiveForm(id), id);
  }
});

test('screens: collection census and item text resolution across 4 sheets', () => {
  const tables = loadTables();

  // Native counts: SET_06 has 53 raw rows but only 9 playable characters pass
  // __SetCharacterInfo's s16@+0x20 >= 0 gate. The Collection has exactly 4
  // categories (550 items); SET_36's 42 rows are standalone Form 66 profile
  // metadata, never a synthetic 5th Collection category.
  assert.equal(ROP5_COLLECTION_COUNTS.CHARACTER, 9);
  assert.equal(ROP5_COLLECTION_COUNTS.CHARACTER_SHEET_ROWS, 53);
  assert.equal(ROP5_COLLECTION_COUNTS.CASEFILE, 304);
  assert.equal(ROP5_COLLECTION_COUNTS.LOCATION, 76);
  assert.equal(ROP5_COLLECTION_COUNTS.MISCELLANY, 161);
  assert.equal(ROP5_COLLECTION_COUNTS.PROFILE, undefined);
  assert.equal(ROP5_COLLECTION_CATEGORY.PROFILE, undefined);
  assert.equal(ROP5_COLLECTION_COUNTS.TOTAL, 550);
  assert.deepEqual({ ...ROP5_COLLECTION_SHEETS }, {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: 'SET_06',
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: 'SET_16',
    [ROP5_COLLECTION_CATEGORY.LOCATION]: 'SET_19',
    [ROP5_COLLECTION_CATEGORY.MISCELLANY]: 'SET_18',
  });
  assert.equal(ROP5_COLLECTION_SHEETS[4], undefined, 'no 5th Collection sheet');

  // Sheet 0: Character (SET_06, 53 raw rows)
  assert.equal(tables.sheets.SET_06.count, 53);
  const char0 = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.CHARACTER, 0);
  assert.equal(char0.name, '양시백');
  assert.equal(char0.englishName, 'Yang Si-baek');
  assert.equal(char0.gender, '남');
  assert.equal(char0.birthday, '12월 12일');
  assert.equal(char0.bloodType, 'A');
  assert.equal(char0.job, '태권도 사범');
  assert.equal(char0.spriteSet, 33);

  // Sheet 1: CaseFile (SET_16, 304 rows)
  assert.equal(tables.sheets.SET_16.count, 304);
  const case0 = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.CASEFILE, 0);
  assert.equal(case0.tag, '메인스트림');
  assert.equal(case0.title, '억울한 채무');
  assert.ok(case0.desc.includes('양시백은 태권도장 관장인 최재석의 빚을 떠안았다'));

  // Sheet 2: Location (SET_19, 76 rows)
  assert.equal(tables.sheets.SET_19.count, 76);
  const loc0 = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.LOCATION, 0);
  assert.equal(loc0.area, '종로구');
  assert.equal(loc0.title, '양지 태권도');
  assert.ok(loc0.desc.includes('효제동에 위치한 태권도 교습소이다'));

  // Sheet 3: Miscellany (SET_18, 161 rows)
  assert.equal(tables.sheets.SET_18.count, 161);
  const misc0 = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.MISCELLANY, 0);
  assert.equal(misc0.categoryName, '문화');
  assert.equal(misc0.title, '빡빡이');
  assert.ok(misc0.desc.includes('머리숱이 적은 사람을 막되게 부르는 말'));

  // SET_36 still ships 42 raw rows, but it is standalone Form 66 metadata:
  // reading it as a Collection category is refused by name.
  assert.equal(tables.sheets.SET_36.count, 42);

  // Bounds checks
  assert.throws(() => readRoP5CollectionItem(tables, 0, 53), (e) => e.code === 'collection-index');
  assert.throws(() => readRoP5CollectionItem(tables, 3, 161), (e) => e.code === 'collection-index');
  assert.throws(() => readRoP5CollectionItem(tables, 4, 0), (e) => e.code === 'collection-category');
  assert.throws(() => readRoP5CollectionItem(tables, 4, 42), (e) => e.code === 'collection-category');
  assert.throws(() => readRoP5CollectionItem(tables, 5, 0), (e) => e.code === 'collection-category');
});

test('screens: buildRoP5CollectionState models unlocks, tabs, and selection', () => {
  const tables = loadTables();

  // All unlocked by default: 9 playable characters, 304 casefiles, 76
  // locations and 161 miscellany = 550 items across the 4 native categories.
  const allUnlocked = buildRoP5CollectionState(tables);
  assert.equal(allUnlocked.counts.total, 550);
  assert.equal(allUnlocked.counts.unlocked, 550);
  assert.equal(allUnlocked.counts.byCategory[ROP5_COLLECTION_CATEGORY.CHARACTER].total, 9);
  assert.equal(allUnlocked.counts.byCategory[ROP5_COLLECTION_CATEGORY.CHARACTER].unlocked, 9);
  assert.equal(allUnlocked.counts.byCategory[ROP5_COLLECTION_CATEGORY.CASEFILE].total, 304);
  assert.equal(allUnlocked.counts.byCategory[ROP5_COLLECTION_CATEGORY.LOCATION].total, 76);
  assert.equal(allUnlocked.counts.byCategory[ROP5_COLLECTION_CATEGORY.MISCELLANY].total, 161);
  assert.equal(allUnlocked.counts.byCategory[4], undefined, 'no 5th category counts');
  assert.equal(allUnlocked.items[ROP5_COLLECTION_CATEGORY.CHARACTER].length, 9);
  assert.equal(allUnlocked.items[ROP5_COLLECTION_CATEGORY.CASEFILE].length, 304);
  assert.equal(allUnlocked.items[ROP5_COLLECTION_CATEGORY.LOCATION].length, 76);
  assert.equal(allUnlocked.items[ROP5_COLLECTION_CATEGORY.MISCELLANY].length, 161);
  assert.equal(allUnlocked.items[4], undefined, 'no synthetic 5th category items');
  assert.deepEqual(Object.keys(allUnlocked.items), ['0', '1', '2', '3']);
  assert.deepEqual(allUnlocked.items[ROP5_COLLECTION_CATEGORY.CHARACTER].map((item) => item.row),
    [0, 1, 3, 4, 5, 6, 7, 8, 9]); // SET_06 raw row 2 is filtered by the playable gate
  // 4 native tabs: 인물/사건/지역/잡학
  assert.deepEqual([0, 1, 2, 3].map((cat) => allUnlocked.labels[cat]),
    ['인물', '사건', '지역', '잡학']);
  assert.equal(allUnlocked.labels[4], undefined, 'no 5th tab label');

  // Partial unlocks: character rows unlock from SET_17 note indices
  // (GameSwitch::GetSwitchCollData(cat 0, set17 idx)); the Other sheets use
  // item indices.
  const partial = buildRoP5CollectionState(tables, {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: new Set([0, 15]),
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: [0],
  });
  assert.equal(partial.counts.total, 550);
  assert.equal(partial.counts.unlocked, 3); // 2 chars (notes 0/15) + 1 casefile
  assert.equal(partial.counts.byCategory[ROP5_COLLECTION_CATEGORY.CHARACTER].unlocked, 2);
  assert.equal(partial.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0].unlocked, true);
  assert.equal(partial.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0].openNoteCount, 1);
  assert.equal(partial.items[ROP5_COLLECTION_CATEGORY.CHARACTER][1].unlocked, true);
  assert.equal(partial.items[ROP5_COLLECTION_CATEGORY.CHARACTER][1].openNoteCount, 1);
  assert.equal(partial.items[ROP5_COLLECTION_CATEGORY.CHARACTER][2].unlocked, false);

  // Tab switching reducer
  assert.equal(partial.activeCategory, ROP5_COLLECTION_CATEGORY.CHARACTER);
  const switched = selectRoP5CollectionCategory(partial, ROP5_COLLECTION_CATEGORY.LOCATION);
  assert.equal(switched.activeCategory, ROP5_COLLECTION_CATEGORY.LOCATION);
  assert.equal(switched.selectedIndex, 0);
  // Only categories 0..3 exist: the old synthetic 5th category (4) is refused.
  assert.throws(() => selectRoP5CollectionCategory(partial, 4), (e) => e.code === 'collection-category');
  assert.throws(() => selectRoP5CollectionCategory(partial, ROP5_COLLECTION_CATEGORY.PROFILE),
    (e) => e.code === 'collection-category');

  // Item selection reducer
  const selected = selectRoP5CollectionItem(switched, 10);
  assert.equal(selected.selectedIndex, 10);
  assert.throws(() => selectRoP5CollectionItem(switched, 100), (e) => e.code === 'collection-index');
  assert.throws(() => selectRoP5CollectionCategory(partial, 99), (e) => e.code === 'collection-category');
});

// --- P5-X: runtime form router (record .analysis/rop5/audit/X-touch.md) ----

const {
  createRoP5FormRouter,
  roP5ScreenRows,
  roP5FormBlobIndex,
  roP5ClampRow,
  ROP5_ROUTER_SCREENS,
  ROP5_ROUTE_CLOSE_TICKS,
  ROP5_GAMEMENU_CLOSE_TICKS,
  ROP5_COLLECTION_TAB_CLOSE_TICKS,
} = await import("../../../src/packs/rop5/ui/router.js");
const { parseRoP5Script } = await import("../../../src/packs/rop5/core/script.js");

const PHONE = { width: 358, height: 239 }; // smallest proven live surface (S-mobile section 2)

async function routerForms() {
  const { info, blobs } = await loadGameui();
  const byId = {};
  for (const f of parseRoP5Forms(info, blobs).forms) byId[f.formId] = f;
  return byId;
}

function makeRouter(opts = {}) {
  const calls = [];
  const storage = opts.storage ?? null;
  const router = createRoP5FormRouter({
    forms: opts.forms,
    surface: opts.surface ?? PHONE,
    save: opts.save === null ? null : (info) => {
      calls.push(info);
      if (storage) {
        const ed = createRoP5EmptyPayload('ed');
        writeRoP5Save(storage, {
          sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
          dg: { 0: { stamp: new Array(8).fill(0), ed } },
        }, 4242);
      }
      return { saved: true, keys: storage ? ['roomofprey5.dg.0', 'roomofprey5.sfa'] : [] };
    },
  });
  return { router, calls };
}

function tapAt(router, rect) {
  const x = rect.x + 2;
  const y = rect.y + 2;
  const p = router.press(x, y);
  const q = router.release(x, y);
  return p.handled ? p : (q.handled ? q : { handled: false, press: p, release: q });
}

function rowRect(router, screen, panel) {
  const rows = router.rowsOf(screen);
  const row = rows && rows.find((r) => r.panel === panel);
  return row ? row.rect : null;
}

test('router: blob index + rows build for every wired screen and rest inside the phone surface', async () => {
  const forms = await routerForms();
  assert.equal(roP5FormBlobIndex(43), 42); // CreateForm sl=formId-1 @0x15afcc
  assert.equal(roP5FormBlobIndex(14), 13);
  for (const screen of ['route', 'options', 'menu', 'gameMenu', 'popup']) {
    const formId = ROP5_ROUTER_SCREENS[screen].formId;
    const rows = roP5ScreenRows(screen, forms[formId]);
    assert.ok(rows.length > 0, `${screen} has wired rows`);
    for (const row of rows) {
      const rest = roP5ClampRow(row.abs, PHONE.width, PHONE.height);
      assert.ok(rest.x >= 0 && rest.y >= 0, `${screen}/${row.panel} rest in bounds`);
      assert.ok(rest.x + rest.w <= PHONE.width && rest.y + rest.h <= PHONE.height,
        `${screen}/${row.panel} rest fits the surface`);
    }
  }
  // route: the 12 keypress rows of OnConstruct CODE 0x105058 (L-screens 3a)
  assert.equal(roP5ScreenRows('route', forms[43]).length, 12);
  assert.equal(roP5ScreenRows('options', forms[14]).length, 19);
  assert.equal(roP5ScreenRows('menu', forms[13]).length, 4);
  assert.equal(roP5ScreenRows('gameMenu', forms[4]).length, 5);
  assert.equal(roP5ScreenRows('popup', forms[8]).length, 4);
});

test('router: the corpus uses exactly 2- and 3-row choices (124 selects: 76 + 48, 296 answers)', () => {
  const meta = Object.values(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.json'), 'utf8')));
  const sbin = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.bin'));
  const u8 = new Uint8Array(sbin.buffer, sbin.byteOffset, sbin.length);
  let two = 0;
  let three = 0;
  let answers = 0;
  for (const e of meta) {
    if (e.bank === null) continue;
    const { blocks } = parseRoP5Script(u8.subarray(e.streamOff, e.streamOff + e.streamLen), {
      bank: e.bank, count: e.hdrB, chunkIndex: e.i, resolveText: false,
    });
    for (const b of blocks) {
      for (const c of b.commands) {
        if (c.op === 102) {
          const mode = c.args.bytes[2];
          const m = mode >= 0x80 ? mode - 0x100 : mode;
          if (m === 0) two += 1;
          else if (m === 1) three += 1;
          else assert.fail(`op102 mode ${m} at chunk ${e.i} @${c.at}: a row count beyond {2,3} shipped`);
        }
        if (c.op === 104) answers += 1;
      }
    }
  }
  assert.equal(two, 76, 'two-row selects (mode 0)');
  assert.equal(three, 48, 'three-row selects (mode 1)');
  assert.equal(two + three, 124, 'total selects (K-scene section 5 census, re-counted here)');
  assert.equal(answers, two * 2 + three * 3, 'answers = 76*2 + 48*3');
});

test('router: route -> options answers by touch and saves first (router case 1 @0x16009e)', async () => {
  const forms = await routerForms();
  const { router, calls } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  router.showPage('route', ['OptionBtn']);
  assert.equal(router.open('route').opened, true);
  const t = tapAt(router, rowRect(router, 'route', 'OptionBtn'));
  assert.equal(t.handled, true);
  assert.equal(t.panel, 'OptionBtn');
  assert.equal(t.touchType, 3, 'release-inside activation (@0x1a067e)');
  assert.deepEqual(calls, [{ saveType: 4, via: 'router case 1 @0x16009e (SaveDataType(4))' }]);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'save lands at press time while the 8-tick route close runs');
  for (let i = 0; i < ROP5_ROUTE_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'route still closing one tick before the commit');
  router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options'], 'route closed, options open');
  // options opens in mode 0 (gameplay); switch to mode 1 (sound) then raise the BG level once (@0x14d282)
  tapAt(router, rowRect(router, 'options', 'SoundBtnA'));
  const r2 = tapAt(router, rowRect(router, 'options', 'Sound_Line1_RBtn'));
  assert.equal(r2.panel, 'Sound_Line1_RBtn');
  assert.equal(router.optionStateOf().vol.bg, 50);
  // leave: CancelBtn -> optionClose -> back to the route level (S10 U2: MainMenuForm::CreateForm(-1) @0x14dca2)
  const r3 = tapAt(router, rowRect(router, 'options', 'CancelBtn'));
  assert.equal(r3.panel, 'CancelBtn');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'options closed into MainMenuForm::CreateForm(-1) @0x14dca2');
  assert.ok(router.logOf().some((e) => e.fx === 'note' && e.kind === 'option-close-main-menu'));
});

test('router: a release inside a route node tile crosses, carrying the tapped node (p5-GC)', async () => {
  const forms = await routerForms();
  const { router } = makeRouter({ forms });
  const route = buildRouteNodes(loadTables(), offlineFreshProgress({ curChapter: 0, completion: zeroCompletion() }));
  // A modelless route keeps only its native menu rows (the router-touch lane unchanged).
  assert.equal(router.open('route').rows.filter((r) => r.kind === 'route-node').length, 0, 'no model -> no tiles');
  router.close();
  const opened = router.open('route', { route, focusChapter: 3 });
  const tiles = opened.rows.filter((r) => r.kind === 'route-node');
  assert.equal(tiles.length, 26, '21 playable chapter nodes plus 5 kind-0 part dividers mount as tiles');
  const playableTiles = tiles.filter((r) => r.nodeKind !== 0);
  const partTiles = tiles.filter((r) => r.nodeKind === 0);
  assert.equal(playableTiles.length, 21, 'exactly 21 playable tiles mount');
  assert.equal(partTiles.length, 5, 'exactly 5 part divider tiles mount');
  assert.ok(playableTiles.every((r) => r.clickable === true && r.playable === true),
    'playable tiles are clickable');
  assert.ok(partTiles.every((r) => r.clickable === false && r.playable === false),
    'part divider tiles are inert by row flag');
  const pick = tiles.find((r) => r.nodeIndex === 3 && r.nodeKind !== 0);
  const t = tapAt(router, pick.rect);
  assert.equal(t.handled, true, 'release inside the tile activates (type 3 @0x1a067e)');
  assert.equal(t.result.crossed, true, 'the tap crossed (ChapterContinue 0x44 resolves offline -> __CloseForm(2))');
  assert.equal(t.result.node, 3, 'the crossing reports the tapped node');
  const eg = router.takeEnterGame();
  assert.equal(eg.node, 3, 'the enter-game record CARRIES node 3 (SET_32 index), never a guessed block');
  assert.match(eg.via, /__CloseForm\(2\) @0x15b9c4/, 'the record cites the crossing CB');
  assert.deepEqual(router.stackOf(), [], 'the route frame closed by the crossing');
  // Dividers are inert by touch: on the desktop surface a divider tile whose
  // tap point lands on no playable tile and no rail button never crosses —
  // the router hit test skips kind-0 rows, so no enter-game record is made
  // and the route frame stays mounted.
  const { router: desktop } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  desktop.open('route', { route });
  const desktopRows = desktop.rowsOf('route');
  const desktopTiles = desktopRows.filter((r) => r.kind === 'route-node');
  assert.equal(desktopTiles.length, 26, 'desktop route mounts all 26 tiles');
  const inside = (rect, x, y) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
  const divider = desktopTiles.find((r) => r.nodeKind === 0 && r.rect.w > 2 && r.rect.h > 2
    && !desktopRows.some((other) => other !== r && other.kind !== 'route-node'
      && !(other.rect.w >= 960 && other.rect.h >= 640)
      && inside(other.rect, r.rect.x + 2, r.rect.y + 2))
    && !desktopTiles.some((other) => other !== r && other.nodeKind !== 0
      && inside(other.rect, r.rect.x + 2, r.rect.y + 2)));
  assert.ok(divider, 'a visible part divider tile is mounted to tap');
  const dt = tapAt(desktop, divider.rect);
  assert.equal(dt.handled, false, 'tapping a kind-0 part divider is not handled as a crossing');
  assert.equal(desktop.takeEnterGame(), null, 'divider tap produces no enter-game record');
  assert.deepEqual(desktop.stackOf().map((f) => f.screen), ['route'], 'route stays mounted after a divider tap');
});

test('router: touch save — GameMenu SaveBut -> CommonPopup type 0 OnProcess saves at mode 1 and AllTouch dismisses at mode 2 (P5-C41)', async () => {
  const forms = await routerForms();
  const storage = memStorage();
  const { router, calls } = makeRouter({ forms, storage, surface: { width: 960, height: 640 } });
  router.open('gameMenu');
  // 1. SaveBut opens popup type 0 at mode 1 (SetCommonType(0) @0x12ecc0 + appear end @0x12eaee);
  //    only AllTouch is visible, and no save has run yet.
  tapAt(router, rowRect(router, 'gameMenu', 'SaveBut'));
  assert.deepEqual(router.stackOf().map((f) => [f.screen, f.popupType]), [['gameMenu', null], ['popup', 0]],
    'ShowForm(8) + SetCommonType(0) (@0x14aa24)');
  assert.deepEqual(router.rowsOf('popup').map((r) => r.panel), ['AllTouch']);
  assert.deepEqual(calls, []);
  assert.deepEqual(router.popupStateOf(), {
    type: 0, mode: 1, textRow: 42, saveOutcome: null, failed: false,
  });
  // 2. AllTouch is inert while mode === 1 (@0x12e31c-24).
  tapAt(router, rowRect(router, 'popup', 'AllTouch'));
  assert.deepEqual(router.stackOf().map((f) => [f.screen, f.popupType]), [['gameMenu', null], ['popup', 0]]);
  const tailInert = router.logOf().at(-1);
  assert.equal(tailInert.fx, 'note');
  assert.equal(tailInert.kind, 'all-touch-inert');
  assert.equal(tailInert.type, 0);
  // 3. router.tick() runs _cusUIDraw__OnProcess @0x12e2d0: PlusCntValueByGoal(0) @0x12e2e8,
  //    SaveDataType(0,0) @0x12e2f9, mode -> 2 (row 43).
  const ticked = router.tick();
  assert.deepEqual(ticked, [{ screen: 'popup', event: 'save-popup-process' }]);
  assert.deepEqual(calls, [{ saveType: 0, via: 'cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2f9' }]);
  const back = readRoP5Save(storage, [0]);
  assert.deepEqual(Object.keys(back.state.sfa), ['0'], 'the written lane reads back (reload landing)');
  assert.ok(storage.getItem('roomofprey5.sfa'), 'the roomofprey5.* namespace is used');
  assert.ok(storage.getItem('roomofprey5.dg.0'), 'the Dg chapter lane is on disk');
  assert.deepEqual(router.popupStateOf(), {
    type: 0,
    mode: 2,
    textRow: 43,
    saveOutcome: { saved: true, gated: false, failure: null },
    failed: false,
  });
  const log = router.logOf();
  const statIdx = log.findIndex((e) => e.fx === 'user-stat' && e.counter === 0);
  const saveIdx = log.findIndex((e) => e.fx === 'save');
  assert.ok(statIdx >= 0 && saveIdx > statIdx, 'PlusCntValueByGoal(0) @0x12e2e8 precedes SaveDataType(0) @0x12e2f9');
  // 4. A second tick() is a no-op because mode is now 2.
  assert.deepEqual(router.tick(), []);
  assert.equal(calls.length, 1);
  // 5. AllTouch at mode 2 dismisses the save notice (@0x12e31c-24 -> SetDead @0x12e362).
  tapAt(router, rowRect(router, 'popup', 'AllTouch'));
  assert.deepEqual(router.stackOf().map((f) => [f.screen, f.popupType]), [['gameMenu', null]]);
  assert.equal(router.popupStateOf(), null);
});

test('router: SystemMenu acts on release-inside (type 3 @0x1a067e) and back-to-main persists then routes (SM-001)', async () => {
  const forms = await routerForms();
  const { router, calls } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  router.open('menu');
  const cancelRect = rowRect(router, 'menu', 'CancelBtn');
  const cx = cancelRect.x + Math.trunc(cancelRect.w / 2);
  const cy = cancelRect.y + Math.trunc(cancelRect.h / 2);
  // 1. press on CancelBtn -> handled:false, touchType:1
  const p1 = router.press(cx, cy);
  assert.deepEqual({ handled: p1.handled, touchType: p1.touchType }, { handled: false, touchType: 1 });
  // 2. release inside CancelBtn -> handled, panel 'CancelBtn', touchType 3, stack ['gameMenu'], log has game-state 5
  const q1 = router.release(cx, cy);
  assert.equal(q1.handled, true);
  assert.equal(q1.panel, 'CancelBtn');
  assert.equal(q1.touchType, 3);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  assert.ok(router.logOf().some((e) => e.fx === 'game-state' && e.state === 5));
  // 3. open('menu') again; press on CancelBtn, release at (100, 620) (outside every row) -> stack top still menu and log release-outside
  router.close();
  router.open('menu');
  router.press(cx, cy);
  const qOut = router.release(100, 620);
  assert.equal(qOut.handled, false);
  assert.equal(qOut.outcome, 'release-outside');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  assert.equal(router.logOf().at(-1)?.kind, 'release-outside');
  // 4. MainMenuBtn -> form 59 confirm (BackToMainMenu, textRow 279, sub 2); RightBtn/CloseBtn -> NO; LeftBtn -> YES
  const mmRect = rowRect(router, 'menu', 'MainMenuBtn');
  const mx = mmRect.x + Math.trunc(mmRect.w / 2);
  const my = mmRect.y + Math.trunc(mmRect.h / 2);
  const pMm = router.press(mx, my);
  assert.equal(pMm.handled, false);
  const qMm = router.release(mx, my);
  assert.equal(qMm.handled, true);
  assert.equal(qMm.touchType, 3);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu', 'confirm']);
  assert.deepEqual(router.rowsOf('confirm').map((r) => r.panel), ['pnlCard', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn']);
  assert.equal(router.vmViewOf('confirm').callback, 'BackToMainMenu');
  assert.equal(router.vmViewOf('confirm').textRow, 279);
  assert.equal(router.vmViewOf('confirm').sub, 2);

  const callsBefore = calls.length;
  tapAt(router, rowRect(router, 'confirm', 'pnlTouch_RightBtn'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  assert.equal(calls.length, callsBefore);
  assert.ok(router.logOf().some((e) => (
    e.fx === 'popup-callback'
    && e.name === 'cGameInSystemMenu::PopupCB_BackToMainMenu'
    && e.code === 0x15240c
    && e.yes === false
  )));
  assert.equal(router.takeLeaveGame(), null);

  tapAt(router, rowRect(router, 'menu', 'MainMenuBtn'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu', 'confirm']);
  tapAt(router, rowRect(router, 'confirm', 'pnlTouch_CloseBtn'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['menu']);
  assert.equal(calls.length, callsBefore);

  router.takeRouteOpened();
  const logStart = router.logOf().length;
  tapAt(router, rowRect(router, 'menu', 'MainMenuBtn'));
  tapAt(router, rowRect(router, 'confirm', 'pnlTouch_LeftBtn'));
  assert.deepEqual(calls.at(-1), { saveType: 4, via: 'cGameInSystemMenu::PopupCB_BackToMainMenu @0x15242c' });
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route']);
  const yesLog = router.logOf().slice(logStart);
  const idxStat = yesLog.findIndex((e) => e.fx === 'user-stat' && e.counter === 5);
  const idxSave = yesLog.findIndex((e) => e.fx === 'save');
  const idxLeave = yesLog.findIndex((e) => e.fx === 'leave-game');
  const idxOpenRoute = yesLog.findIndex((e) => e.fx === 'open' && e.screen === 'route');
  const idxCb = yesLog.findIndex((e) => e.fx === 'popup-callback' && e.name === 'cGameInSystemMenu::PopupCB_BackToMainMenu' && e.yes === true);
  assert.ok(idxStat >= 0 && idxSave > idxStat && idxLeave > idxSave && idxOpenRoute > idxLeave && idxCb > idxOpenRoute);
  assert.deepEqual(router.takeLeaveGame(), { via: LEAVE_VIA });
  assert.equal(router.takeLeaveGame(), null);
  assert.equal(router.takeRouteOpened(), true);
  assert.equal(router.takeRouteOpened(), false);
  assert.equal(router.answerBackToMain, undefined);
});

test('router: collection is a named park (form 12 has no decoded keypress wiring) and never strands', async () => {
  const forms = await routerForms();
  const { router } = makeRouter({ forms });
  const opened = router.open('collection');
  assert.equal(opened.opened, false);
  assert.match(opened.refusal, /^rop5-router-form-unwired:collection/);
  // route CollectionBtn must NOT close the route when the target cannot mount
  router.showPage('route', ['CollectionBtn']);
  router.open('route');
  tapAt(router, rowRect(router, 'route', 'CollectionBtn'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'close-aborted: the player keeps the route');
  const tail = router.logOf().slice(-1)[0];
  assert.equal(tail.fx, 'note');
  assert.match(tail.reason, /rop5-router-target-unavailable:collection/);
});

test('router: popup dismissal family (op109-113/204 -> SetShowPopup @0x1461dc; poll @0x13fcd6)', async () => {
  const forms = await routerForms();
  const { router, calls } = makeRouter({ forms });
  // save popup ignores an all-touch at mode 1 (first-branch @0x12e31c); type 3 dismisses
  router.showScriptPopup(0);
  const r = tapAt(router, rowRect(router, 'popup', 'AllTouch'));
  assert.equal(r.handled, true);
  assert.deepEqual(router.stackOf().map((f) => f.popupType), [0], 'type 0 stayed open (inert all-touch at mode 1)');
  router.close();
  router.showScriptPopup(3);
  tapAt(router, rowRect(router, 'popup', 'AllTouch'));
  assert.deepEqual(router.stackOf(), [], 'type 3 dismissed by all-touch (@0x12e34a clears the shown flag)');
  // IntuBut (shown on type 1 @0x12ecd4 -> ChangeMotSpr(6)): [P5-G09] offline
  // it surfaces the visible notice popup instead of a dead refusal.
  router.showScriptPopup(1);
  const t = tapAt(router, rowRect(router, 'popup', 'IntuBut'));
  assert.equal(t.handled, true);
  assert.ok(router.logOf().some((e) => e.fx === 'offline-notice' && e.kind === 'intuition'));
  assert.deepEqual(router.stackOf().map((f) => f.popupType), [1, 8], 'the type-8 offline notice stacks over the popup');
  assert.equal(calls.length, 0, 'nothing saved on the dismissal arms');
});

test('router: a press outside every row answers nothing and cannot throw', async () => {
  const forms = await routerForms();
  const { router } = makeRouter({ forms });
  router.showPage('gameMenu', ['SaveBut']);
  router.open('gameMenu');
  const rect = rowRect(router, 'gameMenu', 'SaveBut');
  assert.ok(!(357 >= rect.x && 357 < rect.x + rect.w && 238 >= rect.y && 238 < rect.y + rect.h),
    'the far corner is outside the only rest rect on this page');
  const p = router.press(357, 238);
  assert.equal(p.handled, false);
  const q = router.release(357, 238);
  assert.equal(q.handled, false);
  assert.equal(q.outcome, 'release-outside');
  // empty stack: feed returns a named miss, never a throw
  router.close();
  assert.equal(router.stackOf().length, 0);
  assert.deepEqual(router.press(10, 10), { handled: false, reason: 'no-open-form' });
});

// --- P5-AC: the collection native fill + a finger-pageable screen -----------

test('screens: collection native fill is byte-settled (set 6, unlock bit @0x11a991, locked look @0x12ac62)', () => {
  assert.equal(ROP5_COLLECTION_NATIVE.characterSheet, 6);
  assert.match(ROP5_COLLECTION_NATIVE.characterSheetVia, /__SetCharacterInfo @0x1269ec/);
  assert.equal(ROP5_FORM_COLLECTION_COMMON_DRIVER.formId, 58);
  assert.match(ROP5_FORM_COLLECTION_COMMON_DRIVER.enterSite, /CreateForm_FromMainMenu @0x129fe1/);
  const { unlockBit, categoryGate, lockedLook } = ROP5_COLLECTION_NATIVE;
  assert.equal(unlockBit.base, 0x269bc);
  assert.equal(unlockBit.stride, 0x139c);
  assert.equal(unlockBit.maxIndex, 0x3e8);
  assert.equal(unlockBit.categories, 4);
  assert.equal(categoryGate.byte, 0x25728);
  assert.equal(lockedLook.lockTint, 0xff000000);
  assert.equal(lockedLook.readFlag, 'stFileData+4');

  // A synthetic GameSwitch image large enough to reach the category-3 block.
  const len = unlockBit.base + unlockBit.stride * 4 + 16;
  const gb = new Uint8Array(len);
  // collect cat0 idx3, cat1 idx0, cat3 idx999; leave cat2 with nothing.
  const setBit = (cat, idx) => {
    const byte = unlockBit.base + unlockBit.stride * cat + (idx >> 3);
    gb[byte] |= 1 << (idx & 7);
  };
  setBit(0, 3);
  setBit(1, 0);
  setBit(3, 999);
  const unlocked = roP5CollectionUnlocksFromGameSwitch(gb);
  assert.equal(unlocked(0, 3), true, 'cat0 idx3 collected');
  assert.equal(unlocked(0, 2), false, 'cat0 idx2 not collected');
  assert.equal(unlocked(0, 4), false, 'cat0 idx4 not collected');
  assert.equal(unlocked(1, 0), true, 'cat1 idx0 collected');
  assert.equal(unlocked(2, 0), false, 'cat2 has no bits set');
  assert.equal(unlocked(3, 999), true, 'cat3 idx999 within the 0x3e8 bound');
  // out-of-range refs are false, never throw (the @0x11a992-9c guards).
  assert.equal(unlocked(0, 0x3e8), false, 'idx == maxIndex is out of range (cmp bhs @0x11a99c)');
  assert.equal(unlocked(4, 0), false, 'cat 4 is out of range (cmp #3 bhi @0x11a994)');
  // The category lock byte reads every item locked (@0x11a7e1 bit array).
  const locked = new Uint8Array(len);
  locked[categoryGate.byte] |= 1 << 0; // lock category 0
  const locked0 = roP5CollectionUnlocksFromGameSwitch(locked);
  assert.equal(locked0(0, 0), false, 'a locked category never unlocks');
  // null image => fresh profile, nothing unlocked (no throw).
  assert.equal(roP5CollectionUnlocksFromGameSwitch(null)(0, 0), false);
});

test('screens: the collection is a finger-pageable port screen (tabs, paging, select, locked refusal data-not-throw)', () => {
  const t = loadTables();
  const all = buildRoP5CollectionState(t);
  assert.equal(all.counts.byCategory[ROP5_COLLECTION_CATEGORY.CHARACTER].total, 9);
  assert.equal(all.counts.total, 550);

  // Landing is State 1 / Form 55 (`tab: 'intro'`): tabs + cancel, but no
  // pageable item rows until a category tab is chosen.
  const introView = createRoP5CollectionView(all, { pageSize: 5 });
  assert.equal(introView.tab, 'intro');
  assert.equal(introView.formId, 55);
  const surf = { w: 358, h: 239 };
  const introRows = roP5CollectionViewRows(introView, surf.w, surf.h);
  assert.equal(introRows.filter((r) => r.kind === 'tab').length, 4);
  assert.ok(!introRows.some((r) => r.kind === 'item'), 'intro landing has no item rows');
  assert.ok(!introRows.some((r) => r.kind === 'next' || r.kind === 'prev'), 'intro landing has no paging strip');
  assert.ok(introRows.some((r) => r.kind === 'cancel'), 'intro landing keeps the cancel row');

  const view = createRoP5CollectionView(all, { pageSize: 5, tab: 'character' });
  assert.equal(view.tab, 'character');
  assert.equal(view.formId, 56);
  assert.equal(roP5CollectionPageCount(view), Math.ceil(9 / 5)); // 2 pages

  const rows = roP5CollectionViewRows(view, surf.w, surf.h);
  // 4 category tabs (인물/사건/지역/잡학, no synthetic 5th tab) + 5 items +
  // prev/cancel/next on page 0.
  const tabs = rows.filter((r) => r.kind === 'tab');
  assert.equal(tabs.length, 4);
  assert.deepEqual(tabs.map((r) => r.id), [0, 1, 2, 3]);
  assert.ok(!tabs.some((r) => r.label.includes('프로필')), 'no synthetic 프로필 tab');
  assert.ok(tabs[0].label.endsWith('인물 9/9'), 'character tab carries its native 9/9 count');
  assert.ok(tabs[1].label.endsWith('사건 304/304'), 'casefile tab carries its native 304/304 count');
  assert.equal(rows.filter((r) => r.kind === 'item').length, 5);
  for (const need of ['prev', 'cancel', 'next']) {
    assert.ok(rows.some((r) => r.kind === need), `${need} button present`);
  }
  // Every row rests fully inside the phone surface (port placement).
  for (const r of rows) {
    assert.ok(r.rect.x >= 0 && r.rect.y >= 0, `${r.kind}/${r.id} in bounds low`);
    assert.ok(r.rect.x + r.rect.w <= surf.w && r.rect.y + r.rect.h <= surf.h,
      `${r.kind}/${r.id} in bounds high`);
  }
  // Bands are disjoint: a tab point never resolves an item and vice versa.
  const tab = rows.find((r) => r.kind === 'tab' && r.id === ROP5_COLLECTION_CATEGORY.CASEFILE);
  const item0 = rows.find((r) => r.kind === 'item' && r.id === 0);
  const next = rows.find((r) => r.kind === 'next');
  assert.ok(tab && item0 && next);

  // switch category
  const sw = roP5CollectionActivate(view, tab);
  assert.equal(sw.view.state.activeCategory, ROP5_COLLECTION_CATEGORY.CASEFILE);
  assert.deepEqual(sw.fx[0], { type: 'sound', id: 24 });
  assert.equal(sw.fx[1].type, 'collection-category');
  // page forward (unlocked all -> items exist); page 1 holds the last 4 chars.
  const np = roP5CollectionActivate(view, next);
  assert.equal(np.view.page, 1);
  assert.equal(np.fx[0].type, 'collection-page');
  const page1Rows = roP5CollectionViewRows(np.view, surf.w, surf.h);
  assert.equal(page1Rows.filter((r) => r.kind === 'item').length, 4);
  // select an unlocked item -> a selection, not a throw
  const sel = roP5CollectionActivate(view, item0);
  assert.equal(sel.fx[0].type, 'collection-select');
  assert.equal(sel.view.state.selectedIndex, 0);
  // cancel -> close
  const cancel = rows.find((r) => r.kind === 'cancel');
  assert.deepEqual(roP5CollectionActivate(view, cancel).fx, [{ type: 'close' }]);
  // hit-test resolves the tapped row only
  assert.equal(roP5CollectionHit(rows, tab.rect.x + 1, tab.rect.y + 1).id, ROP5_COLLECTION_CATEGORY.CASEFILE);
  assert.equal(roP5CollectionHit(rows, item0.rect.x + 1, item0.rect.y + 1).kind, 'item');
  // off all rects -> null
  assert.equal(roP5CollectionHit(rows, -5, -5), null);

  // A LOCKED item answers with a data refusal, never a throw (@0x12ac62).
  // Native character unlock is SET_17-note-indexed: note 0 opens only char 0.
  const partial = buildRoP5CollectionState(t, { [ROP5_COLLECTION_CATEGORY.CHARACTER]: [0] });
  const pv = createRoP5CollectionView(partial, { pageSize: 5, tab: 'character' });
  const prow = roP5CollectionViewRows(pv, surf.w, surf.h);
  const lockedRow = prow.find((r) => r.kind === 'item' && !r.unlocked);
  assert.ok(lockedRow, 'a locked row is laid out (item 1 is not collected)');
  const lr = roP5CollectionActivate(pv, lockedRow);
  assert.equal(lr.fx[0].type, 'refusal');
  assert.match(lr.fx[0].reason, /rop5-collection-item-locked/);
  assert.ok(lr.fx[0].at.includes('0x12ac62'));
  // page step buttons clamp at the edges with data refusals
  const first = roP5CollectionViewRows(pv, surf.w, surf.h);
  const prevBtn = first.find((r) => r.kind === 'prev');
  assert.equal(prevBtn.disabled, true);
  assert.equal(roP5CollectionActivate(pv, prevBtn).fx[0].type, 'refusal');
});

function collectionPaintCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    clip: noop,
    rect: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, strokes, texts };
}

function collectionPaintAssets(seen, { hasSet19 = true } = {}) {
  const wrapper = { w: 80, h: 120, drawable: { marker: 'detail-drawable' } };
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      if (setNo === 19 && !hasSet19) return null;
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
      const proxied = new Proxy(datas, {
        get(target, prop, receiver) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) {
            seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => wrapper,
    requestSet() {},
    measure: () => 8,
  };
}

function collectionSeenData(seen, setNo) {
  return seen
    .filter((entry) => entry.type === 'data' && entry.setNo === setNo)
    .map((entry) => entry.dataIdx);
}

function collectionPaintFrame(activeCategory) {
  return {
    screen: 'collection',
    formId: 12,
    spriteOps: [{
      kind: 'sprite',
      stage: 'uiForm',
      x: -159,
      y: -79,
      sprite: { setNo: 17, dataIdx: 23, cutIdx: 0 },
    }],
    collectionView: {
      state: {
        activeCategory,
        items: { 0: [] },
        counts: {
          byCategory: {
            0: { unlocked: 2, total: 9 },
            1: { unlocked: 1, total: 304 },
            2: { unlocked: 0, total: 76 },
            3: { unlocked: 4, total: 161 },
          },
        },
      },
    },
    buttons: [
      { panel: 'CategoryTab_0', kind: 'tab', active: activeCategory === 0, label: '인물 2/9' },
      { panel: 'CategoryTab_1', kind: 'tab', active: activeCategory === 1, label: '사건 1/304' },
      { panel: 'CategoryTab_2', kind: 'tab', active: activeCategory === 2, label: '지역 0/76' },
      { panel: 'CategoryTab_3', kind: 'tab', active: activeCategory === 3, label: '잡학 4/161' },
    ],
  };
}

test('collection paint: native tabs keep SET_19 art clean and never emit 19:33/37 twice', () => {
  const view = { viewW: 960, viewH: 640 };
  // Form 58 native tabs: inactive bases 19:12/19/26/33, the active tab adds
  // 4 (19:16/23/30/37). The header chrome emits SET_19:0 (title crest) and
  // SET_19:3 (title label) exactly once each, no other SET_19 index bleeds
  // in (no raw formOf duplicate), and the four baked plates are never
  // overpainted with Korean tab-label text.
  const inactiveBases = [12, 19, 26, 33];
  for (let active = 0; active < 4; active += 1) {
    const seen = [];
    const rec = collectionPaintCtx();
    const painted = paintRoP5Collection(rec.ctx, collectionPaintFrame(active), view, collectionPaintAssets(seen));
    assert.ok(painted > 0, `active ${active}: native collection painted`);
    const data = collectionSeenData(seen, 19);
    const expectedTabs = inactiveBases.map((base, i) => (i === active ? base + 4 : base));
    assert.deepEqual(
      [...data].sort((a, b) => a - b),
      [0, 3, ...expectedTabs].sort((a, b) => a - b),
      `active ${active}: SET_19:0/3 header chrome emitted once each plus exactly the 4 native tab sprites`,
    );
    assert.equal(data.filter((idx) => idx === 0).length, 1, `active ${active}: SET_19:0 title emitted once`);
    assert.equal(data.filter((idx) => idx === 3).length, 1, `active ${active}: SET_19:3 title emitted once`);
    assert.equal(new Set(data).size, data.length, `active ${active}: no SET_19 sprite (incl. 19:33/37) emitted twice`);
    inactiveBases.forEach((base, i) => {
      const alt = i === active ? base : base + 4;
      assert.equal(data.filter((idx) => idx === alt).length, 0,
        `active ${active}: paired tab sprite 19:${alt} is not emitted`);
    });
    assert.equal(collectionSeenData(seen, 263).filter((idx) => idx === 0).length, 1,
      `active ${active}: close X 263:0 is drawn once`);
    // The baked tab plates (left rail x<160) are never overpainted with
    // Korean label text; the Other pane's own banner at x=662 may legitimately
    // carry the active category name, so the check is scoped to the rail.
    const railTexts = rec.texts
      .filter((entry) => ['인물', '사건', '지역', '잡학'].includes(entry.text) && entry.x < 160)
      .map((entry) => entry.text);
    assert.deepEqual(railTexts, [], `active ${active}: no tab label text overprinted on the baked SET_19 plates`);
  }

  // Without SET_19 art the tab/title sprites silently skip (native miss):
  // no SET_19 data is drawn and no fallback tab-label text is painted over.
  const seenNo19 = [];
  const recNo19 = collectionPaintCtx();
  paintRoP5Collection(recNo19.ctx, collectionPaintFrame(0), view,
    collectionPaintAssets(seenNo19, { hasSet19: false }));
  assert.deepEqual(collectionSeenData(seenNo19, 19), [], 'missing SET_19 paints no tab/title sprites');
  const railTextsNo19 = recNo19.texts
    .filter((entry) => ['인물', '사건', '지역', '잡학'].includes(entry.text) && entry.x < 160);
  assert.deepEqual(railTextsNo19, [], 'missing-SET_19 fallback does not paint tab labels on the rail');
});

function collectionCharacterPaintCtx() {
  const rec = collectionPaintCtx();
  rec.images = [];
  rec.ctx.drawImage = (drawable, x, y, w, h) => {
    rec.images.push({ drawable, x, y, w, h });
  };
  return rec;
}

function collectionCharacterPaintAssets(seen) {
  const imageCalls = [];
  return {
    ...collectionPaintAssets(seen),
    imageAt(setNo, imgNo) {
      imageCalls.push({ setNo, imgNo });
      return {
        w: 80,
        h: 120,
        drawable: { marker: `set-${setNo}-img-${imgNo}` },
      };
    },
    requestSet(setNo) {
      seen.push({ type: 'requestSet', setNo });
    },
    requestImage(setNo, imgNo) {
      seen.push({ type: 'requestImage', setNo, imgNo });
    },
    imageCalls,
  };
}

test('[p5-character] collection paint: Form 56 locked slots use imgSet 276 silhouettes, mask identity, never spriteSet(36)', () => {
  const tables = loadTables();
  // Collection has only the 4 native categories (0..3): unknown category 4
  // (the old synthetic PROFILE) is refused by name everywhere.
  const state = buildRoP5CollectionState(tables);
  assert.deepEqual({ ...ROP5_COLLECTION_CATEGORY }, {
    CHARACTER: 0, CASEFILE: 1, LOCATION: 2, MISCELLANY: 3,
  });
  assert.equal(ROP5_COLLECTION_CATEGORY.PROFILE, undefined);
  assert.deepEqual(Object.keys(state.items), ['0', '1', '2', '3']);
  assert.throws(() => selectRoP5CollectionCategory(state, 4), (e) => e.code === 'collection-category');
  assert.throws(() => selectRoP5CollectionCategory(state, ROP5_COLLECTION_CATEGORY.PROFILE),
    (e) => e.code === 'collection-category');
  assert.throws(() => readRoP5CollectionItem(tables, 4, 0), (e) => e.code === 'collection-category');

  // Form 56 character strip: slot 0 collected+selected, slots 1..2 locked.
  const frame = collectionPaintFrame(ROP5_COLLECTION_CATEGORY.CHARACTER);
  frame.collectionView = {
    tab: 'character',
    dossierMode: 1,
    page: 0,
    selected: 0,
    state: {
      activeCategory: 0,
      items: {
        0: [
          { index: 0, row: 0, title: '양시백', description: '태권도 사범', unlocked: true, charImgIdx: 0 },
          { index: 1, row: 1, title: '비공개 신원', description: '비공개 설명', unlocked: false, charImgIdx: 1 },
          { index: 2, row: 3, title: '또 다른 비공개', description: '비공개 설명 2', unlocked: false, charImgIdx: 3 },
        ],
        1: [],
        2: [],
        3: [],
      },
      counts: {
        byCategory: {
          0: { unlocked: 1, total: 9 },
          1: { unlocked: 0, total: 304 },
          2: { unlocked: 0, total: 76 },
          3: { unlocked: 0, total: 161 },
        },
      },
    },
  };
  const view = { viewW: 960, viewH: 640 };
  const seen = [];
  const assets = collectionCharacterPaintAssets(seen);
  const rec = collectionCharacterPaintCtx();
  const painted = paintRoP5Collection(rec.ctx, frame, view, assets);
  assert.ok(painted > 0, 'Form 56 character pane painted');

  // SET_36 belongs to standalone Form 66, never to a Form 56 character bust.
  assert.equal(seen.filter((entry) => entry.type === 'spriteSet' && entry.setNo === 36).length, 0,
    'spriteSet(36) is never requested');
  assert.equal(seen.filter((entry) => entry.setNo === 36).length, 0,
    'SET_36 is never warmed, requested, or drawn as a sprite set');
  assert.equal(collectionSeenData(seen, 36).length, 0, 'no spriteSet(36) data drawn');
  assert.ok(assets.imageCalls.every((call) => call.setNo !== 36), 'imageAt never uses set 36');
  // Locked slots resolve through the imgSet 276 silhouette (tinted black);
  // the selected collected slot resolves through imgSet 275.
  assert.ok(assets.imageCalls.some((call) => call.setNo === 276 && call.imgNo === 1),
    'locked slot 1 silhouette requested via imageAt(276, 1)');
  assert.ok(assets.imageCalls.some((call) => call.setNo === 276 && call.imgNo === 3),
    'locked slot 2 silhouette requested via imageAt(276, 3)');
  assert.ok(assets.imageCalls.some((call) => call.setNo === 275 && call.imgNo === 0),
    'selected collected slot requested via imageAt(275, 0)');

  // Locked slots keep identity masked: their strip names paint '???' and
  // neither locked title nor locked description ever reaches the canvas,
  // while the collected character's name paints normally.
  const texts = rec.texts.map((entry) => entry.text);
  assert.ok(texts.includes('양시백'), 'collected character name painted');
  assert.ok(texts.includes('???'), 'locked slots paint the masked ??? name');
  for (const leaked of ['비공개 신원', '또 다른 비공개', '비공개 설명', '비공개 설명 2']) {
    assert.ok(!texts.includes(leaked), `locked identity ${leaked} is never painted`);
  }
  const collectedImages = rec.images.filter((img) => img.drawable?.marker === 'set-275-img-0');
  assert.equal(collectedImages.length, 1, 'selected collected bust drawn once via imgSet 275');
  assert.deepEqual(
    {
      x: collectedImages[0].x, y: collectedImages[0].y, w: collectedImages[0].w, h: collectedImages[0].h,
    },
    { x: 212, y: 161, w: 110, h: 130 },
    'collected bust drawn inside the first Form 56 strip slot',
  );
});

test('router: the collection opens as a pageable screen by touch (route CollectionBtn + game-menu CollBut), cancels back', async () => {
  const forms = await routerForms();
  const t = loadTables();
  const collection = buildRoP5CollectionState(t, {
    // Character unlocks are SET_17-note-indexed: one unlocked note for each
    // of the first six playable characters leaves the last three locked.
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: new Set([0, 15, 30, 45, 60, 70]),
  });
  const router = createRoP5FormRouter({ forms, surface: PHONE, collection, save: () => ({ saved: true }) });
  // route CollectionBtn now ENTERS (selector 8, no longer a stranded park).
  router.showPage('route', ['CollectionBtn']);
  assert.equal(router.open('route').opened, true);
  tapAt(router, rowRect(router, 'route', 'CollectionBtn'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'the 8-tick route close runs before collection mounts');
  for (let i = 0; i < ROP5_ROUTE_CLOSE_TICKS; i += 1) router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['collection'], 'route left, pageable collection entered');
  // Landing is Form 55 State 1 (`tab: 'intro'`): the 4 native tabs + cancel,
  // with no pageable item rows until a category tab is tapped.
  const introView = router.collectionViewOf();
  assert.equal(introView.tab, 'intro', 'collection opens on the Form 55 intro landing');
  assert.equal(introView.formId, 55);
  const introRows = router.rowsOf('collection');
  const introTabs = introRows.filter((r) => r.kind === 'tab');
  assert.equal(introTabs.length, 4, 'intro mounts the 4 native tabs');
  assert.deepEqual(introTabs.map((r) => r.id), [0, 1, 2, 3]);
  assert.deepEqual(introTabs.map((r) => r.panel), ['CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3']);
  assert.ok(introRows.some((r) => r.kind === 'cancel'), 'intro keeps the cancel row');
  assert.ok(!introRows.some((r) => r.kind === 'item'), 'intro has no item rows yet');
  assert.ok(!introRows.some((r) => r.kind === 'next' || r.kind === 'prev'), 'intro has no paging strip yet');
  // Tapping the character tab (Form 56) opens the pageable item rows.
  const charTab = introTabs.find((r) => r.id === ROP5_COLLECTION_CATEGORY.CHARACTER);
  tapAt(router, charTab.rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['collection'], 'tab tap keeps collection open');
  for (let i = 0; i < ROP5_COLLECTION_TAB_CLOSE_TICKS - 1; i += 1) router.tick();
  assert.equal(router.collectionViewOf().tab, 'intro', 'still on the intro landing one tick before the tab switch commits');
  router.tick();
  assert.ok(router.logOf().some((e) => e.fx === 'collection-category'), 'category switch published');
  const charView = router.collectionViewOf();
  assert.equal(charView.tab, 'character');
  assert.equal(charView.formId, 56);
  assert.equal(charView.state.activeCategory, ROP5_COLLECTION_CATEGORY.CHARACTER);
  const rows = router.rowsOf('collection');
  assert.ok(rows.some((r) => r.kind === 'tab') && rows.some((r) => r.kind === 'item')
    && rows.some((r) => r.kind === 'next') && rows.some((r) => r.kind === 'prev')
    && rows.some((r) => r.kind === 'cancel'),
  'character tab opens pageable item rows with next/prev/cancel');
  // page forward by a real tap on the next button.
  const nextRow = rows.find((r) => r.kind === 'next');
  tapAt(router, nextRow.rect);
  assert.ok(router.logOf().some((e) => e.fx === 'collection-page'), 'page step published');
  // page 0: item 0 is unlocked (the first six are collected).
  const unlockedItem = router.rowsOf('collection').find((r) => r.kind === 'item' && r.unlocked);
  assert.ok(unlockedItem, 'page 0 shows a collected item');
  const tsel = tapAt(router, unlockedItem.rect);
  assert.equal(tsel.handled, true, 'a collected item tap is answered');
  assert.ok(router.logOf().some((e) => e.fx === 'collection-select'), 'selection published');
  // a locked item answers with a data refusal, never a crash (@0x12ac62).
  const lockedItem = router.rowsOf('collection').find((r) => r.kind === 'item' && !r.unlocked);
  if (lockedItem) {
    const tl = tapAt(router, lockedItem.rect);
    assert.equal(tl.handled, true, 'a locked tap is still answered (data refusal)');
    assert.ok(router.logOf().some((e) => /rop5-collection-item-locked/.test(String(e.reason ?? ''))));
  }
  // cancel opened from route returns to route so the main menu is never stranded on [].
  const cancelRow = router.rowsOf('collection').find((r) => r.kind === 'cancel');
  tapAt(router, cancelRow.rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], 'collection cancel returns to owning route');
  router.close(); // isolate the in-game GameMenu -> Collection scenario below

  // game-menu CollBut (SetDead @0x14a4f6 + SetGameState(7,1) @0x14a506) closes gameMenu and opens collection.
  router.showPage('gameMenu', ['CollBut']);
  router.open('gameMenu');
  tapAt(router, rowRect(router, 'gameMenu', 'CollBut'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['collection'], 'SetDead closes gameMenu then state 7 -> collection');
  // [p5-S10 mfix] A-03: Collection::__Exit @0x129b94 -> SetDead + SetGameState(5,1) @0x129bca-d0 (menu origin): the
  // Cancel returns to the live GameMenu, not an empty stack.
  tapAt(router, router.rowsOf('collection').find((r) => r.kind === 'cancel').rect);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu'], 'collection Cancel reopens the GameMenu');
  assert.equal(router.gameMenuStateOf(), ROP5_GAMEMENU_STATE.ACTIVE);
  assert.ok(router.logOf().some((e) => e.fx === 'game-state' && e.state === 5 && /0x129bca/.test(e.via)));
  // Without a model the collection stays a named park and never strands.
  const bare = createRoP5FormRouter({ forms, surface: PHONE });
  const park = bare.open('collection');
  assert.equal(park.opened, false);
  assert.match(park.refusal, /^rop5-router-form-unwired:collection/);
});

// --- P5-AC: system menu + game menu control census -------------------------

test('screens: every control on the system menu (13) and game menu (4) is classified', async () => {
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const sys = rop5FormControlCensus(parsed.forms[12], 13);
  // Four keypress controls, each with its decoded handler address.
  const sysPress = sys.keypress.map((r) => [r.panel, r.code]).sort();
  assert.deepEqual(sysPress, [
    ['CancelBtn', '0x1523bd'],
    ['HelpBtn', '0x151df9'],
    ['MainMenuBtn', '0x151d79'],
    ['OptionBtn', '0x15244d'],
  ]);
  assert.deepEqual(sys.process, []); // no ev-6 row on form 13
  assert.deepEqual(sys.draw.map((r) => r.panel).sort(), ['NoneAppearDirection', 'customTransMenu']);
  // The unwired remainder are authored static controls with no game verb.
  assert.equal(sys.keypress.length + sys.draw.length + sys.unwired.length + 0, sys.controls,
    'keypress + draw + unwired == the registered control count (no action is invented)');

  const gm = rop5FormControlCensus(parsed.forms[3], 4);
  assert.deepEqual(gm.keypress.map((r) => [r.panel, r.code]).sort(), [
    ['CancelBut', '0x101d5c'],
    ['CollBut', '0x101d80'],
    ['SaveBut', '0x101d68'],
    ['StoryBut', '0x101d74'],
    ['SystemBut', '0x101d8c'],
  ]);
  // customProc is the per-frame slide (event 6, @0x149fd0) — a painter proc,
  // NOT a touchable action; the four text/BG rows are draw.
  assert.deepEqual(gm.process.map((r) => r.panel), ['customProc']);
  assert.equal(gm.process[0].code, '0x101d98');
  assert.equal(gm.draw.length, 4); // GameMenuBG + Main/Sub goal + Location text
});

// --- P5-AC: options volume -> audio model, end to end, by touch ------------

test('router: an options volume tap lands in the audio model (SetBGSndVol buses) end to end by touch', async () => {
  const forms = await routerForms();
  const t = loadTables();
  const soundCount = t.sheets.SET_04 ? t.sheets.SET_04.count : 4177;
  let reducer = createRoP5Audio({ soundCount });
  const audio = {
    playUiSound() {},
    setOption(bus, value) {
      reducer = audioHandle(reducer, { k: 'optVol', which: bus, value }).state;
    },
  };
  const router = createRoP5FormRouter({
    forms,
    surface: { width: 960, height: 640 },
    audio,
    save: () => ({ saved: true }),
  });
  const tapCenter = (rect) => {
    const cx = rect.x + Math.trunc(rect.w / 2);
    const cy = rect.y + Math.trunc(rect.h / 2);
    const p = router.press(cx, cy);
    const q = router.release(cx, cy);
    return p.handled ? p : q;
  };
  assert.equal(reducer.opt.bg, ROP5_OPT_VOL_DEFAULTS.bg, 'fresh BGM bus is 40');
  router.showPage('route', ['OptionBtn']);
  router.open('route');
  tapAt(router, rowRect(router, 'route', 'OptionBtn'));
  for (let i = 0; i < ROP5_ROUTE_CLOSE_TICKS; i += 1) router.tick();
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options'], 'options mounted after the 8-tick route close');
  // Options opens at mode 0 (GamePlay tab @0x14d4ca); switch to Sound tab (mode 1) via SoundBtnA.
  tapCenter(rowRect(router, 'options', 'SoundBtnA'));
  const t1 = tapCenter(rowRect(router, 'options', 'Sound_Line1_RBtn'));
  assert.equal(t1.panel, 'Sound_Line1_RBtn');
  // bg level 4 -> 5 -> vol 50 (@0x14d282); the same value reaches the audio opt bus.
  assert.equal(router.optionStateOf().vol.bg, 50);
  assert.equal(reducer.opt.bg, 50, 'the options screen WROTE the BGM bus in the audio model');
  // and the model READS it back into the mix (real = trunc(ev*opt/100) @0x10ea41).
  assert.equal(rop5MixVol(100, reducer.opt.bg), 50, 'a full-volume event mixes to 50 through the set bus');
  // FX + voice buses write too (Sound_Line2/3).
  tapCenter(rowRect(router, 'options', 'Sound_Line2_LBtn'));
  assert.equal(reducer.opt.eff, 50, 'eff 60 -> level 6 -> 5 -> 50');
  assert.equal(rop5MixVol(80, reducer.opt.eff), 40, 'a 80-vol FX event mixes through the eff bus');
  tapCenter(rowRect(router, 'options', 'Sound_Line3_RBtn'));
  assert.equal(reducer.opt.voice, 100, 'voice level 10 -> R clamps at 10 -> 100 (@0x14d280)');
});

test('[p5-S08] options close saves type 1 only when an option moved since OnConstruct', async () => {
  const s = optionOpen(createOptionState({ push: 1 }));
  assert.deepEqual(optionClose(s).fx, [{ type: 'close' }, { type: 'sound', id: 99 }]);

  // vib toggle (GamePlay_Line1_RBtn) -> save-data present
  const vibChanged = optionPress(s, 'GamePlay_Line1_RBtn').state;
  assert.ok(optionClose(vibChanged).fx.some((e) => e.type === 'save-data' && e.saveType === 1));

  // Sound_Line1_RBtn then Sound_Line1_LBtn (4->5->4) -> no save (value compare)
  const up = optionPress(s, 'Sound_Line1_RBtn').state;
  const down = optionPress(up, 'Sound_Line1_LBtn').state;
  assert.deepEqual(optionClose(down).fx, [{ type: 'close' }, { type: 'sound', id: 99 }]);

  // optionClose(optionOpen(changed)) -> no save (re-open re-snapshots)
  assert.deepEqual(optionClose(optionOpen(vibChanged)).fx, [{ type: 'close' }, { type: 'sound', id: 99 }]);

  // s7 = optionOpen(createOptionState({ vol: { bg: 70 }, push: 1 }));
  // optionDefaultConfirm(s7, true) keeps entry, and its fresh bg level 4 != 7, so the close carries the save-data fx
  const s7 = optionOpen(createOptionState({ vol: { bg: 70 }, push: 1 }));
  const reset = optionDefaultConfirm(s7, true).state;
  assert.ok(optionClose(reset).fx.some((e) => e.type === 'save-data' && e.saveType === 1));

  // router case (makeRouter({ forms, surface: { width: 960, height: 640 } })):
  const forms = await routerForms();
  const { router, calls } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  router.open('options');
  tapAt(router, rowRect(router, 'options', 'SoundBtnA'));
  tapAt(router, rowRect(router, 'options', 'Sound_Line1_RBtn'));
  tapAt(router, rowRect(router, 'options', 'CancelBtn'));
  assert.deepEqual(calls.map((c) => c.saveType), [1]);

  router.open('options');
  tapAt(router, rowRect(router, 'options', 'CancelBtn'));
  assert.deepEqual(calls.map((c) => c.saveType), [1]);
});

// --- P5-AC: router reachability over the 76 forms --------------------------


test('screens: the router reaches its six screens; named close cases stay blocked by reason', () => {
  const reach = rop5RouterReachability();
  assert.equal(reach.reachedCount, 7, 'route/options/menu/gameMenu/popup/collection/extra open by touch [P5-G25]');
  assert.deepEqual([...reach.reached].sort((a, b) => a - b), [4, 8, 12, 13, 14, 43, 48]);
  // Blocked: host intro + 4 server-fed social + 2 dead (extra 48 reached [P5-G25]).
  assert.equal(reach.blockedCount, 7);
  const r = ROP5_FORM_REACHABILITY.notReached;
  assert.equal(r.hostOwned[0].formId, 44);
  assert.deepEqual(r.serverFed.map((e) => e.formId).sort((a, b) => a - b), [62, 63, 64, 67]);
  assert.deepEqual(r.dead.map((e) => e.formId).sort((a, b) => a - b), [10, 16]);
  assert.equal(r.unwired.length, 0, 'no unwired remainder: form 48 extra is reached (router case 3) [P5-G25]');
});



/* ---------------- P5-BC: the 76-form map + investigation screens ---------- */

test('screens: the 76-form map is closed and every row has a verdict (P5-BC census)', async () => {
  const { ROP5_FORM_MAP, rop5FormMapCensus, rop5FormById } = await import("../../../src/packs/rop5/ui/form-map.js");
  assert.equal(ROP5_FORM_MAP.length, 76, 'every gameui form id is answered');
  assert.deepEqual(ROP5_FORM_MAP.map((r) => r.formId), Array.from({ length: 76 }, (_, i) => i + 1));
  const ids = new Set(ROP5_FORM_MAP.map((r) => r.idWord));
  assert.equal(ids.size, 76, 'ID words are distinct');
  for (const r of ROP5_FORM_MAP) {
    assert.ok(r.idWord >= 0x2b6004 && r.idWord <= 0x2b6130, 'ID word inside 0x2b6004..0x2b6130');
    assert.ok(/^cBase/.test(r.base), r.base);
    if (r.driver === null) {
      assert.ok(['data-only', 'dead'].includes(r.verdict), 'no driver => never constructed');
      assert.ok(r.why, 'no-driver rows carry the reason');
    } else {
      assert.ok(r.open && /@0x/.test(r.open), 'drivers cite a call site');
    }
  }
  // spot proofs re-read from the bytes this round (BC-inquiry.md):
  assert.equal(rop5FormById(31).base, 'cBaseFormInquiry');
  assert.equal(rop5FormById(31).idWord, 0x2b60b8);
  assert.match(rop5FormById(31).driver, /GameEvSpInquiry/);
  assert.equal(rop5FormById(34).base, 'cBaseFormSubs'); // 0x22 of the brief
  assert.equal(rop5FormById(22).base, 'cBaseFormInsight'); // 0x16
  assert.equal(rop5FormById(40).driver, 'cMiniGame_Keypad'); // Run @0x1648d4 passes #40
  assert.equal(rop5FormById(35).driver, 'GameWorldMapForm'); // LoadState @0x150da2 (id 35)
  const c = rop5FormMapCensus();
  assert.equal(c.total, 76);
  assert.equal(c.byVerdict.router, 6, 'the six screens the finger router opens');
  assert.equal(c.byVerdict.investigation, 3, 'inquiry + subs + insight land this round');
  assert.deepEqual(c.neverOpenable, [5, 10, 11, 16, 17, 20, 21, 23, 30, 32, 33, 45, 46, 47, 70]);
  assert.equal(c.serverFed.length, 15, 'the online lanes (shop/friend/postbox/purchase/...); 48..52 Extra left the set [P5-G25]');
  assert.equal(c.drivenCount, 76 - c.neverOpenable.length - c.serverFed.length);
  assert.equal(rop5FormById(12).verdict, 'router');
  assert.equal(rop5FormById(9).verdict, 'vm-engine', 'backlog opens from the talk forms BackLogBtn @0x145e0a');
  assert.equal(rop5FormById(59).verdict, 'menu', 'SystemMenu confirm lane');
  assert.equal(rop5FormById(2).verdict, 'vm-engine');
  assert.equal(rop5FormById(72).verdict, 'vm-engine', 'staff = op196 StartStaff @0x14996e');
  assert.equal(rop5FormById(44).verdict, 'host');
  assert.equal(rop5FormById(1).verdict, 'game-state');
});

test('screens: the inquiry/subs/insight wiring rows exist in the shipped form blobs', async () => {
  const { rop5InvestigationWiringFor, ROP5_FORM_INQUIRY, ROP5_FORM_SUBS, ROP5_FORM_INSIGHT }
    = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { roP5AbsRect } = await import("../../../src/packs/rop5/ui/router.js");
  assert.equal(ROP5_FORM_INQUIRY, 31);
  assert.equal(ROP5_FORM_SUBS, 34);
  assert.equal(ROP5_FORM_INSIGHT, 22);
  const w31 = rop5InvestigationWiringFor(31);
  const w34 = rop5InvestigationWiringFor(34);
  const w22 = rop5InvestigationWiringFor(22);
  assert.equal(w31.length, 21, 'cBaseFormInquiry::OnConstruct @0x103cec registers 21');
  assert.equal(w34.length, 18, 'cBaseFormSubs::OnConstruct @0x10403c registers 18');
  assert.equal(w22.length, 44, 'cBaseFormInsight::OnConstruct @0x1032cc registers 44');
  const kp31 = w31.filter((w) => w.ev === 1).map((w) => w.panel);
  assert.deepEqual(kp31, ['pnlAllTouch', 'pnlLBut', 'pnlRBut', 'pnlQuestBut', 'pnlInfoBut', 'pnlIntuBut']);
  assert.deepEqual(w34.filter((w) => w.ev === 1).map((w) => w.panel),
    ['pnlClue_00', 'pnlClue_01', 'pnlClue_02', 'pnlClue_03', 'pnlClue_04', 'pnlAllTouch', 'pnlInfoBut']);
  assert.equal(w22.filter((w) => w.ev === 6).length, 1, 'cusDrawBef__OnProcess is the only proc @0x1030ca');
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const byId = {};
  for (const f of parsed.forms) byId[f.formId] = f;
  for (const [formId, wiring] of [[31, w31], [34, w34], [22, w22]]) {
    const f = byId[formId];
    assert.ok(f, 'form ' + formId + ' is in the pack');
    for (const w of wiring) {
      const c = f.regOrder[w.reg];
      assert.ok(c, 'form ' + formId + ' reg ' + w.reg + ' exists (blob parse)');
      assert.ok(c.w > 0 && c.h > 0, 'form ' + formId + ' reg ' + w.reg + ' has an area');
    }
  }
  // K-scene 7 cross-check: the TalkBox panel of form 31 rests at (120,40,720,95).
  const talk = roP5AbsRect(byId[31], byId[31].regOrder[36]);
  assert.deepEqual([talk.x, talk.y, talk.w, talk.h], [120, 40, 720, 95],
    'K-scene: TalkBox reg36 (120,40,720,95)');
});

test('screens: the inquiry screen plays start -> answer -> select -> damage -> close by data (P5-BC)', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const {
    createRoP5Inquiry, roP5InquirySetAnswers, roP5InquiryRows,
    roP5InquiryActivate, roP5InquiryDamage, roP5InquiryTick, roP5InquiryClose,
    rop5InquiryCollectionClosed, roP5InquiryTimerRuns,
    roP5InquirySelectPopYesNo,
  } = m;
  let v = createRoP5Inquiry({ question: '누가 목격했나?', timeMs: 30000 });
  assert.equal(v.stage, 'start');
  assert.deepEqual([...v.gauges], [10, 10]); // init 10 @0x17b7f8-ff
  let rows = roP5InquiryRows(v, 960, 640);
  assert.deepEqual(rows.map((r) => r.panel), ['pnlAllTouch']);
  // [p5-S06] P5-C28: the title tap only starts the outro; the [0x1d4] end
  // releases the park (no verb on the raw release).
  const r = roP5InquiryActivate(v, rows[0]);
  v = r.view;
  assert.equal(v.stage, 'start');
  assert.equal(v.mot, 'title-out');
  assert.deepEqual(r.fx.map((e) => e.type), ['note']);
  assert.ok(!r.fx.some((e) => e.verb), 'no verb on the tap');
  v = roP5InquiryTick(v);
  assert.equal(v.stage, 'answer-wait');
  assert.deepEqual(v.fx, [{ type: 'vm-verb', verb: 'resolveInquiryOpen' }]);
  // op152 leg: 4 answers + -1 tail (@0x17f60e), cursor/count @0x17f5d8/0x17f614
  v = roP5InquirySetAnswers(v, [7, 3, 5, 9, -1, -1, -1]);
  assert.equal(v.stage, 'answer');
  assert.equal(v.count, 4);
  assert.equal(v.mot, 'quest-in');
  assert.equal(v.motFresh, true);
  rows = roP5InquiryRows(v, 960, 640);
  assert.deepEqual(rows.map((x) => x.panel), ['pnlLBut', 'pnlRBut', 'pnlInfoBut', 'pnlIntuBut', 'pnlAllTouch'], 'QuestBut dropped while its intro plays');
  v = roP5InquiryTick(v); // clear fresh
  assert.equal(v.mot, 'quest-in');
  v = roP5InquiryTick(v); // [0x160] end -> QuestBut idle
  assert.equal(v.mot, null);
  rows = roP5InquiryRows(v, 960, 640);
  assert.equal(rows.length, 6);
  // the intuition leg surfaces the offline notice (req 0x13 lane) [P5-G09]
  const intu = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlIntuBut'));
  assert.equal(intu.fx[0].type, 'offline-notice');
  assert.equal(intu.fx[0].kind, 'intuition');
  // Info: ETimerPause(1,1) + sound 0x48 (@0x17e9dc-ff)
  const info = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlInfoBut'));
  assert.deepEqual(info.fx.map((e) => e.type), ['note', 'sound', 'vm-verb']);
  assert.equal(info.fx[1].id, 0x48);
  assert.deepEqual(info.fx[2].args, [true]);
  assert.equal(info.view.infoPaused, true);
  assert.equal(info.view.timerHold, true);
  assert.match(roP5InquiryActivate(info.view, { panel: 'pnlInfoBut' }).fx[0].kind, /info-pause-used/);
  v = roP5InquiryTick(info.view); // [0xdc] end mounts Collection while holding Inquiry timer
  assert.equal(v.infoPaused, false);
  assert.equal(v.timerHold, true);
  assert.equal(roP5InquiryTimerRuns(v), false);
  assert.equal(v.fx[0].type, 'screen');
  assert.equal(v.fx[0].screen, 'collection');
  assert.equal(v.fx[0].owner, 'inquiry');
  const inqResumed = rop5InquiryCollectionClosed(v);
  v = inqResumed.view;
  assert.equal(v.timerHold, false);
  assert.equal(roP5InquiryTimerRuns(v), true);
  assert.deepEqual(inqResumed.fx[0], { type: 'vm-verb', verb: 'inquiryTimerPause', args: [false] });
  // MoveAns @0x17f42e: cursor walks and clamps to [0, count-1]
  v = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlRBut')).view;
  v = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlRBut')).view;
  assert.equal(v.cursor, 2);
  for (let i = 0; i < 6; i += 1) v = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlLBut')).view;
  assert.equal(v.cursor, 0);
  for (let i = 0; i < 9; i += 1) v = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlRBut')).view;
  assert.equal(v.cursor, 3);
  // QuestBut -> quest-out + ETimerPause(1,1); SelectCurAns runs at the [0xf0] end
  const q = roP5InquiryActivate(v, rows.find((x) => x.panel === 'pnlQuestBut'));
  v = q.view;
  assert.deepEqual(q.fx.map((e) => e.type), ['sound', 'note', 'vm-verb']);
  assert.equal(q.fx[0].id, 0x4a, 'QuestBut release sound 0x4a @0x17ea78');
  assert.deepEqual(q.fx[2], { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] });
  assert.equal(v.mot, 'quest-out');
  assert.ok(!roP5InquiryRows(v, 960, 640).some((x) => x.panel === 'pnlQuestBut'));
  v = roP5InquiryTick(v); // [0x164] end -> state 4 CommonPopup(2)
  assert.equal(v.stage, 'confirm');
  assert.deepEqual(v.fx, [{ type: 'popup', popupType: 2, text: null }, { type: 'sound', id: 0 }]);
  assert.deepEqual(roP5InquiryRows(v, 960, 640), []);
  const yes = roP5InquirySelectPopYesNo(v, true);
  v = yes.view;
  assert.equal(v.stage, 'answer');
  assert.equal(v.mot, 'ans-out');
  assert.deepEqual(roP5InquiryRows(v, 960, 640).map((x) => x.panel), ['pnlInfoBut', 'pnlAllTouch']);
  v = roP5InquiryTick(v); // [0xf0] end -> SelectCurAns
  assert.equal(v.stage, 'verdict');
  assert.equal(v.selected, 3);
  assert.deepEqual(v.fx.map((e) => e.type), ['note', 'vm-verb', 'refusal']);
  assert.match(v.fx[2].reason, /rop5-inquiry-ans-result-unresolved:9/);
  // op153 leg @0x14944c: flash 50, shake 8; [p5-S06 mfix] A-03 the first cell
  // (9, side 0) plays motion 0x1a (SET_40 +0xea) for its 13 set-201 cuts.
  const dmg = roP5InquiryDamage(v, 0, -3);
  v = dmg.view;
  assert.equal(v.gauges[0], 7);
  assert.equal(v.shake, 8);
  assert.equal(v.flash, 50); // DrawInquiryBackAlpha countdown @0x149116
  assert.deepEqual(v.gaugeMot, { side: 0, mode: 2, left: 2, cell: 8, anim: 9, motion: 0x1a, remain: 13 });
  assert.equal(v.gaugeCellMot[9], 0x1a, 'SetEachGaugeMot(9, 0x1a) by the op153 event');
  const d2 = roP5InquiryDamage(v, 2, -1);
  assert.equal(d2.armed, false);
  assert.equal(d2.stuck, true, 'side 2 dropped (@0x17f0d8 bhi) but [0x162] still armed -> hang');
  const d3 = roP5InquiryDamage(v, 1, 4);
  assert.equal(d3.view.gauges[1], 10, 'clamped to 10 @0x17f116');
  assert.equal(d3.stuck, true, 'start cell 10 > 9 -> no motion -> release-rearm hang');
  assert.equal(d3.view.shake, 8, 'no new shake on positive delta');
  // ticks: flash -10/frame, shake -1/frame; one NextCut per drawn frame, a cell
  // ends on its 13th (Unicorn: op153(0,-n) cells step on draws 13/26/39/52)
  v = roP5InquiryTick(v); // this frame's draw = NextCut 1
  assert.equal(v.flash, 40);
  assert.equal(v.shake, 7);
  assert.equal(v.gaugeMot.remain, 12);
  assert.equal(v.gaugeCellMot[9], 0x1a);
  for (let i = 2; i <= 12; i += 1) v = roP5InquiryTick(v);
  assert.equal(v.gaugeMot.anim, 9, 'still the first cell after 12 frames');
  assert.equal(v.flash, 0);
  assert.equal(v.shake, 0);
  v = roP5InquiryTick(v); // 13
  assert.equal(v.gaugeCellMot[9], 0x12, 'a damage cell ends on motion 0x12 (@0x17ef98-a6)');
  assert.equal(v.gaugeMot.anim, 8);
  assert.equal(v.gaugeCellMot[8], 0x1a);
  for (let i = 14; i <= 26; i += 1) v = roP5InquiryTick(v);
  assert.equal(v.gaugeCellMot[8], 0x12);
  assert.equal(v.gaugeMot.anim, 7);
  assert.equal(v.gaugeMot.left, 0);
  for (let i = 27; i <= 38; i += 1) v = roP5InquiryTick(v);
  assert.equal(v.gaugeMot.anim, 7, 'no release before the 3rd cell wraps');
  v = roP5InquiryTick(v); // 39
  assert.equal(v.gaugeCellMot[7], 0x12);
  assert.equal(v.gaugeMot, null);
  assert.deepEqual(v.fx, [{ type: 'vm-verb', verb: 'resolveInquiryDamage' }]);
  // op154 leg @0x149494 -> [0x98] closing -> InitInquiry + SetDead
  v = roP5InquiryClose(v);
  assert.equal(v.stage, 'closing');
  assert.equal(v.mot, 'close');
  v = roP5InquiryTick(v); // fresh
  assert.equal(v.stage, 'closing');
  v = roP5InquiryTick(v);
  assert.equal(v.stage, 'done');
  assert.deepEqual(v.fx, [{ type: 'inquiry-closed', fire: -1 }]);
  // the phone surface keeps every row hittable (clamp rule)
  const prow = roP5InquiryRows(createRoP5Inquiry({}), 358, 239);
  for (const row of prow) {
    assert.ok(row.rect.x >= 0 && row.rect.y >= 0
      && row.rect.x + row.rect.w <= 358 && row.rect.y + row.rect.h <= 239);
  }
});

test('screens: [p5-S05] P5-C02 SelectCurAns -> ExitInquiryAns carries the SET_26 result', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5Inquiry, roP5InquirySetAnswers, roP5InquiryActivate, roP5InquiryAnsRecord } = m;
  // Native pins (all re-read this session):
  assert.equal(g.bytesAt(0x17f092, 10), '022100220446fff7f8fd', 'SelectCurAns: SetInquiryState(2,0) @0x17f092');
  assert.equal(g.bytesAt(0x17f0ae, 8), 'b4f954227b441b68', 'ldrsh [r4,#0x254] + s16 result walk @0x17f0ae');
  assert.equal(g.bytesAt(0x17f0b6, 12), '496d90001201121a1868895e', 'id*12 (id<<2; id<<4) result read @0x17f0b6');
  assert.equal(g.bytesAt(0x17f0c6, 4), 'c1f7dbbd', 'b.w ExitInquiryAns @0x17f0c6');
  assert.equal(g.bytesAt(0x17f7bc, 6), '2046fff767fc', 'the ONLY SelectCurAns caller (OnSpriteEnd [0xf0] end) @0x17f7bc');
  assert.equal(g.bytesAt(0x140c88, 16), '002280f8612100921868134610f006f9', 'ExitInquiryAns: [0x161]=0 then RunEventScript(result,0,0,0) @0x140c88');
  assert.equal(g.bytesAt(0x149434, 14), '0121002235f028fc012385f86131', 'SetInquiryAns: SetInquiryState(1,0) + [0x161]=1 @0x149434');
  assert.equal(g.bytesAt(0x17ea78, 2), '4a21', 'QuestBut release sound 0x4a @0x17ea78');
  assert.equal(g.bytesAt(0x17eac4, 6), '94f97c32abb9', 'AllTouch acts only in state 0 @0x17eac4');
  assert.equal(g.bytesAt(0x17eaf6, 4), '304670bd', 'unhandled AllTouch returns r6 @0x17eaf6');
  assert.equal(g.bytesAt(0x19b1a6, 16), '50b9a06848b1036831462a465b6f9847', 'ProcTouchEvent bubbles an unhandled touch @0x19b1a6');
  assert.equal(m.ROP5_INQUIRY_NATIVE.questButSound, 0x4a);
  assert.equal(m.ROP5_INQUIRY_NATIVE.exitAnsFire, 0x140c94);
  // SET_26 s16[rec+0] for the shipped answer ids (xlsx).
  const t = loadTables();
  assert.deepEqual(
    [34, 35, 36, 37, 38, 39, 40, 41, 42, 43].map((id) => roP5InquiryAnsRecord(t, id).result),
    [14, 15, 15, 18, 17, 18, 21, 20, 21, 21],
  );
  assert.equal(roP5InquiryAnsRecord(t, 62).result, -1, '62 -> -1 (RunEventScript skip @0x150ef6)');
  assert.equal(roP5InquiryAnsRecord(t, 63).result, -1);
  // [p5-S06] P5-C28: the result now rides SelectCurAns at the [0xf0] end
  // (after the S3 YES popup), not on the raw QuestBut release.
  const { roP5InquirySelectCurAns, roP5InquiryTick: tick, roP5InquirySelectPopYesNo } = m;
  let v = roP5InquirySetAnswers(createRoP5Inquiry({}), [34, 35, 36, -1, -1, -1, -1], [14, 15, 15, null, null, null, null]);
  const direct = roP5InquirySelectCurAns(v);
  assert.deepEqual(direct.fx.map((e) => e.type), ['note', 'vm-verb']);
  assert.equal(direct.fx[1].verb, 'resolveInquiryAns');
  assert.deepEqual(direct.fx[1].args, [14]);
  assert.equal(direct.view.stage, 'verdict');
  assert.equal(direct.view.selected, 0);
  // through the native chain: S3 confirm -> YES -> the [0xf0] tick fires 14
  const n0 = tick(roP5InquirySelectPopYesNo({ ...v, stage: 'confirm', mot: null }, true).view);
  assert.deepEqual(n0.fx[1], { type: 'vm-verb', verb: 'resolveInquiryAns', args: [14] });
  // RBut moves the cursor; the same chain fires 15
  v = roP5InquiryActivate(v, { panel: 'pnlRBut', kind: 'button' }).view;
  const n1 = tick(roP5InquirySelectPopYesNo({ ...v, stage: 'confirm', mot: null }, true).view);
  assert.deepEqual(n1.fx[1], { type: 'vm-verb', verb: 'resolveInquiryAns', args: [15] });
  // QuestBut no longer fires the answer: it starts the quest-out + popup leg
  const q0 = roP5InquiryActivate({ ...v, mot: null }, { panel: 'pnlQuestBut', kind: 'button' });
  assert.deepEqual(q0.fx.map((e) => e.type), ['sound', 'note', 'vm-verb']);
  assert.ok(!q0.fx.some((e) => e.verb === 'resolveInquiryAns'));
  assert.equal(q0.view.mot, 'quest-out');
  // a re-ask (SetInquiryAns) enters state 1 unconditionally @0x149434-38
  const re = roP5InquirySetAnswers(q0.view, [37, 38, 39, -1, -1, -1, -1], [18, 17, 18, null, null, null, null]);
  assert.equal(re.stage, 'answer');
  assert.equal(re.cursor, 0);
  assert.equal(re.selected, -1);
  assert.equal(re.mot, 'quest-in');
});

test('screens: [p5-S06] P5-C28 timer lane, gauge motion, gauge-empty / timeout fail (native pins)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const {
    createRoP5Inquiry, roP5InquiryDamage, roP5InquiryTick,
    roP5InquiryTimerRuns, roP5InquiryTimerShown, roP5InquirySelectPopYesNo, ROP5_INQUIRY_NATIVE,
  } = m;
  // Native pins, re-read this session.
  assert.equal(g.bytesAt(0x17ea66, 4), 'c1f73ffb', 'QuestBut ETimerPause @0x17ea66');
  assert.equal(g.bytesAt(0x17f78a, 20), '204607210022fef76cff204604210022fff777fa', '[0x164] end -> state 4 @0x17f78a');
  assert.equal(g.bytesAt(0x17ee1e, 12), '02217b441b681868d2f75ffd', 'ShowCommonPopup(2) @0x17ee1e');
  assert.equal(g.bytesAt(0x17f1b2, 18), '012104460a46fff768fd20460721002d59d0', 'SelectPopYesNo SetInquiryState(1,1) @0x17f1b2');
  assert.equal(g.bytesAt(0x17f278, 4), 'd4f86021', 'NO -> ChangeMotSpr(7,[0x160]) @0x17f278');
  assert.equal(g.bytesAt(0x17f6e0, 10), '204602210022fff7d1fa', '[0x1d4] end -> SetInquiryState(2) @0x17f6e0');
  assert.equal(g.bytesAt(0x17edfc, 4), 'c1f737ff', 'ExitInquiryTitle @0x17edfc');
  assert.equal(g.bytesAt(0x17ed22, 6), 'd4f8d8010121', 'Show [0x1d8] title panel @0x17ed22');
  assert.equal(g.bytesAt(0x17ee4e, 2), '0121', 'pnlTimerNum ETimerDraw(1) @0x17ee4e');
  assert.equal(g.bytesAt(0x17ee5a, 4), 'c1f70ffa', 'ETimerDraw call @0x17ee5a');
  assert.equal(g.bytesAt(0x17ee68, 12), 'b3f85c31a5f86632fff70cff', 'timeout -> [0x266]=d, state 3 @0x17ee68');
  assert.equal(g.bytesAt(0x17bfce, 8), '95f97c1201290cd1', '_cusCharDraw state==1 gate @0x17bfce');
  assert.equal(g.bytesAt(0x17bfe0, 6), '95f86e2222b9', '[0x26e]==0 gate @0x17bfe0');
  assert.equal(g.bytesAt(0x17bfec, 4), 'c4f77cf8', 'ETimerPause(1,0) @0x17bfec');
  assert.equal(g.bytesAt(0x17ee88, 2), '092a', 'CheckAndSetGaugeMot cell<=9 @0x17ee88');
  assert.equal(g.bytesAt(0x17eeae, 6), '013ba4f87032', 'left-- @0x17eeae');
  assert.equal(g.bytesAt(0x17eefc, 4), 'b4f97e22', 'L [0x27e] @0x17eefc');
  assert.equal(g.bytesAt(0x17ef08, 4), 'b3f85c31', 'L empty -> [0x266]=d @0x17ef08');
  assert.equal(g.bytesAt(0x17ef0e, 4), 'b4f98022', 'R [0x280] @0x17ef0e');
  assert.equal(g.bytesAt(0x17ef16, 4), 'b3f85a31', 'R empty -> [0x266]=c @0x17ef16');
  assert.equal(g.bytesAt(0x17ef2a, 6), '002283f86221', 'release [0x162]=0 @0x17ef2a');
  assert.equal(g.bytesAt(0x17efee, 4), 'fff745bf', 'DrawGauge tail CheckAndSetGaugeMot @0x17efee');
  assert.equal(g.bytesAt(0x17f0e6, 8), '002ad4bf02220022', 'TakeDamage mode @0x17f0e6');
  assert.equal(g.bytesAt(0x17f0f2, 4), 'fff78fff', 'SetGaugeMot first @0x17f0f2');
  assert.equal(g.bytesAt(0x17f0f6, 8), '04eb4603da885519', 'gauge += delta @0x17f0f6');
  assert.equal(g.bytesAt(0x17f068, 8), '84f87222a4f87032', 'SetGaugeMot stores @0x17f068');
  assert.equal(g.bytesAt(0x17f07e, 4), 'fff7fdbe', 'SetGaugeMot tail Check @0x17f07e');
  assert.equal(g.bytesAt(0x149474, 8), '0123002d84f86231', 'SetInquiryDamage [0x162]=1 @0x149474');
  assert.equal(g.bytesAt(0x17f81c, 8), 'c1f7faf96b1c09d0', '[0x98] end InitInquiry @0x17f81c');
  assert.equal(g.bytesAt(0x17f834, 4), 'd1f736fb', 'RunEventScript @0x17f834');
  assert.equal(g.bytesAt(0x17f83c, 4), '20f0fafe', 'SetDead @0x17f83c');
  assert.equal(g.bytesAt(0x140c14, 40), '0023012180f85f3180f8613180f8633180f8623180f85e31ff2380f86431322380f86531fff714ba', 'InitInquiry @0x140c14');
  assert.equal(g.bytesAt(0x1490d4, 8), '4ff47a7316fb03f6', 'StartInquiry ETimerOn(1,b*1000) @0x1490d4');
  assert.equal(g.bytesAt(0x1490f0, 6), '0121f7f747f8', 'ETimerOn(1) @0x1490f0');
  assert.equal(g.bytesAt(0x149108, 4), 'a4f85a31', '[ev+0x15a]=c @0x149108');
  assert.equal(g.bytesAt(0x149110, 4), 'a4f85c31', '[ev+0x15c]=d @0x149110');
  assert.equal(g.bytesAt(0x1401e4, 4), 'fff780ff', 'ETimerOn tail Pause(1,0) @0x1401e4');
  assert.equal(g.bytesAt(0x1401ee, 4), 'fff77bff', 'ETimerOn tail Pause(1,1) @0x1401ee');
  assert.equal(g.bytesAt(0x140104, 8), '012871f1000339db', 'ETimerPause dur<1 @0x140104');
  assert.equal(g.bytesAt(0x14010e, 6), '1a78a24235d0', 'ETimerPause same-state @0x14010e');
  assert.equal(g.bytesAt(0x1403fc, 20), '0a98d9f70afbdde9062382428b41b4bf00200120', 'ETimerDraw elapsed>=dur @0x1403fc');
  assert.equal(g.bytesAt(0x140206, 2), '0121', 'ETimerAllPause lane 1 @0x140206');
  assert.equal(g.bytesAt(0x14020e, 4), 'fff76bbf', 'ETimerPause(1,p) @0x14020e');
  assert.equal(g.bytesAt(0x1505ac, 4), 'eff723be', 'PauseAllEventTimer tail @0x1505ac');
  assert.equal(g.bytesAt(0x1511a4, 6), '01214ff47a62', 'Add3AllEventTimer ETimerAdd(1,4000) @0x1511a4');
  assert.equal(g.bytesAt(0x1511ae, 4), 'eff730b8', 'ETimerAdd(1,4000) @0x1511ae');
  assert.equal(g.bytesAt(0x17b9dc, 8), '4ff0ff33a4f86632', 'OnConstruct [0x266]=-1 @0x17b9dc');
  assert.equal(g.bytesAt(0x17f890, 4), 'aaf7c8fb', 'CollMenu CreateForm @0x17f890');
  assert.equal(g.bytesAt(0x17f894, 6), '002384f8f831', '[0x1f8]=0 @0x17f894');
  assert.equal(g.bytesAt(0x17b0cc, 6), '002380f86e32', 'CollMenuCB [0x26e]=0 @0x17b0cc');
  assert.equal(g.bytesAt(0x12ed5e, 6), '0cbf50210021', 'SetCommonType(2) open sound @0x12ed5e');
  assert.equal(g.bytesAt(0x12e40a, 4), '4b214c21', 'SelectYesNo type2 sounds 75/76 @0x12e40a');
  assert.equal(g.bytesAt(0x12e424, 4), '51215221', 'SelectYesNo type1 sounds 81/82 @0x12e424');
  assert.equal(g.bytesAt(0x12e452, 10), 'fff78fff214652f028fb', 'Subs SelectPopYesNo @0x12e452');
  assert.equal(g.bytesAt(0x12e46c, 10), 'fff782ff214650f09cfe', 'Inquiry SelectPopYesNo @0x12e46c');
  const dv = (extra) => Object.freeze({ ...createRoP5Inquiry({ failScripts: { c: 12, d: 13 } }), ...extra });
  // timer gates
  assert.equal(roP5InquiryTimerRuns(dv({ stage: 'answer' })), true);
  assert.equal(roP5InquiryTimerRuns(dv({ stage: 'answer', infoPaused: true })), false);
  assert.equal(roP5InquiryTimerRuns(dv({ stage: 'answer', timerHold: true })), false);
  for (const st of ['verdict', 'confirm', 'start']) assert.equal(roP5InquiryTimerRuns(dv({ stage: st })), false, st);
  assert.equal(roP5InquiryTimerShown(dv({ stage: 'answer' })), false, 'fresh: mainLoop false');
  assert.equal(roP5InquiryTimerShown(roP5InquiryTick(dv({ stage: 'answer' }))), true, 'after one tick mainLoop');
  assert.equal(roP5InquiryTimerShown(dv({ stage: 'closing', mainLoop: true })), false);
  // timeout: state 3 with d (failScripts.d = 13)
  let tv = roP5InquiryTick(dv({ stage: 'answer' })); // mainLoop true
  tv = roP5InquiryTick(tv, { timerExpired: true });
  assert.equal(tv.stage, 'closing');
  assert.equal(tv.closeScript, 13);
  assert.equal(tv.fx[0].kind, 'inq-timeout');
  tv = roP5InquiryTick(tv);
  assert.equal(tv.stage, 'done');
  assert.deepEqual(tv.fx, [{ type: 'inquiry-closed', fire: 13 }]);
  assert.equal(tv.closeScript, 13);
  // ignored while the timer panel is not shown (mainLoop false)
  const ig = roP5InquiryTick(dv({ stage: 'answer' }), { timerExpired: true });
  assert.equal(ig.stage, 'answer');
  // gauge cases on the state-2 verdict view (the shipped op153 site)
  const gv = (gauges) => Object.freeze({
    ...createRoP5Inquiry({ failScripts: { c: 12, d: 13 } }), stage: 'verdict', mainLoop: true, gauges: Object.freeze(gauges),
  });
  // a confirm-stage view never advances the gauge
  const cf = roP5InquiryDamage(Object.freeze({ ...gv([2, 10]), stage: 'confirm' }), 0, -4).view;
  assert.equal(roP5InquiryTick(cf).stage, 'confirm');
  // [p5-S06 mfix] A-03: native cell motions and lengths. SetEachGaugeMot builds
  // each cell on sprite set s16[SET_40+0xdc] = 201; CheckAndSetGaugeMot picks
  // the motion by mode/side; DrawGauge draws it with DrawSprite(..,1) = one
  // NextCut a frame and acts on the wrap (IsEnd): 0x19/0x1a end on 0x12,
  // 0x1b/0x1c are removed.
  assert.equal(g.bytesAt(0x17eba0, 8), 'd3f89430b3f9dc10', 'SetEachGaugeMot set = s16[[xls+0x94]+0xdc]');
  assert.equal(g.bytesAt(0x17eec4, 4), 'b3f8de30', 'mode 0 side 1 -> +0xde');
  assert.equal(g.bytesAt(0x17eeca, 4), 'b3f8e230', 'mode 0 side 0 -> +0xe2');
  assert.equal(g.bytesAt(0x17eed2, 4), 'b3f8e630', 'mode 2 side 1 -> +0xe6');
  assert.equal(g.bytesAt(0x17eed8, 4), 'b3f8ea30', 'mode 2 side 0 -> +0xea');
  assert.equal(g.bytesAt(0x17ef74, 2), '0120', 'DrawGauge DrawSprite loop arg 1');
  assert.equal(g.bytesAt(0x17ef80, 2), '0090', '... stored at [sp]');
  assert.equal(g.bytesAt(0x17ef86, 4), '02f0f1fa', 'bl DrawSprite @0x18156c');
  assert.equal(g.bytesAt(0x181578, 2), '0122', 'DrawSprite: loop -> advance 1');
  assert.equal(g.bytesAt(0x192aec, 4), 'fff743ff', 'cGameSprite::Draw -> NextCut @0x192976');
  assert.equal(g.bytesAt(0x1929f2, 10), '00230120e38063812075', 'NextCut wrap: cut 0, end flag 1');
  assert.equal(g.bytesAt(0x17ef8e, 4), '13f05afd', 'DrawGauge bl IsEnd @0x192a46');
  assert.equal(g.bytesAt(0x17ef98, 8), 'abf11903012b05d8', 'ended 0x19/0x1a ...');
  assert.equal(g.bytesAt(0x17efa6, 2), '1222', '... -> SetEachGaugeMot(cell, 0x12)');
  assert.equal(g.bytesAt(0x17efac, 10), 'abf11b0bbbf1010f09d8', 'ended 0x1b/0x1c ...');
  assert.equal(g.bytesAt(0x17efbc, 4), '4ff0ff32', '... -> SetEachGaugeMot(cell, -1)');
  const t40 = loadTables().sheets.SET_40.rows;
  const r40 = new DataView(t40.buffer, t40.byteOffset, t40.byteLength);
  assert.deepEqual([0xdc, 0xde, 0xe2, 0xe6, 0xea].map((o) => r40.getInt16(o, true)), [201, 0x1b, 0x1c, 0x19, 0x1a]);
  assert.equal(ROP5_INQUIRY_NATIVE.gaugeSpriteSet, r40.getInt16(0xdc, true));
  assert.deepEqual(ROP5_INQUIRY_NATIVE.gaugeMotion.heal, [r40.getInt16(0xe2, true), r40.getInt16(0xde, true)]);
  assert.deepEqual(ROP5_INQUIRY_NATIVE.gaugeMotion.damage, [r40.getInt16(0xea, true), r40.getInt16(0xe6, true)]);
  const spr = await import("../../../src/packs/rop5/render/sprite.js");
  const anim = await import("../../../src/packs/rop5/core/sprite-anim.js");
  const set201 = spr.parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_201.bin'))), 201, { allowTrailing: true });
  for (const m of [0x19, 0x1a, 0x1b, 0x1c]) {
    let st = anim.freshRoP5Anim(m);
    let n = 0;
    for (let w = false; !w && n < 100; n += 1) ({ state: st, wrapped: w } = anim.describeRoP5NextCut(set201.spriteDatas[m], st));
    assert.equal(ROP5_INQUIRY_NATIVE.gaugeMotionLen[m], n, `motion 0x${m.toString(16)} wraps on NextCut ${n}`);
  }
  // L empties: [2,10] damage(0,-4) -> cells 1, 0 (13 each) -> close d(13) on draw 26 (Unicorn)
  let lv = roP5InquiryDamage(gv([2, 10]), 0, -4).view;
  assert.equal(lv.gauges[0], 0);
  assert.equal(lv.gaugeMot.anim, 1);
  for (let i = 1; i <= 12; i += 1) lv = roP5InquiryTick(lv);
  assert.equal(lv.gaugeMot.anim, 1);
  lv = roP5InquiryTick(lv); // 13: cell 1 ends -> anim 0
  assert.equal(lv.gaugeCellMot[1], 0x12);
  assert.equal(lv.gaugeMot.anim, 0);
  for (let i = 14; i <= 25; i += 1) lv = roP5InquiryTick(lv);
  assert.equal(lv.stage, 'verdict');
  lv = roP5InquiryTick(lv); // 26: cell 0 ends -> cell 255 -> gauge check -> close d(13)
  assert.equal(lv.gaugeCellMot[0], 0x12);
  assert.equal(lv.stage, 'closing');
  assert.equal(lv.closeScript, 13);
  assert.equal(lv.fx[0].kind, 'inq-gauge-empty');
  lv = roP5InquiryTick(lv);
  assert.equal(lv.stage, 'done');
  assert.deepEqual(lv.fx, [{ type: 'inquiry-closed', fire: 13 }]);
  // R empties: [10,1] damage(1,-4) -> cell 10 (motion 0x19, 12) -> close c(12) on draw 12
  let rv = roP5InquiryDamage(gv([10, 1]), 1, -4).view;
  assert.equal(rv.gaugeMot.anim, 10);
  assert.equal(rv.gaugeMot.motion, 0x19);
  for (let i = 1; i <= 11; i += 1) rv = roP5InquiryTick(rv);
  assert.equal(rv.stage, 'verdict');
  rv = roP5InquiryTick(rv); // 12
  assert.equal(rv.stage, 'closing');
  assert.equal(rv.closeScript, 12);
  rv = roP5InquiryTick(rv);
  assert.equal(rv.stage, 'done');
  assert.deepEqual(rv.fx, [{ type: 'inquiry-closed', fire: 12 }]);
  // release frame of each shape (Unicorn draws: (1,-4) 48, (0,-4) 52, (1,-1) 12, (0,-1) 13, heal (1,+4) on [10,6] 32)
  const releaseAt = (view) => {
    let x = view;
    for (let i = 1; i <= 200; i += 1) {
      x = roP5InquiryTick(x);
      if (x.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveInquiryDamage')) return { tick: i, view: x };
    }
    return { tick: null, view: x };
  };
  let sr = releaseAt(roP5InquiryDamage(gv([10, 10]), 1, -4).view);
  assert.equal(sr.tick, 48, '[10,10] damage(1,-4): 4 cells x 12 NextCuts');
  for (let i = 16; i <= 19; i += 1) assert.equal(sr.view.gaugeCellMot[i], 0x12, `cell ${i} ends on 0x12`);
  assert.deepEqual([...sr.view.gauges], [10, 6]);
  assert.equal(releaseAt(roP5InquiryDamage(gv([10, 10]), 0, -4).view).tick, 52, 'side 0: 4 x 13');
  assert.equal(releaseAt(roP5InquiryDamage(gv([10, 10]), 1, -1).view).tick, 12);
  assert.equal(releaseAt(roP5InquiryDamage(gv([10, 10]), 0, -1).view).tick, 13);
  const hv = roP5InquiryDamage(sr.view, 1, 4).view; // heal: cells 16..19 play 0x1b (8 each)
  assert.equal(hv.gaugeMot.motion, 0x1b);
  assert.equal(hv.gaugeMot.anim, 16);
  const hr = releaseAt(hv);
  assert.equal(hr.tick, 32, 'heal (1,+4) on [10,6]: 4 x 8');
  for (let i = 16; i <= 19; i += 1) assert.equal(hr.view.gaugeCellMot[i], -1, `healed cell ${i} removed`);
  assert.deepEqual([...hr.view.gauges], [10, 10]);
  // SelectPopYesNo outside confirm
  assert.equal(roP5InquirySelectPopYesNo(gv([10, 10]), true).fx[0].kind, 'inq-popup-stale');
});

test('screens: the subs band gates clue taps like the native handler (P5-BC)', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5SubsView, roP5SubsReveal, roP5SubsRows, roP5SubsHit,
    roP5SubsActivate, roP5SubsDamage, roP5SubsTick, roP5SubsSetQuestion, roP5SubsSelectPopYesNo } = m;
  let v = createRoP5SubsView({ idx: 0, text: '자막', clueTexts: ['a', 'b', 'c', 'd', 'e'], clueAns: [0, 1, 0, 2, -1], doneScript: 4 });
  assert.equal(v.stage, 'intro');
  assert.equal(v.meter, 10); // [ev+0x182] armed 10 @0x149b9e
  let rows = roP5SubsRows(v, 960, 640);
  assert.equal(rows.filter((r) => r.kind === 'clue').length, 5, 'pnlClue_00..04 regs 7..11');
  // a clue tap before the answer stage refuses by name (gate s8[0x116]==4 @0x180a1c)
  let a = roP5SubsActivate(v, rows[0]);
  assert.equal(a.fx[0].type, 'refusal');
  assert.match(a.fx[0].reason, /rop5-subs-clue-out-of-stage/);
  v = roP5SubsReveal(v, 3); // s16[0x130]
  assert.equal(v.stage, 'answer');
  // a not-yet-shown clue refuses (@0x180a14-1a)
  a = roP5SubsActivate(v, roP5SubsHit(rows, ...(() => { const q = roP5SubsRows(v, 960, 640)[4]; return [q.rect.x + 2, q.rect.y + 2]; })()));
  assert.equal(a.fx[0].type, 'refusal');
  assert.match(a.fx[0].reason, /rop5-subs-clue-not-shown/);
  // question leg (op160 SetSubsQuestion @0x1493ac)
  v = roP5SubsSetQuestion(v, 1, '무슨 소리?', 0, 0, 0);
  assert.equal(v.question.text, '무슨 소리?');
  // tapping a shown clue -> [0x142] + state 5 + verdict timer 100 @0x1802c8
  rows = roP5SubsRows(v, 960, 640);
  const tap = roP5SubsActivate(v, roP5SubsHit(rows, rows[1].rect.x + 2, rows[1].rect.y + 2));
  v = tap.view;
  assert.equal(v.selected, 1);
  assert.equal(v.stage, 'highlight');
  assert.equal(v.verdictTimer, 100);
  assert.equal(tap.fx[0].ans, 1, 'answer value rides from SET_24 GetSpSubsAns @0x18d82b');
  // [p5-S06] P5-C26: 10 highlight frames -> state 6 (zoom)
  for (let i = 0; i < 9; i += 1) { v = roP5SubsTick(v); assert.equal(v.stage, 'highlight', `tick ${i}`); }
  v = roP5SubsTick(v);
  assert.equal(v.stage, 'zoom');
  assert.equal(v.fx[0].kind, 'subs-state6');
  // 10 zoom frames -> state 11 confirm (popup + sound 0x50)
  for (let i = 0; i < 9; i += 1) v = roP5SubsTick(v);
  v = roP5SubsTick(v);
  assert.equal(v.stage, 'confirm');
  assert.equal(v.subtitle.text, 'b');
  assert.equal(v.subtitle.element, 7);
  assert.deepEqual(v.fx.map((f) => f.type), ['popup', 'sound']);
  assert.deepEqual({ ...v.fx[0] }, { type: 'popup', popupType: 1, text: 'b', correct: null, flag: 0, element: 7 });
  assert.equal(v.fx[1].id, 0x50, 'SetCommonType(1) open sound @0x12ed5e');
  // NO -> back to state 4 answer (re-tap allowed)
  v = roP5SubsSelectPopYesNo(v, false).view;
  assert.equal(v.stage, 'answer');
  assert.equal(v.phase, null);
  // tap again, 20 ticks, then YES with no host answer -> film, unknown verdict
  rows = roP5SubsRows(v, 960, 640);
  v = roP5SubsActivate(v, roP5SubsHit(rows, rows[1].rect.x + 2, rows[1].rect.y + 2)).view;
  for (let i = 0; i < 20; i += 1) v = roP5SubsTick(v);
  assert.equal(v.stage, 'confirm');
  v = roP5SubsSelectPopYesNo(v, true).view;
  assert.equal(v.stage, 'film');
  assert.equal(v.correct, null);
  let fxSeen = [];
  for (let i = 0; i < 40; i += 1) {
    v = roP5SubsTick(v);
    fxSeen = fxSeen.concat(v.fx);
    if (v.done) break;
  }
  assert.equal(v.done, true);
  assert.ok(fxSeen.some((e) => e.kind === 'subs-verdict-unknown'));
  assert.ok(fxSeen.some((e) => e.verb === 'resolveSubs'));
  assert.equal(v.busy, false, '[ev+0x181] clears with the band (@0x149b82 leg)');
  // AddSubsDamage @0x140e0c: meter -= delta clamped 0..10, 8-frame shake
  const d0 = roP5SubsDamage(createRoP5SubsView({ idx: 0 }), 1);
  assert.equal(d0.meter, 9);
  assert.equal(d0.shake, 8);
  assert.equal(roP5SubsDamage(roP5SubsDamage(d0, 50), -99).meter, 10, 'clamps 0 on damage and 10 on heal @0x140e20-26');
});

test('screens: [p5-S04] op151 SetInquiryGauge marks the cell-preview range (SetGaugeMot op==1)', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5Inquiry, roP5InquiryGaugePreview, ROP5_INQUIRY_NATIVE } = m;
  const v = createRoP5Inquiry({});
  assert.deepEqual(v.gauges, [10, 10]);
  assert.equal(v.gaugeCellMot.length, 20, '10 left cells + 10 right cells');
  assert.ok(v.gaugeCellMot.every((c) => c === null));
  // SetGaugeMot(0,1,4) @0x17f014: start = max(0, 10-4) = 6, n = min(4,10) = 4
  const p = roP5InquiryGaugePreview(v, 4);
  assert.deepEqual(p.gauges, [10, 10], 'the stored gauge [+0x27e] is NEVER written by op==1');
  for (let i = 0; i < 20; i += 1) {
    assert.equal(p.gaugeCellMot[i], i >= 6 && i <= 9 ? 0x13 : null, `cell ${i}`);
  }
  // gauge 3, v 4 -> start 0, n 3 -> cells 0..2
  const v3 = roP5InquiryGaugePreview({ ...v, gauges: Object.freeze([3, 10]) }, 4);
  for (let i = 0; i < 20; i += 1) {
    assert.equal(v3.gaugeCellMot[i], i <= 2 ? 0x13 : null, `cell ${i}`);
  }
  // v <= 0 or gauge 0 -> n <= 0 -> no cells
  assert.ok(roP5InquiryGaugePreview(v, 0).gaugeCellMot.every((c) => c === null));
  assert.ok(roP5InquiryGaugePreview(v, -4).gaugeCellMot.every((c) => c === null));
  assert.ok(roP5InquiryGaugePreview({ ...v, gauges: Object.freeze([0, 10]) }, 4).gaugeCellMot.every((c) => c === null));
  // the RIGHT gauge cells (10..19) are never touched by a side-0 call
  assert.ok(roP5InquiryGaugePreview(v, 4).gaugeCellMot.slice(10).every((c) => c === null));
  assert.equal(ROP5_INQUIRY_NATIVE.gaugePreviewMot, 0x13);
});

test('screens: [p5-S04] op161 byte-exact AddSubsDamage + op162 end-success closes', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5SubsView, roP5SubsDamage, roP5SubsSetEndSucMot, roP5SubsTick,
    roP5SubsRows, roP5SubsActivate } = m;
  const base = createRoP5SubsView({ idx: 0, text: 'T', clueTexts: ['a', 'b', 'c', 'd', 'e'], clueAns: [0, 0, 0, 0, 0] });
  assert.equal(base.meter, 10);
  // AddSubsDamage @0x140e0c: sxtb(uxtb(meter - s16(d))) clamped 0..10
  assert.equal(roP5SubsDamage(base, 2).meter, 8);
  assert.equal(roP5SubsDamage(base, -200).meter, 0, 's8(210) < 0 -> 0 (the old JS clamp gave 10)');
  assert.equal(roP5SubsDamage(base, 300).meter, 0, 's8(222) < 0 -> 0');
  assert.equal(roP5SubsDamage({ ...base, meter: 8 }, -5).meter, 10, '8-(-5)=13 -> >10 -> 10');
  // [p5-S06] P5-C26 op162(1): SetEndSucMot @0x180454 -> state 12 change-mot
  // ([0xf8] fresh) -> loop; the player's AllTouch starts the [0xfc] outro; its
  // end runs CloseSubs(-1) @0x180c2a (no done-script).
  let v = roP5SubsSetEndSucMot({ ...base, stage: 'verdict' });
  assert.equal(v.stage, 'end-success');
  assert.equal(v.phase, 'mot');
  assert.equal(v.fresh, true);
  v = roP5SubsTick(v); // fresh cleared, still mot
  assert.equal(v.phase, 'mot');
  v = roP5SubsTick(v); // [0xf8] end -> loop
  assert.equal(v.phase, 'loop');
  const loopRows = roP5SubsRows(v, 960, 640);
  assert.equal(loopRows.length, 1);
  assert.equal(loopRows[0].panel, 'pnlAllTouch');
  v = roP5SubsActivate(v, loopRows[0]).view; // [0xfc] out
  assert.equal(v.phase, 'out');
  v = roP5SubsTick(v);
  assert.equal(v.stage, 'closed');
  assert.equal(v.done, true);
  assert.equal(v.busy, false);
  assert.ok(v.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveSubs' && f.close === true));
  assert.ok(!v.fx.some((f) => f.type === 'run-event-script'), 'no done-script on the end-success leg');
});

test('screens: [p5-S04] op164 ContinueInsight re-arms the view at cursor 0 with new columns', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5InsightView, roP5InsightContinue } = m;
  const v = createRoP5InsightView({ text: 'X', candles: 3, left: ['a', 'b', 'c'], right: ['d', 'e', 'f'] });
  const n = roP5InsightContinue(v, { text: null, candles: 5, left: ['p', 'q'], right: ['r'] });
  assert.equal(n.stage, 'intro', '[p5-S06] ContinueInsight -> SetInsightState(1) @0x148de0');
  assert.equal(n.fresh, true, 'the op164 event starts the [0x16c] intro motion');
  assert.equal(n.text, null, 'SetInsight clears [form+0x39c] @0x17cdfc');
  assert.deepEqual([n.leftCursor, n.rightCursor], [0, 0]);
  assert.equal(n.candles, 5, 'candles ride from [ev+0x185] @0x148e1c');
  assert.deepEqual([...n.left], ['p', 'q']);
  assert.deepEqual([...n.right], ['r']);
  assert.equal(n.done, false);
  assert.equal(n.verdict, null, '[0x3ac] fresh');
  assert.equal(n.phase, null);
  assert.equal(n.countdown, 0, '[0x38c] fresh');
  // [p5-S05] the op164 c/d scripts and the a/b solution keys are adopted
  assert.deepEqual([...roP5InsightContinue(v, { scripts: [446, 447], solution: [0, 1] }).scripts], [446, 447]);
  assert.deepEqual([...roP5InsightContinue(v, { scripts: [446, 447], solution: [0, 1] }).solution], [0, 1]);
  // a model without candles keeps the view's own lane
  assert.equal(roP5InsightContinue(v, {}).candles, 3);
});

test('screens: [p5-S05] P5-C03 subs fire legs — correct -> [0x136]=b (film @0x180962), wrong -> [0x138]=c (ProcSubs @0x18043a, meter gate)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5SubsView, roP5SubsSetQuestion, roP5SubsReveal, roP5SubsActivate,
    roP5SubsRows, roP5SubsHit, roP5SubsTick, roP5SubsVerbs, roP5SubsSelectPopYesNo } = m;
  // Native pins (re-read this session):
  assert.equal(g.bytesAt(0x1493cc, 18), 'bdf92030294622460093bdf9243001933346', 'SetSubsQuestion passes c,d on the stack @0x1493cc');
  assert.equal(g.bytesAt(0x180472, 4), 'ddf830a0', 'sl = [sp+0x30] = c @0x180472');
  assert.equal(g.bytesAt(0x18047e, 4), 'bdf934b0', 'fp = [sp+0x34] = d @0x18047e');
  assert.equal(g.bytesAt(0x180540, 4), 'a4f83691', 'strh sb -> [0x136] = b @0x180540');
  assert.equal(g.bytesAt(0x18054e, 4), 'a4f838a1', 'strh sl -> [0x138] = c @0x18054e');
  assert.equal(g.bytesAt(0x180552, 4), 'a4f832b1', 'strh fp -> [0x132] = d @0x180552');
  assert.equal(g.bytesAt(0x18095a, 12), 'b4f9361118683346d0f79ffa', 'film end: ldrsh [0x136] + RunEventScript @0x18095a');
  assert.equal(g.bytesAt(0x180404, 10), '93f98231002b04dc0d21', 'ProcSubs: ldrsb [0x182]; cmp #0; bgt @0x180404');
  assert.equal(g.bytesAt(0x180432, 12), 'b5f9381118682346d0f733fd', 'ProcSubs: ldrsh [0x138] + RunEventScript @0x180432');
  assert.equal(g.bytesAt(0x180310, 12), 'b4f93211f3581868c0f778fd', 'S9 AddSubsDamage([0x132]) @0x180310');
  assert.equal(m.ROP5_SUBS_NATIVE.filmFire, 0x180962);
  assert.equal(m.ROP5_SUBS_NATIVE.chainFire, 0x18043a);
  assert.equal(m.ROP5_SUBS_NATIVE.meterGate, 0x180404);
  // [p5-S06] P5-C26 state chain / confirm / fail pins.
  assert.equal(g.bytesAt(0x1801dc, 30), 'dfe813f00d003500e9005b006e0078008200820097009f00a300ca00ca00', 'SetSubsState tbh @0x1801dc');
  assert.equal(g.bytesAt(0x180a14, 26), 'b0f930318b4209dd90f91631042b05d1a0f8421101220521fff7', 'PressEachClue gate @0x180a14');
  assert.equal(g.bytesAt(0x1802c8, 6), '6423a4f82831', 'state 5 [0x128]=100 @0x1802c8');
  assert.equal(g.bytesAt(0x1806fe, 16), 'b0f828610a3e36b2a0f82861002e03dc', 'state 5 -10/frame -> state 6 @0x1806fe');
  assert.equal(g.bytesAt(0x1802dc, 6), '0021a4f82a11', 'state 6 [0x12a]=0 @0x1802dc');
  assert.equal(g.bytesAt(0x1808d8, 24), 'b4f82a310b2120465b199bb2a4f82a311bb2092b3fdd3be0', 'state 6 ++ -> state 11 @0x1808d8');
  assert.equal(g.bytesAt(0x1802f0, 8), '6423072d84f82631', 'state 7/8 [0x126]=100 @0x1802f0');
  assert.equal(g.bytesAt(0x180922, 16), '94f826310a3bdbb284f8263118061dd5', 'state 7/8 -10/frame @0x180922');
  assert.equal(g.bytesAt(0x18093e, 8), '31463246fff78cfa', 'state 7 end ChangeMotSpr(0,0) @0x18093e');
  assert.equal(g.bytesAt(0x180936, 2), '0921', 'state 8 -> SetSubsState(9,1) @0x180936');
  assert.equal(g.bytesAt(0x18096a, 4), 'fff703fc', 'state 8 -> SetSubsState(9) call @0x18096a');
  assert.equal(g.bytesAt(0x180326, 12), '274b0121f3581868d1f7dbfa', 'state 11 ShowCommonPopup(1) @0x180326');
  assert.equal(g.bytesAt(0x180aac, 24), '08b50a46a9b1b0f93a21b0f942319a4202d1072101220de0', 'Subs SelectPopYesNo @0x180aac');
  assert.equal(g.bytesAt(0x180ac4, 8), '08210122fff754fb', 'YES wrong -> SetSubsState(8,1) @0x180ac4');
  assert.equal(g.bytesAt(0x180acc, 4), '064b5421', 'wrong verdict sound 0x54 @0x180acc');
  assert.equal(g.bytesAt(0x180ade, 2), '0421', 'NO -> SetSubsState(4,0) @0x180ade');
  assert.equal(g.bytesAt(0x18040c, 8), '0d210122fff7b0fe', 'meter<=0 -> SetSubsState(13,1) @0x18040c');
  assert.equal(g.bytesAt(0x18039c, 2), '7021', 'state 13 sound 0x70 @0x18039c');
  assert.equal(g.bytesAt(0x1803a6, 6), 'd4f804210621', 'state 13 ChangeMotSpr(6,[0x104]) @0x1803a6');
  assert.equal(g.bytesAt(0x180072, 20), 'd4f800315b691a0417d420460621d4f8082108e0', 'AllTouch state 13 -> [0x108] @0x180072');
  assert.equal(g.bytesAt(0x180086, 20), 'd4f8f4305b691b040dd4d4f8fc2005212046fff7', 'AllTouch state 12 -> [0xfc] @0x180086');
  assert.equal(g.bytesAt(0x180bd8, 8), '20460621d4f80021', '[0x104] end -> (6,[0x100]) @0x180bd8');
  assert.equal(g.bytesAt(0x180bf2, 10), '04bfb4f91c11204619d0', '[0x108] end -> CloseSubs([0x11c]) @0x180bf2');
  assert.equal(g.bytesAt(0x180c0e, 8), '20460521d4f8f420', '[0xf8] end -> (5,[0xf4]) @0x180c0e');
  assert.equal(g.bytesAt(0x180c2a, 10), '20464ff0ff31fff75cff', '[0xfc] end -> CloseSubs(-1) @0x180c2a');
  assert.equal(g.bytesAt(0x180aec, 14), '13b50c4601211ff09ffd631c09d0', 'CloseSubs SetDead + RunEventScript @0x180aec');
  assert.equal(g.bytesAt(0x18016a, 4), 'a0f81c31', 'StartSubs [0x11c]=n @0x18016a');
  const base = { idx: 0, clueTexts: ['a', 'b', 'c', 'd', 'e'], clueAns: [0, 1, 0, 0, 0], answer: 1 };
  let v = roP5SubsSetQuestion(createRoP5SubsView(base), 0, 'Q', 385, 386, 2);
  assert.equal(v.filmScript, 385, '[0x136] = op160 b');
  assert.equal(v.doneScript, 386, '[0x138] = op160 c');
  assert.equal(v.damage, 2, '[0x132] = op160 d');
  assert.equal(v.doneScriptFired, false);
  // [p5-S06] clue -> state 5 (10f) -> state 6 (10f) -> state 11 confirm -> YES
  // -> film (11f) -> damage (8f) -> release / fail.
  const drive = (view, idx, yes) => {
    let dv = roP5SubsReveal(view, 5);
    const rr = roP5SubsRows(dv, 960, 640);
    dv = roP5SubsActivate(dv, roP5SubsHit(rr, rr[idx].rect.x + 2, rr[idx].rect.y + 2)).view;
    let ticks = 0;
    for (; ticks < 40 && dv.stage !== 'confirm'; ticks += 1) dv = roP5SubsTick(dv);
    assert.equal(ticks, 20, 'clue -> highlight 10 + zoom 10');
    const r = roP5SubsSelectPopYesNo(dv, yes);
    dv = r.view;
    const fx = [...r.fx];
    const at = new Map(r.fx.map((e) => [e, 0])); // effect -> tick index after the popup answer (0 = the answer itself)
    const views = [dv];
    for (let i = 0; i < 80 && !(dv.done || dv.stage === 'fail' || dv.stage === 'closed'); i += 1) {
      dv = roP5SubsTick(dv);
      views.push(dv);
      for (const e of roP5SubsVerbs(dv)) { fx.push(e); at.set(e, i + 1); }
    }
    return { view: dv, fx, at, views };
  };
  // correct (clue 1, answer 1): film 385 on the 11th film tick, before resolveSubs.
  const c = drive(v, 1, true);
  assert.equal(c.view.done, true);
  const cfires = c.fx.filter((e) => e.type === 'run-event-script');
  assert.equal(cfires.length, 1, 'exactly one fire');
  assert.equal(cfires[0].id, 385);
  assert.equal(cfires[0].lane, 0x136);
  assert.equal(cfires[0].via, '_pnlFilm__OnDraw @0x18095a -> RunEventScript @0x180962');
  // [p5-S06] the u8 [0x126] film countdown 100 -10/frame turns bit 7 on the
  // 11th draw (0 - 10 = 0xf6 @0x180922-30) -> the state-7 fire @0x180962.
  assert.equal(c.at.get(cfires[0]), 11, 'the film fire lands on the 11th film tick');
  assert.deepEqual(c.views.slice(1, 11).map((x) => x.stage), Array(10).fill('film'), 'ten film frames before the end');
  assert.deepEqual(c.views.slice(1, 11).map((x) => x.film), [90, 80, 70, 60, 50, 40, 30, 20, 10, 0]);
  assert.ok(!c.fx.some((e) => e.type === 'subs-meter'), 'correct -> no damage');
  assert.ok(c.fx.some((e) => e.type === 'vm-verb' && e.verb === 'resolveSubs'));
  assert.ok(c.fx.indexOf(cfires[0]) < c.fx.findIndex((e) => e.type === 'vm-verb' && e.verb === 'resolveSubs'), 'fire before release');
  assert.equal(c.view.doneScriptFired, true);
  assert.ok(!c.fx.some((e) => e.type === 'sound'), 'a correct YES plays no subs sound (@0x180abe-c2 -> state 7)');
  assert.equal(roP5SubsVerbs(roP5SubsTick(c.view)).filter((e) => e.type === 'run-event-script').length, 0, 'no double-fire');
  // wrong (clue 0, answer 1): YES sound 84, damage meter 8, then 386 on the 8th poll
  const w = drive(v, 0, true);
  assert.ok(w.fx.some((e) => e.type === 'sound' && e.id === 84), 'wrong verdict sound 0x54 @0x180acc');
  assert.equal(w.at.get(w.fx.find((e) => e.type === 'sound' && e.id === 84)), 0, 'the 0x54 rides the YES itself (SelectPopYesNo tail)');
  assert.deepEqual(w.fx.filter((e) => e.type === 'subs-meter').map((e) => e.meter), [8]);
  assert.equal(w.at.get(w.fx.find((e) => e.type === 'subs-meter')), 11, 'the state-8 film end enters S9 on the 11th tick');
  assert.equal(w.views[11].stage, 'damage');
  assert.equal(w.views[11].shake, 8, 'S9 AddSubsDamage arms [ev+0x183]=8');
  assert.equal(w.view.done, true);
  const wfires = w.fx.filter((e) => e.type === 'run-event-script');
  assert.equal(wfires.length, 1);
  assert.equal(wfires[0].id, 386);
  assert.equal(wfires[0].lane, 0x138);
  assert.equal(w.at.get(wfires[0]), 11 + 8, 'ProcSubsDamage counts 8 polls, then ProcSubs fires [0x138] @0x180432');
  assert.deepEqual(w.views.slice(12, 19).map((x) => x.stage), Array(7).fill('damage'), 'the park holds through polls 1..7');
  // wrong at meter 3 -> meter 1 -> fire 386
  const a2 = drive({ ...v, meter: 3 }, 0, true);
  assert.deepEqual(a2.fx.filter((e) => e.type === 'run-event-script').map((e) => e.id), [386], 'post-damage meter 1 > 0 fires c');
  assert.equal(a2.view.meter, 1, 'the view carries the damaged meter');
  assert.deepEqual(a2.fx.filter((e) => e.type === 'subs-meter').map((e) => e.meter), [1]);
  // wrong at meter 2 -> meter 0 -> stage 13 fail, no fire, sound 112
  const z = drive({ ...v, meter: 2, n: 384 }, 0, true);
  assert.equal(z.view.stage, 'fail');
  assert.equal(z.view.phase, 'mot');
  assert.equal(z.fx.filter((e) => e.type === 'run-event-script').length, 0);
  assert.deepEqual(z.fx.filter((e) => e.type === 'subs-meter').map((e) => e.meter), [0]);
  assert.ok(z.fx.some((e) => e.type === 'sound' && e.id === 112), 'fail sound 0x70 @0x18039c');
  assert.ok(z.fx.some((e) => e.type === 'note' && e.kind === 'subs-state13'));
  assert.equal(z.at.get(z.fx.find((e) => e.type === 'sound' && e.id === 112)), 11 + 8,
    'the meter-0 gate @0x180404-0c runs on the same 8th poll that would fire c');
  assert.equal(z.views.length, 11 + 8 + 1, 'S13 entered on the 19th tick after YES');
  // tick -> loop; rows = [AllTouch reg 34]; tap -> out; tick -> closed + CloseSubs(384)
  let fv = roP5SubsTick(z.view);
  assert.equal(fv.stage, 'fail');
  assert.equal(fv.phase, 'loop');
  const loopRows = roP5SubsRows(fv, 960, 640);
  assert.equal(loopRows.length, 1);
  assert.equal(loopRows[0].panel, 'pnlAllTouch');
  assert.equal(loopRows[0].reg, 34);
  fv = roP5SubsActivate(fv, loopRows[0]).view;
  assert.equal(fv.phase, 'out');
  fv = roP5SubsTick(fv);
  assert.equal(fv.stage, 'closed');
  assert.deepEqual(fv.fx, [
    { type: 'vm-verb', verb: 'resolveSubs', close: true },
    { type: 'run-event-script', id: 384, lane: 0x11c, via: 'OnSpriteEnd [0x108] @0x180bf2 -> CloseSubs(n) @0x180aec -> RunEventScript @0x180b0a' },
  ]);
  // the same with n = -1 -> only the vm-verb
  let m1 = drive({ ...v, meter: 2, n: -1 }, 0, true);
  m1 = roP5SubsTick(m1.view); // loop
  m1 = roP5SubsActivate(m1, roP5SubsRows(m1, 960, 640)[0]).view;
  m1 = roP5SubsTick(m1);
  assert.equal(m1.stage, 'closed');
  assert.equal(m1.fx.filter((e) => e.type === 'run-event-script').length, 0, 'n = -1 skips the fire');
  assert.ok(m1.fx.some((e) => e.type === 'vm-verb' && e.verb === 'resolveSubs' && e.close === true));
  // NO -> back to answer, no fire
  const n = drive(v, 0, false);
  assert.equal(n.view.stage, 'answer');
  assert.equal(n.fx.filter((e) => e.type === 'run-event-script').length, 0);
  // no question (no SetQuestion) -> no fire
  const nq = drive(createRoP5SubsView(base), 1, true);
  assert.equal(nq.fx.filter((e) => e.type === 'run-event-script').length, 0);
  // -1 lanes are emitted as-is (the host runEventScript skips -1 @0x150ef6)
  const mc = drive(roP5SubsSetQuestion(createRoP5SubsView(base), 0, 'Q', -1, -1, 2), 1, true);
  assert.deepEqual(mc.fx.filter((e) => e.type === 'run-event-script').map((e) => e.id), [-1]);
});

test('screens: [p5-EC] op132 arg labels corrected — mapIdx is the CURRENT MAP, not u32@8', async () => {
  const op = await import("../../../src/packs/rop5/core/opcodes.js");
  const r = op.ROP5_OPCODES[132];
  assert.equal(r.n, 'SetSwitchMapBackScpIdx');
  assert.match(r.h, /mapIdx|CURRENT MAP/i, 'the label names the map index source');
  assert.match(r.h, /0x111de0/, 'cite: the map index is read at @0x111de0 (game-state +0x14)');
  assert.match(r.h, /NOT a command operand/i, 'u32@8 is a selector, NOT the map index');
  assert.match(r.h, /0x111dc6/, 'cite: the selector cmp @0x111dc6 (u32@8==0 -> -1)');
});

test('screens: the insight view moves columns and answers yes/no (P5-BC)', async () => {
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5InsightView, roP5InsightRows, roP5InsightActivate, rop5InsightTick } = m;
  let v = createRoP5InsightView({ left: ['l1', 'l2', 'l3'], right: ['r1', 'r2'], candles: 7, text: '직감' });
  assert.equal(v.stage, 'select');
  let rows = roP5InsightRows(v, 960, 640);
  // [p5-S06] P5-C27: the 9 S2 select rows (YES/NO are NOT select rows —
  // S2 hides groups 0x19/0x1a @0x17d278).
  assert.deepEqual(rows.map((r) => r.panel), ['pnlLUpBut', 'pnlLDownBut', 'pnlRUpBut', 'pnlRDownBut', 'pnlLeftTouch', 'pnlRightTouch', 'pnlPlusBut', 'pnlInsightBut', 'pnlInfoBut']);
  let r = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlLDownBut'));
  v = r.view;
  assert.equal(v.leftCursor, 1);
  assert.deepEqual(r.fx.map((f) => f.type), ['sound', 'note']);
  assert.equal(r.fx[0].id, 87, 'PressUpDown sound 87 @0x17dde6');
  assert.equal(v.lock, 3);
  // the 3-frame lockout blocks the immediate RDown (no sound)
  r = roP5InsightActivate(v, { panel: 'pnlRDownBut' });
  v = r.view;
  assert.equal(v.rightCursor, 0);
  assert.deepEqual(r.fx.map((f) => f.type), ['note']);
  assert.equal(r.fx[0].kind, 'insight-updown-locked');
  // three ticks release the lock; nudge = ProcAnsPanel's slide @0x17d884-c6
  v = rop5InsightTick(v);
  assert.equal(v.lock, 2);
  assert.deepEqual(v.nudge, { side: 'L', px: -4 });
  v = rop5InsightTick(v);
  assert.equal(v.lock, 1);
  assert.deepEqual(v.nudge, { side: 'L', px: -2 });
  v = rop5InsightTick(v);
  assert.equal(v.lock, 0);
  assert.equal(v.nudge, null);
  // right column: down -> 1, down -> wraps 0, up -> wraps 1
  v = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlRDownBut')).view;
  assert.equal(v.rightCursor, 1);
  for (let i = 0; i < 3; i += 1) v = rop5InsightTick(v);
  v = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlRDownBut')).view;
  assert.equal(v.rightCursor, 0, 'RDown wraps at the bottom');
  for (let i = 0; i < 3; i += 1) v = rop5InsightTick(v);
  v = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlRUpBut')).view;
  assert.equal(v.rightCursor, 1, 'RUp wraps to the last');
  // left column: LUp at 1 -> 0, then LUp wraps to n-1
  for (let i = 0; i < 3; i += 1) v = rop5InsightTick(v);
  v = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlLUpBut')).view;
  assert.equal(v.leftCursor, 0);
  for (let i = 0; i < 3; i += 1) v = rop5InsightTick(v);
  v = roP5InsightActivate(v, rows.find((x) => x.panel === 'pnlLUpBut')).view;
  assert.equal(v.leftCursor, 2, 'LUp wraps 0 -> n-1');
  // YES is no longer a select row: pressing it in select is inert
  assert.equal(roP5InsightActivate(v, { panel: 'pnlYesBut' }).fx[0].kind, 'insight-yesno-inert:select');
  // Plus -> S3 confirm (local leg, sound 89)
  const plus = roP5InsightActivate(v, { panel: 'pnlPlusBut' });
  v = plus.view;
  assert.equal(v.stage, 'confirm');
  assert.equal(v.phase, 'in');
  assert.deepEqual(plus.fx.map((f) => f.id), [89, undefined]);
  assert.deepEqual(roP5InsightRows(v, 960, 640), [], 'the YES/NO intros still play');
  v = rop5InsightTick(v);
  assert.equal(v.phase, null);
  assert.deepEqual(roP5InsightRows(v, 960, 640).map((x) => x.panel), ['pnlYesBut', 'pnlNoBut']);
  // a cursor press in confirm is inert (isPressableUpDown S2-only @0x17d978)
  assert.equal(roP5InsightActivate(v, { panel: 'pnlLDownBut' }).fx[0].kind, 'insight-updown-inert:confirm');
  // NO -> back to S2 select (replaying the Insight intro), sound 92 (IS-03)
  const no = roP5InsightActivate(v, { panel: 'pnlNoBut' });
  v = no.view;
  assert.equal(v.stage, 'select');
  assert.equal(v.phase, 'in');
  assert.equal(no.fx[0].id, 92);
  assert.ok(!roP5InsightRows(v, 960, 640).some((x) => x.panel === 'pnlInsightBut'), 'the 0x1b intro hides Insight');
  v = rop5InsightTick(v);
  assert.ok(roP5InsightRows(v, 960, 640).some((x) => x.panel === 'pnlInsightBut'));
  // Insight -> S3 confirm (sound 90)
  const ins = roP5InsightActivate(v, { panel: 'pnlInsightBut' });
  assert.equal(ins.view.stage, 'confirm');
  assert.deepEqual(ins.fx.map((f) => f.id), [90, undefined]);
  // intuition surfaces the offline notice [P5-G09]
  const intuFx = roP5InsightActivate(v, { panel: 'pnlIntuButL' }).fx[0];
  assert.equal(intuFx.type, 'offline-notice');
  assert.equal(intuFx.panel, 'pnlIntuButL');
});

test('screens: [p5-S05] P5-C04 insight verdict machine — both-cursor compare, candles, retry, sounds, S7 fire', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5InsightView, roP5InsightRows, roP5InsightActivate, rop5InsightTick,
    roP5InsightAnswerKey, roP5InsightVerdict, ROP5_INSIGHT_NATIVE } = m;
  // Native pins (all re-read this session):
  assert.equal(g.bytesAt(0x17d900, 26), 'd0f8a833d0f8a423d11a4b4243eb0103042180f8ac33fff73bbb', 'PressInsightYes word compare @0x17d900');
  assert.equal(g.bytesAt(0x17d940, 4), 'fff7deff', 'YES release bl PressInsightYes @0x17d940');
  assert.equal(g.bytesAt(0x17d946, 2), '5b21', 'YES sound 91 @0x17d946');
  assert.equal(g.bytesAt(0x17d352, 2), '5e21', 'S4 sound 94 @0x17d352');
  assert.equal(g.bytesAt(0x17d39e, 4), '40f27121', 'SetSwitchEvent movw r1,#625 @0x17d39e');
  assert.equal(g.bytesAt(0x17d3a8, 4), '9cf746fe', 'SetSwitchEvent call @0x17d3a8');
  assert.equal(g.bytesAt(0x17d406, 2), '5d21', 'S5 candle sound 93 @0x17d406');
  assert.equal(g.bytesAt(0x17d40e, 4), '0b220321', 'S6 [0x38c]=11 @0x17d40e');
  assert.equal(g.bytesAt(0x17d412, 4), 'a4f88c23', 'strh r2,[r4,#0x38c] @0x17d412');
  assert.equal(g.bytesAt(0x17d598, 2), '6121', 'S6 sound 97 @0x17d598');
  assert.equal(g.bytesAt(0x17d5b2, 4), '83f88521', 'S7 candle writeback [ev+0x185] @0x17d5b2');
  assert.equal(g.bytesAt(0x17d5cc, 4), 'c3f758fc', 'S7 bl ExitInsight @0x17d5cc');
  assert.equal(g.bytesAt(0x17d6b4, 14), 'b4f9bc3306212046002bc8bf0221', 'DrawCandle: candles>0 -> S2 else S6 @0x17d6b4');
  assert.equal(g.bytesAt(0x17c9ca, 16), 'd4f81c335b6919040bd4d4f824231f21', 'S4 AllTouch tap arm @0x17c9ca');
  assert.equal(g.bytesAt(0x17e34e, 2), '5f21', 'wait-tap sound 95 @0x17e34e');
  assert.equal(g.bytesAt(0x17e394, 2), '6021', 'mot2 sound 96 @0x17e394');
  assert.equal(g.bytesAt(0x17e3f2, 2), '0521', '[0x330] end -> S5 @0x17e3f2');
  assert.equal(g.bytesAt(0x17e3dc, 2), '0621', '[0x324] end -> S6 @0x17e3dc');
  assert.equal(g.bytesAt(0x17d614, 2), '0221', 'NO SetInsightState(2) @0x17d614');
  assert.equal(g.bytesAt(0x17d61c, 2), '5c21', 'NO sound 92 @0x17d61c');
  assert.equal(g.bytesAt(0x17cde8, 4), 'c0f89433', 'SetInsight [0x394]=d @0x17cde8');
  assert.equal(g.bytesAt(0x17cdf6, 4), 'c0f89833', 'SetInsight [0x398]=e @0x17cdf6');
  assert.equal(g.bytesAt(0x140e88, 16), '002280f8842100921868134610f006f8', 'ExitInsight [0x184]=0 then RunEventScript @0x140e88');
  assert.equal(g.bytesAt(0x17ca8c, 14), '00b2002804db0136012808bfafb2', 'GetExcelDataCnt m>=0 count / m==1 answer @0x17ca8c');
  assert.equal(g.bytesAt(0x148e82, 14), '731c0c9b2046394608bf95f98561', 'StartInsight c==-1 -> ldrsb [ev+0x185] @0x148e82');
  assert.equal(g.bytesAt(0x19c376, 12), '09b19b6c00e05b6c4ff40041', 'Show(bool) toggles flag 0x8000 @0x19c376');
  assert.equal(ROP5_INSIGHT_NATIVE.exitInsight, 0x140e80);
  assert.equal(ROP5_INSIGHT_NATIVE.wrongSwitch, 625);
  assert.equal(ROP5_INSIGHT_NATIVE.outroFrames, 11);
  assert.equal(ROP5_INSIGHT_NATIVE.allTouchReg, 178);
  assert.deepEqual(ROP5_INSIGHT_NATIVE.sounds, {
    yes: 91, no: 92, candle: 93, verdict: 94, correct: 95, wrong: 96, outro: 97, move: 87, plus: 89, insight: 90, intro: 86,
  });
  // [p5-S05] A-05: GetSpInsightRightIdx loads `ldrb` but its SHARED return
  // sign-extends (sxtb @0x18d722), and GetExcelDataCnt @0x17ca8c counts ONLY
  // sxth(m) >= 0. The APK-matching SET_23 rows give native counts 3/3/4/4/5.
  assert.equal(g.bytesAt(0x18d722, 4), '40b270bd', 'GetSpInsightRightIdx shared return sxtb r0,r0; pop @0x18d722');
  const t = loadTables();
  for (const [row, count, sol] of [[0, 3, 2], [1, 3, 1], [6, 4, 2], [7, 4, 0], [8, 4, 3], [14, 5, 4], [25, 5, 4]]) {
    const k = roP5InsightAnswerKey(t, row);
    assert.equal(k.count, count, `row ${row} count`);
    assert.equal(k.solution, sol, `row ${row} answer col`);
  }
  assert.deepEqual(roP5InsightAnswerKey(t, 99), { count: 0, solution: 0xffff });
  // [p5-S06] P5-C27: YES is reachable only in S3 (stage confirm, phase null).
  const mk = (extra = {}) => ({
    ...createRoP5InsightView({
      left: ['a', 'b', 'c'], right: ['d', 'e', 'f'], candles: 2, scripts: [440, 441], solution: [2, 1],
    }),
    stage: 'confirm', phase: null, ...extra,
  });
  // wrong YES at (0,0)
  const wv = mk();
  assert.equal(roP5InsightVerdict(wv), false);
  const wy = roP5InsightActivate(wv, { panel: 'pnlYesBut' });
  assert.deepEqual(wy.fx.map((f) => f.type), ['sound', 'vm-verb', 'sound', 'note']);
  assert.deepEqual([wy.fx[0].id, wy.fx[2].id], [94, 91]);
  assert.deepEqual(wy.fx[1].args, [625, 1]);
  assert.equal(wy.view.stage, 'verdict');
  assert.equal(wy.view.verdict, false);
  let x = wy.view;
  x = rop5InsightTick(x);
  assert.equal(x.phase, 'mot2');
  assert.deepEqual(x.fx.map((f) => f.id), [96]);
  x = rop5InsightTick(x);
  assert.equal(x.stage, 'candle');
  assert.equal(x.candles, 1);
  assert.deepEqual(x.fx.map((f) => f.id), [93]);
  x = rop5InsightTick(x);
  assert.equal(x.stage, 'select');
  assert.equal(x.phase, 'in', 'the S2 re-entry replays the Insight intro');
  assert.equal(x.fx.length, 0);
  // rows in a verdict (not wait-tap) are [] and YES is inert
  const vv = rop5InsightTick(roP5InsightActivate(wv, { panel: 'pnlYesBut' }).view); // phase mot2, stage verdict
  assert.deepEqual(roP5InsightRows(vv, 640, 480), []);
  assert.match(roP5InsightActivate(vv, { panel: 'pnlYesBut' }).fx[0].kind, /insight-yesno-inert/);
  // wrong to zero candles -> outro -> done
  let y = roP5InsightActivate(mk(), { panel: 'pnlYesBut' }).view; // wrong, stage verdict
  y = rop5InsightTick(rop5InsightTick(y)); // mot2 -> candle (candles 1)
  assert.equal(y.candles, 1);
  y = roP5InsightActivate(y, { panel: 'pnlYesBut' }).view; // retry wrong at candle? NOT select
  // (stage candle -> YES inert); drive candle tick then a select YES
  y = rop5InsightTick(y); // candle -> candles 1 > 0 -> select
  assert.equal(y.stage, 'select');
  // [p5-S06] P5-C27: YES is not a select row; go through S3 confirm.
  y = roP5InsightActivate({ ...y, stage: 'confirm', phase: null }, { panel: 'pnlYesBut' }).view; // wrong again
  y = rop5InsightTick(rop5InsightTick(y)); // -> candle candles 0
  assert.equal(y.stage, 'candle');
  assert.equal(y.candles, 0);
  y = rop5InsightTick(y); // candle 0 -> outro 11
  assert.equal(y.stage, 'outro');
  assert.equal(y.countdown, 11);
  assert.deepEqual(y.fx.map((f) => f.id), [97]);
  for (let i = 0; i < 11; i += 1) { y = rop5InsightTick(y); assert.equal(y.fx.length, 0, `countdown tick ${i}`); }
  assert.equal(y.countdown, 0);
  y = rop5InsightTick(y);
  assert.equal(y.stage, 'done');
  assert.equal(y.done, true);
  assert.deepEqual(y.fx.map((f) => f.type), ['candle-writeback', 'set-dead', 'vm-verb']);
  assert.equal(y.fx[0].candles, 0);
  assert.deepEqual(y.fx[2].args, [441], 'wrong leg fires the e/failure script [0x398]');
  // correct path (leftCursor 2, rightCursor 1)
  const cv = mk({ leftCursor: 2, rightCursor: 1 });
  assert.equal(roP5InsightVerdict(cv), true);
  const cy = roP5InsightActivate(cv, { panel: 'pnlYesBut' });
  assert.deepEqual(cy.fx.map((f) => f.type), ['sound', 'sound', 'note']);
  assert.deepEqual([cy.fx[0].id, cy.fx[1].id], [94, 91]);
  assert.ok(!cy.fx.some((f) => f.type === 'vm-verb'), 'no switch on the correct path');
  let z = cy.view;
  z = rop5InsightTick(z);
  assert.equal(z.phase, 'wait-tap');
  assert.deepEqual(z.fx.map((f) => f.id), [95]);
  const rows = roP5InsightRows(z, 640, 480);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].panel, 'pnlAllTouch');
  assert.equal(rows[0].reg, 178);
  const same = rop5InsightTick(z);
  assert.equal(same.fx.length, 0, 'stale fx cleared, never re-drained');
  assert.equal(same.phase, 'wait-tap');
  const settled = rop5InsightTick(same);
  assert.equal(settled, same, 'a settled wait-tap tick returns the same object (no fx)');
  const tap = roP5InsightActivate(z, { panel: 'pnlAllTouch' });
  assert.equal(tap.view.phase, 'exit-mot');
  z = rop5InsightTick(tap.view);
  assert.equal(z.stage, 'outro');
  assert.deepEqual(z.fx.map((f) => f.id), [97]);
  for (let i = 0; i < 11; i += 1) z = rop5InsightTick(z);
  z = rop5InsightTick(z);
  assert.equal(z.stage, 'done');
  assert.deepEqual(z.fx.map((f) => f.type), ['candle-writeback', 'set-dead', 'vm-verb']);
  assert.equal(z.fx[0].candles, 2);
  assert.deepEqual(z.fx[2].args, [440], 'correct leg fires the d/success script [0x394]');
  // NO in confirm -> S2 select (IS-03)
  const nv = roP5InsightActivate(mk(), { panel: 'pnlNoBut' });
  assert.equal(nv.view.stage, 'select');
  assert.equal(nv.fx[0].id, 92);
});

test('screens: [p5-S06] P5-C27 insight S0/S1/S2/S3 gates, wrap, lockout, counters (native pins)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const {
    createRoP5InsightView, roP5InsightRows, roP5InsightActivate, rop5InsightTick,
    roP5InsightContinue, roP5InsightPressUpDown, roP5InsightPanels, roP5InsightAnswerKey,
  } = m;
  // Native pins, re-read this session.
  assert.equal(g.bytesAt(0x18d722, 4), '40b270bd', 'GetSpInsightRightIdx shared return sxtb r0,r0 @0x18d722');
  assert.equal(g.bytesAt(0x17dd60, 16), '90f8b933002b4ad190f9c833002b46dc', 'PressUpDown gates @0x17dd60');
  assert.equal(g.bytesAt(0x17dd8c, 30), '0ab1013b00e001339bb205b21ab2aa4204da002a03da431e9bb200e00023', 'PressUpDown wrap @0x17dd8c');
  assert.equal(g.bytesAt(0x17dde6, 8), '032384f8c8335721', '[0x3c8]=3 + sound 87 @0x17dde6');
  assert.equal(g.bytesAt(0x17de32, 8), '002120460a46fff7', 'RDown call @0x17de32');
  assert.equal(g.bytesAt(0x17de8c, 8), '204600210122fff7', 'RUp call @0x17de8c');
  assert.equal(g.bytesAt(0x17dee6, 8), '204601210022fff7', 'LDown call @0x17dee6');
  assert.equal(g.bytesAt(0x17df40, 8), '012120460a46fff7', 'LUp call @0x17df40');
  assert.equal(g.bytesAt(0x17d978, 14), '90f9d403a0f1020cdcf1000040eb', 'isPressableUpDown @0x17d978');
  assert.equal(g.bytesAt(0x17d87c, 24), '90f9c833002b26db032b06d190f8ca33002b0cbffc230423', 'ProcAnsPanel @0x17d87c');
  assert.equal(g.bytesAt(0x17da22, 6), '20460321fff7', 'InsightBut SetInsightState(3) @0x17da22');
  assert.equal(g.bytesAt(0x17da2c, 2), '5a21', 'InsightBut sound 90 @0x17da2c');
  assert.equal(g.bytesAt(0x17da82, 6), '20460321fff7', 'PlusBut SetInsightState(3) @0x17da82');
  assert.equal(g.bytesAt(0x17da8c, 2), '5921', 'PlusBut sound 89 @0x17da8c');
  assert.equal(g.bytesAt(0x17d278, 20), '192100222046fef75aff1a2100222046fef755ff', 'S2 hides YES/NO @0x17d278');
  assert.equal(g.bytesAt(0x17d28c, 8), '1b21d4f8d0222046', 'S2 Insight intro @0x17d28c');
  assert.equal(g.bytesAt(0x17d2f8, 8), '20461b210022fef7', 'S3 hides Insight @0x17d2f8');
  assert.equal(g.bytesAt(0x17d30e, 22), '20461921d4f8a822fef70eff20461a21d4f8bc2238e0', 'S3 YES/NO intros @0x17d30e');
  assert.equal(g.bytesAt(0x17d330, 18), '204619210022fef7fefe002220461a21fef7', 'S4 hides YES/NO @0x17d330');
  assert.equal(g.bytesAt(0x17c582, 4), 'd4f86c03', 'YES panel 0x19 idle @0x17c582');
  assert.equal(g.bytesAt(0x17c5da, 4), 'd4f87003', 'NO panel 0x1a idle @0x17c5da');
  assert.equal(g.bytesAt(0x17c63e, 4), 'd4f87403', 'Insight panel 0x1b idle @0x17c63e');
  assert.equal(g.bytesAt(0x17e308, 8), '20461921d4f8a422', '[0x2a8] end -> YES idle @0x17e308');
  assert.equal(g.bytesAt(0x17e324, 8), '20461a21d4f8b822', '[0x2bc] end -> NO idle @0x17e324');
  assert.equal(g.bytesAt(0x17c9a4, 22), '94f8d403f0b9d4f814335b691b0418d420461c21d4f8', 'S0 AllTouch @0x17c9a4');
  assert.equal(g.bytesAt(0x17e2b8, 6), '204601219be0', '[0x300] end -> S1 @0x17e2b8');
  assert.equal(g.bytesAt(0x17d234, 2), '5621', 'S1 sound 86 @0x17d234');
  assert.equal(g.bytesAt(0x17e278, 18), '20461221d4f86821fdf759ff20460221b5e0', '[0x16c] end -> S2 @0x17e278');
  assert.equal(g.bytesAt(0x17bf66, 4), 'b4f98e13', 'pnlLAns GetSpInsightStr @0x17bf66');
  assert.equal(g.bytesAt(0x17bf70, 4), '94f9a423', 'pnlLAns cursor @0x17bf70');
  assert.equal(g.bytesAt(0x17d86a, 8), 'b0f8a41313460131', 'LCurIdx = cursor+1 @0x17d86a');
  assert.equal(g.bytesAt(0x17d85a, 4), 'b0f9a013', 'LTotalIdx = count @0x17d85a');
  // S0 title -> S1 intro (86) -> S2 select
  let v = createRoP5InsightView({ stage: 'title', left: ['a', 'b', 'c'], right: ['d', 'e'] });
  assert.deepEqual(roP5InsightRows(v, 960, 640).map((r) => r.panel), ['pnlAllTouch']);
  assert.equal(roP5InsightActivate(v, { panel: 'pnlPlusBut' }).fx[0].kind, 'insight-confirm-inert:title');
  assert.equal(roP5InsightActivate(v, { panel: 'pnlYesBut' }).fx[0].kind, 'insight-yesno-inert:title');
  const t = roP5InsightActivate(v, { panel: 'pnlAllTouch' });
  assert.equal(t.view.phase, 'out');
  v = rop5InsightTick(t.view);
  assert.equal(v.stage, 'intro');
  assert.deepEqual(v.fx.map((f) => f.id), [86]);
  v = rop5InsightTick(v);
  assert.equal(v.stage, 'select');
  assert.equal(v.phase, 'in');
  assert.equal(roP5InsightRows(v, 960, 640).length, 8);
  v = rop5InsightTick(v);
  assert.equal(v.phase, null);
  assert.equal(roP5InsightRows(v, 960, 640).length, 9);
  // op164 ContinueInsight: intro + fresh; one tick clears fresh, the next enters select
  const c = roP5InsightContinue(createRoP5InsightView({ left: ['x'], right: ['y'] }), { left: ['p', 'q'], right: ['r'], candles: 5 });
  assert.equal(c.stage, 'intro');
  assert.equal(c.fresh, true);
  const c1 = rop5InsightTick(c);
  assert.equal(c1.stage, 'intro', 'fresh spans the first frame');
  assert.equal(c1.fresh, false);
  assert.equal(rop5InsightTick(c1).stage, 'select');
  // counters
  const tbl = loadTables();
  const left = [0, 1, 2, 3, 4].map((col) => getRoP5InsightStr(tbl, 12, col));
  const cv = createRoP5InsightView({ left, right: ['r'], candles: 5 });
  assert.deepEqual(roP5InsightPanels(cv).left, { text: left[0], cur: 1, total: 5 });
  const mv = roP5InsightPressUpDown(cv, 1, 0).view;
  assert.deepEqual(roP5InsightPanels(mv).left, { text: left[1], cur: 2, total: 5 });
  // the shipped SET_23 counts are 3/4/5 with a contiguous prefix
  const counts = [3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 5];
  for (let row = 0; row < counts.length; row += 1) {
    assert.equal(roP5InsightAnswerKey(tbl, row).count, counts[row], `row ${row} count`);
    for (let col = 0; col < 6; col += 1) {
      const mk = getRoP5InsightRightIdx(tbl, row, col); // s8 (sxtb @0x18d722)
      if (col < counts[row]) assert.ok(mk >= 0, `row ${row} col ${col} marked`);
      else assert.equal(mk, -1, `row ${row} col ${col} empty`);
    }
  }
});

test('screens: the router mounts the investigation screens and drains park verbs (P5-BC)', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const router = createRoP5FormRouter({
    forms: Object.fromEntries(parsed.forms.map((f) => [f.formId, f])),
    surface: { width: 960, height: 640 },
  });
  // without a model the screen refuses by name (never a throw)
  const noModel = router.open('inquiry');
  assert.equal(noModel.opened, false);
  assert.match(noModel.refusal, /rop5-router-form-unwired:inquiry/);
  // mount with the op150 model
  const opened = router.vmOpen('inquiry', { question: 'Q?', timeMs: 5000 });
  assert.equal(opened.opened, true);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry']);
  const row = router.rowsOf('inquiry')[0];
  const cx = row.rect.x + Math.trunc(row.rect.w / 2);
  const cy = row.rect.y + Math.trunc(row.rect.h / 2);
  router.press(cx, cy);
  const rel = router.release(cx, cy);
  assert.equal(rel.handled, true);
  // [p5-S06] P5-C28: the title tap only starts the outro; the [0x1d4] end
  // releases the park (queued by the tick), so the tap queues NO verb.
  assert.deepEqual(router.vmVerbs(), []);
  assert.equal(router.vmViewOf('inquiry').mot, 'title-out');
  // op152 leg arrives: host injects the advanced view
  const view = m.roP5InquirySetAnswers(router.vmViewOf('inquiry'), [2, 1, -1, -1, -1, -1, -1]);
  assert.equal(router.vmSetView('inquiry', view), true);
  assert.equal(router.rowsOf('inquiry').length, 5, 'QuestBut hidden during its intro');
  // two ticks clear the quest-in intro -> 6 rows
  router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
  router.vmSetView('inquiry', m.roP5InquiryTick(router.vmViewOf('inquiry')));
  assert.equal(router.rowsOf('inquiry').length, 6, 'answer mode shows the control rows');
  router.close();
  assert.deepEqual(router.stackOf(), []);
  // non-vm screens are not mountable through vmOpen
  assert.match(router.vmOpen('route', {}).refusal, /not-vm-screen/);
});

test('screens: [p5-S06 mfix] A-01 the CommonPopup rests at the engine\'s anchored rects — YES/NO never overlap (native pins)', async () => {
  const g = guestBytes();
  const { roP5AdjustAreaByAnchor, roP5AnchoredLayout } = await import("../../../src/packs/rop5/core/coords.js");
  // ShowCommonPopup -> ShowForm<cGameCommonPopup> @0x15190a; its SetFormPos j = !(arg & 1) = 1
  // (@0x1373ec-f4) -> SetSize stores and fires OnResize(2) (@0x19b260) -> cflUiForm::OnResize
  // runs the FORCED pass Container::OnParentResize(form, 2, 1) (@0x19c78e).
  assert.equal(g.bytesAt(0x15190a, 4), 'e5f753fd', 'ShowCommonPopup -> ShowForm<cGameCommonPopup> @0x15190a');
  assert.equal(g.bytesAt(0x1373ec, 10), '13f0010f14bf00220122', 'SetFormPos j = 1 unless the arg bit 0 is set');
  assert.equal(g.bytesAt(0x1373f6, 4), '63f069fc', 'bl SetFormPos @0x19accc');
  assert.equal(g.bytesAt(0x19b260, 4), '02218262', 'SetSize -> OnResize(2) @0x19b260');
  assert.equal(g.bytesAt(0x19c78e, 8), '02210122fff7b5f8', 'Form::OnResize: OnParentResize(form, 2, FORCE=1)');
  // DrawPanel::OnParentResize: the hidden/flag gate is skipped when forced (cbnz r2 @0x19c9c0),
  // so the authored-hidden YES/NO/IntuBut (idWord 0xC001) are anchored at show time.
  assert.equal(g.bytesAt(0x19c9c0, 12), '22b943691b042cd488072ad5', 'cbnz force; hidden bmi; flag bpl');
  assert.equal(g.bytesAt(0x19c52c, 6), '537c84f84430', 'Construct: anchor byte = record +0x11 -> [el+0x44]');
  assert.equal(g.bytesAt(0x19c550, 10), 'a4f84c30238ca4f84e30', 'Construct: authored x/y -> [el+0x4c]/[el+0x4e]');
  assert.equal(g.bytesAt(0x199e3a, 14), 'c6f30112c6f3810106f00303b609', 'anchor bit pairs: x-end, y-start, y-end, x-start');
  // fnUiAdjustAreaByAnchor @0x199e24 run natively under Unicorn (parent 1281x721, rect
  // (-7,13,5,3), m1=-12, m2=37): every start/end pair of both axes. The port is bit-exact
  // (the full 23040-call sweep over all 256 anchor bytes matched, mfix scratch).
  const NATIVE = [
    [0x00, [-7, 13, 5, 3]], [0x11, [-7, 13, 1300, 671]], [0x22, [-7, 13, 659, 310]], [0x33, [-7, 13, 5, 3]],
    [0x44, [633, 373, 5, 3]], [0x55, [633, 373, 659, 310]], [0x66, [633, 373, 339, 130]], [0x77, [638, 359, 5, 3]],
    [0x88, [1295, 668, 5, 3]], [0x99, [-12, 37, 1300, 671]], [0xaa, [628, 397, 659, 310]], [0xbb, [-7, 13, 5, 3]],
    [0xcc, [654, 307, 5, 3]], [0xdd, [-12, 37, 659, 310]], [0xee, [308, 217, 339, 130]], [0xff, [-7, 13, 5, 3]],
  ];
  for (const [a, want] of NATIVE) {
    const r = roP5AdjustAreaByAnchor({ w: 1281, h: 721 }, { x: -7, y: 13, w: 5, h: 3 }, a, -12, 37);
    assert.deepEqual([r.x, r.y, r.w, r.h], want, `anchor 0x${a.toString(16)}`);
  }
  // Form 8: the 960x640 container + AllTouch (0x11) stretch; LeftButton/RightButton (0x44)
  // centre-anchor; IntuBut (0x84) right-anchors. Authored (-332,65)/(11,65)/(0,-189).
  const forms = await routerForms();
  const f8 = forms[8];
  assert.deepEqual([44, 45, 46].map((r) => f8.regOrder[r].tail.UNKNOWN_HEAD_S8 & 0xff), [0x44, 0x44, 0x84]);
  const at = (W, H) => {
    const L = roP5AnchoredLayout(f8, W, H);
    return [43, 44, 45, 46].map((r) => { const q = L.get(f8.regOrder[r]); return [q.x, q.y, q.w, q.h]; });
  };
  assert.deepEqual(at(960, 640), [[0, 0, 960, 640], [148, 385, 340, 120], [491, 385, 340, 120], [745, 131, 215, 88]]);
  assert.deepEqual(at(358, 239), [[0, 0, 358, 239], [-153, 184, 340, 120], [190, 184, 340, 120], [143, -70, 215, 88]]);
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  for (const surface of [{ width: 960, height: 640 }, PHONE, { width: 1136, height: 640 }]) {
    const router = createRoP5FormRouter({ forms, surface, save: () => ({ saved: true }) });
    router.showScriptPopup(1);
    const rows = router.rowsOf('popup');
    const L = roP5AnchoredLayout(f8, surface.width, surface.height);
    for (const row of rows) {
      const n = L.get(f8.regOrder[row.reg]);
      assert.deepEqual(row.anchored, n, `${row.panel} rests at the anchored rect`);
      const x0 = Math.max(0, n.x); const y0 = Math.max(0, n.y);
      assert.deepEqual(row.rect, {
        x: x0, y: y0, w: Math.min(surface.width, n.x + n.w) - x0, h: Math.min(surface.height, n.y + n.h) - y0,
      }, `${row.panel} = its on-surface part`);
    }
    // every pixel of each button answers that button (no overlap, no shadow)
    for (const panel of ['LeftButton', 'RightButton', 'IntuBut']) {
      const r = rows.find((q) => q.panel === panel).rect;
      for (let y = r.y; y < r.y + r.h; y += 7) {
        for (let x = r.x; x < r.x + r.w; x += 7) assert.equal(router.move(x, y).hover, panel, `${panel} @${x},${y}`);
      }
    }
    // a plain centre tap answers YES (type 1 subs confirm leg) and closes the popup
    const yes = rows.find((q) => q.panel === 'LeftButton').rect;
    const cx = yes.x + (yes.w >> 1); const cy = yes.y + (yes.h >> 1);
    router.press(cx, cy);
    const rel = router.release(cx, cy);
    assert.equal(rel.panel, 'LeftButton');
    assert.ok(router.logOf().some((e) => e.fx === 'popup-answer' && e.yes === true));
    assert.deepEqual(router.stackOf(), []);
  }
});

test('screens: [p5-S06] CommonPopup type 2 YES/NO reaches the inquiry SelectPopYesNo (@0x12e46c-72)', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const forms = await routerForms();
  const played = [];
  const router = createRoP5FormRouter({
    forms, surface: PHONE, audio: { playUiSound: (id) => played.push(id) },
  });
  const tapPopup = (panel, at = null) => {
    const row = (router.rowsOf('popup') ?? []).find((r) => r.panel === panel);
    if (!row) throw new Error(`no popup row ${panel}`);
    const x = at ? row.rect.x + at.x : row.rect.x + Math.floor(row.rect.w / 2);
    const y = at ? row.rect.y + at.y : row.rect.y + Math.floor(row.rect.h / 2);
    router.press(x, y);
    return router.release(x, y);
  };
  router.vmOpen('inquiry', { question: 'Q' });
  const conf = {
    ...m.roP5InquirySetAnswers(
      router.vmViewOf('inquiry'), [34, 35, -1, -1, -1, -1, -1], [14, 15, null, null, null, null, null],
    ),
    stage: 'confirm',
    mot: null,
  };
  router.vmSetView('inquiry', conf);
  assert.equal(router.showScriptPopup(2, null, 0, 'inquiry').opened, true); // the confirm leg owns it
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry', 'popup']);
  tapPopup('LeftButton'); // the YES centre @0x12ea5a (A-01: anchored rest, no overlap)
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry']);
  assert.equal(router.vmViewOf('inquiry').mot, 'ans-out');
  assert.equal(router.vmViewOf('inquiry').stage, 'answer');
  assert.deepEqual(played, [75], 'SelectYesNo type 2 YES sound 75 @0x12e40a');
  assert.ok(router.logOf().some((e) => e.fx === 'popup-event' && e.target === 'inquiry' && e.yes === true));
  // NO -> quest-in (sound 76)
  router.vmSetView('inquiry', { ...router.vmViewOf('inquiry'), stage: 'confirm', mot: null });
  assert.equal(router.showScriptPopup(2, null, 0, 'inquiry').opened, true); // the confirm leg owns it
  tapPopup('RightButton');
  assert.equal(router.vmViewOf('inquiry').mot, 'quest-in');
  assert.deepEqual(played, [75, 76]);
  // [p5-S06 mfix] A-02: an op110-style popup (SetShowPopup kind 2, which the
  // port still mounts as CommonPopup type 2 — P5-C12) has no owner: natively
  // ShowCommonPopup @0x1518e8 has three callers (SetPrintTextPopup, Inquiry
  // @0x17ee26, Subs @0x18032e) and SelectPopYesNo @0x17f1ae has the single
  // SelectYesNo caller @0x12e472, so its answer reaches no form. No refusal.
  router.vmSetView('inquiry', { ...router.vmViewOf('inquiry'), stage: 'confirm', mot: null });
  const before = router.vmViewOf('inquiry');
  assert.equal(router.showScriptPopup(2).opened, true);
  tapPopup('LeftButton');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry'], 'the YES closed the ownerless popup');
  assert.equal(router.vmViewOf('inquiry'), before, 'the mounted inquiry never receives an op110 answer');
  assert.ok(router.logOf().some((e) => e.fx === 'note' && e.kind === 'popup-event-ownerless' && e.target === 'inquiry'));
  assert.ok(!router.logOf().some((e) => e.fx === 'refusal'), 'no refusal on any leg');
  // a confirm popup whose owner frame is gone stays a named refusal (a port defect signal)
  const router2 = createRoP5FormRouter({ forms, surface: PHONE });
  router2.showScriptPopup(2, null, 0, 'inquiry');
  const row = (router2.rowsOf('popup') ?? []).find((r) => r.panel === 'LeftButton');
  router2.press(row.rect.x + (row.rect.w >> 1), row.rect.y + (row.rect.h >> 1));
  router2.release(row.rect.x + (row.rect.w >> 1), row.rect.y + (row.rect.h >> 1));
  assert.ok(router2.logOf().some((e) => /rop5-router-popup-event-unowned:inquiry/.test(String(e.reason ?? ''))));
});

test('screens: [p5-S06] CommonPopup type 1 YES/NO reaches the subs SelectPopYesNo (@0x12e452-58)', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const forms = await routerForms();
  const played = [];
  const router = createRoP5FormRouter({
    forms, surface: PHONE, audio: { playUiSound: (id) => played.push(id) },
  });
  const tapPopup = (panel, at = null) => {
    const row = (router.rowsOf('popup') ?? []).find((r) => r.panel === panel);
    if (!row) throw new Error(`no popup row ${panel}`);
    const x = at ? row.rect.x + at.x : row.rect.x + Math.floor(row.rect.w / 2);
    const y = at ? row.rect.y + at.y : row.rect.y + Math.floor(row.rect.h / 2);
    router.press(x, y);
    return router.release(x, y);
  };
  router.vmOpen('subs', { idx: 0, clueTexts: ['a', 'B', 'c', 'd', 'e'], clueAns: [0, 1, 0, 0, 0], answer: 1 });
  const conf = {
    ...m.roP5SubsSetQuestion(router.vmViewOf('subs'), 0, 'Q', 385, 386, 2),
    selected: 0, stage: 'confirm',
  };
  router.vmSetView('subs', conf);
  assert.equal(router.showScriptPopup(1, 'B', 0, 'subs').opened, true); // the confirm leg owns it
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['subs', 'popup']);
  tapPopup('LeftButton');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['subs']);
  const v = router.vmViewOf('subs');
  assert.equal(v.stage, 'film', 'YES on a different column -> state 8');
  assert.equal(v.correct, false);
  assert.deepEqual(played, [81, 84], 'popup YES 81 @0x12e424 then the subs wrong 0x54 @0x180acc');
  assert.ok(router.logOf().some((e) => e.fx === 'popup-event' && e.target === 'subs' && e.yes === true));
  // NO -> back to state 4 answer (sound 82)
  router.vmSetView('subs', { ...router.vmViewOf('subs'), stage: 'confirm', selected: 0 });
  assert.equal(router.showScriptPopup(1, 'B', 0, 'subs').opened, true); // the confirm leg owns it
  tapPopup('RightButton');
  assert.equal(router.vmViewOf('subs').stage, 'answer');
  assert.deepEqual(played, [81, 84, 82]);
});

/* ---------------- P5-CC: the two popup variants + the settled lanes ------- */

function guestBytes() {
  const { u32at, byAddr, byName } = guestSyms();
  const buf = fs.readFileSync(GUEST);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = (o) => view.getUint16(o, true);
  const u32 = (o) => view.getUint32(o, true);
  const phoff = u32(0x1c);
  const phentsize = u16(0x2a);
  const phnum = u16(0x2c);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (u32(p) === 1) segs.push([u32(p + 8), u32(p + 4), u32(p + 16)]);
  }
  const off = (va) => {
    for (const [v, o, s] of segs) if (va >= v && va < v + s) return va - v + o;
    throw new Error(`vaddr 0x${va.toString(16)} unmapped`);
  };
  return { u32at, byAddr, byName, bytesAt: (va, n) => Buffer.from(buf.subarray(off(va), off(va) + n)).toString('hex') };
}

test('screens: op204\'s type word is decoded — kind #5 into SetShowPopup, form 29 page 4 (P5-CC)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/item-info-popup.js");
  assert.equal(m.ROP5_POPUP_KIND_CHAR, 5);
  // The case @0x112c4c: the plain-ADC ==1 idiom on s8@8, AND-gated on
  // u8@10==1, then `movs r1,#5; bl.w SetShowPopup` and the unconditional
  // tail `b.w GameSwitch::SetSwitchPassChar` @0x11a878.
  assert.equal(g.bytesAt(0x112c54, 8), 'a3f10100434243eb', 'sub.w #1 / rsbs / adc == idiom @0x112c54-5a');
  assert.equal(g.bytesAt(0x112c6e, 6), '052133f0b4fa', 'movs r1,#5 + bl.w 0x1461dc @0x112c6e');
  assert.equal(g.bytesAt(0x112c84, 4), '07f0f8bd', 'tail b.w #0x11a878 (SetSwitchPassChar) @0x112c84');
  assert.equal(m.ROP5_INFO_POPUP_NATIVE.passChar, 0x11a878, 'tail call lands in SetSwitchPassChar @0x11a878');
  // SetShowPopup: kind -> [ev+0xce]; kind 1..4 gate via GetSwitchCollData
  // @0x11a990 (`bgt` skips an already-unlocked popup); kinds >4 and the
  // passed gate open FORM 29 (movs r1,#0x1d @0x146256).
  assert.equal(g.bytesAt(0x146234, 10), '0139c9b2032907d8214b', 'subs #1; uxtb; cmp #3; bhi; ldr literal @0x146234');
  assert.equal(g.bytesAt(0x146240, 10), 'e3581868d4f7a4fb0028', 'GetSwitchCollData call + cmp @0x146240-4a');
  assert.equal(g.bytesAt(0x143cfc, 12), '0139a0f8d62080f8d4107047', 'SetInfoIdx: kind-1->[+0xd4], id->[+0xd6] @0x143cfc');
  // The release chain (bytes at both ends): AllTouch release-inside ->
  // ClosePopup; InitShowPopup clears the shared park byte [ev+0xcf].
  assert.equal(g.bytesAt(0x1440b2, 22), '10b504465cf0e2fa032802d12046fff7bcff012010bd', 'form29 AllTouch @0x1440b2: bl 0x1a067e, cmp 3, ClosePopup');
  assert.equal(g.bytesAt(0x13fce0, 8), '002380f8cf307047', 'InitShowPopup: strb 0,[ev+0xcf] @0x13fce0');
  assert.equal(g.bytesAt(0x13fcd6, 8), '90f8cf0080f00100', 'ProcShowPopup poll: [ev+0xcf]^1 @0x13fcd6');
  assert.equal(g.bytesAt(0x144080, 5), '0c11021120', 'the skip-row tbb (case 3 release-inside closes @0x1440a2) @0x144080');
  // The record family called @0x12ed52 a "tbb" — it is the DEFAULT landing
  // of SetCommonType's real tbb @0x12ecb2 (cmp #9 guard @0x12ecae).
  // The record family called @0x12ed52 a "tbb" — it is the DEFAULT landing
  // of SetCommonType's real tbb @0x12ecb2 (cmp #9 guard @0x12ecae); the
  // default only plays UI sound 0x50 when s8[+0x140]==1 (@0x12ed5c-62).
  assert.equal(g.bytesAt(0x12ecae, 6), '092d4fd8dfe8', 'cmp r5,#9; bhi default; tbb [pc,r5] @0x12ecae');
  assert.equal(g.bytesAt(0x12ecb6, 10), '050f423e3e2e3e3e3e42', 'the ten type bodies @0x12ecb6');
  assert.equal(g.bytesAt(0x12ed52, 12), '084b94f940117b441b680129', 'default arm: ldrsb [r4,#0x140]; cmp #1 @0x12ed52');
  assert.equal(m.ROP5_COMMON_TYPE_CASES[5], 0x12ed12, 'type 5 -> element-show arm @0x12ed12');
});

test('screens: printpopup is CommonPopup TYPE 3 carrying a string, released by the exact @0x12e314 gate and per-type control bank (P5-CC, SM-010)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/item-info-popup.js");
  // Arm @0x13f0cc SetPrintTextPopup: ShowCommonPopup(3) (movs r1,#3 @0x13f0d4,
  // bl @0x13f0dc), text -> SetCommonSubsStr (@0x12e3f8: [popup+0x144]),
  // [ev+0x48]=1 (@0x13f10c-0e).
  assert.equal(g.bytesAt(0x13f0d4, 2), '0321', 'ShowCommonPopup type 3 @0x13f0d4');
  assert.equal(g.bytesAt(0x12e3f8, 8), '00f5a270acf012b8', 'SetCommonSubsStr: [popup+0x144] @0x12e3f8');
  assert.equal(g.bytesAt(0x13f10c, 6), '012384f84830', 'strb 1,[ev+0x48] @0x13f10c');
  assert.equal(g.bytesAt(0x1102ce, 4), '93f84800', 'poll: ldrb [ev+0x48] @0x1102ce');
  assert.equal(g.bytesAt(0x12e34a, 4), '83f84820', 'release: strb 0,[event+0x48] @0x12e34a');
  assert.equal(g.bytesAt(0x12e322, 4), '022a21d1', 'the type-0 subsMode==2 gate @0x12e322');
  assert.equal(g.bytesAt(0x12e326, 8), '013bdbb2012b1dd9', 'types 1/2 NEVER respond (@0x12e326-2c bls)');

  // Per-type bank on W960 (SetCommonType @0x12ec80 + OnSpriteEnd @0x12eabe):
  const forms = await routerForms();
  const { router: rBank } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  for (const [t, want] of [
    [0, ['AllTouch']],
    [1, ['LeftButton', 'RightButton', 'IntuBut']],
    [2, ['LeftButton', 'RightButton']],
    [3, ['AllTouch']],
    [9, ['LeftButton', 'RightButton']],
  ]) {
    rBank.showScriptPopup(t);
    assert.deepEqual(rBank.rowsOf('popup').map((r) => r.panel), want, `CommonPopup type ${t} bank`);
    rBank.close();
  }

  // SM-010: type 3 has no LeftButton/RightButton row; a release at the old
  // RightButton centre (661,445) dismisses through AllTouch and queues resolvePrintPopup.
  rBank.showScriptPopup(3, 'X');
  assert.equal(rBank.rowsOf('popup').find((r) => r.panel === 'RightButton') ?? null, null, 'type 3 has no RightButton row');
  rBank.press(661, 445);
  const relSm010 = rBank.release(661, 445);
  assert.equal(relSm010.handled, true);
  assert.equal(relSm010.panel, 'AllTouch');
  assert.deepEqual(rBank.stackOf(), []);
  assert.deepEqual(rBank.vmVerbs(), [{ screen: 'popup', verb: 'resolvePrintPopup' }]);

  // Behaviour on PHONE: the router popup type 3 + text; AllTouch release dismisses AND
  // queues resolvePrintPopup; type 1 hides AllTouch (@0x12eaf2: [0x172] never set).
  const { router, calls } = makeRouter({ forms });
  const opened = router.showScriptPopup(3, '목격자의 진술이 어긋난다');
  assert.equal(opened.opened, true);
  assert.ok(router.logOf().some((e) => e.fx === 'open' && e.popupText === '목격자의 진술이 어긋난다'),
    'the frame carries the op71 string (SetCommonSubsStr leg)');
  tapAt(router, rowRect(router, 'popup', 'AllTouch'));
  assert.deepEqual(router.stackOf(), [], 'type 3 dismissed by the all-touch');
  assert.deepEqual(router.vmVerbs(), [{ screen: 'popup', verb: 'resolvePrintPopup' }],
    'the tap clears [ev+0x48] (@0x12e34a) via the named resolver');
  assert.equal(calls.length, 0, 'the dismissal saves nothing');
  assert.equal(router.showScriptPopup(1).opened, true);
  assert.equal(rowRect(router, 'popup', 'AllTouch'), null, 'type 1 AllTouch row is absent (hidden @0x12eaf2)');
  router.close();
  const r0 = m.roP5PrintPopupAllTouch(0, 3, 2);
  assert.equal(r0.inert, false, 'type 0 acts with the mode byte 2 (@0x12e31c-24)');
  assert.equal(m.roP5PrintPopupAllTouch(0, 3, 0).inert, true, 'type 0 inert without it');
  assert.equal(m.roP5PrintPopupAllTouch(2, 3, 0).inert, true, 'type 2 never responds');
  assert.equal(m.roP5PrintPopupAllTouch(9, 3, 0).dismissed, true, 'type 9 acts (SetDead tail)');
});

test('screens: popup-char mounts with SET_06 name (_pnlFileDscTxt page 4 @0x143f6a) and closes by touch (P5-C12)', async () => {
  const t = loadTables();
  const m = await import("../../../src/packs/rop5/ui/item-info-popup.js");
  for (const id of [0, 3, 17]) {
    const ch = m.rop5InfoPopupContent(t, 4, id);
    assert.equal(ch.id, id);
    assert.equal(ch.page, 4);
    assert.equal(ch.titleRow, 54);
    assert.equal(ch.title, '전달 가능한 인물이 합류했습니다.');
    assert.equal(ch.pageFrameShown, false);
    assert.ok(ch.text && ch.text.length > 0 && !ch.text.includes('\uFFFD'), `SET_06[${id}] text resolves (@0x143f6a)`);
    assert.deepEqual(ch.refusals, []);
  }
  const oob = m.rop5InfoPopupContent(t, 4, 500);
  assert.match(oob.refusals[0], /rop5-info-popup-id-oob:4:500/, 'an out-of-range id refuses, never crashes (SET_06 count 53)');
  const bad = m.rop5InfoPopupContent(t, 4, 1.5);
  assert.match(bad.refusals[0], /rop5-info-popup-id:1\.5/, 'a non-integer id refuses too');
  const forms = await routerForms();
  const { router } = makeRouter({ forms });
  const ch = m.rop5InfoPopupContent(t, 4, 3);
  assert.equal(ch.text, '배준혁');
  const opened = router.vmOpen('popupChar', { ...ch });
  assert.equal(opened.opened, true, 'op204\'s popup is a vmScreen');
  assert.ok(opened.rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0 && r.rect.x + r.rect.w <= 960 && r.rect.y + r.rect.h <= 640));
  const at = opened.rows.find((r) => r.kind === 'alltouch');
  const cx = at.rect.x + 2; const cy = at.rect.y + 2;
  router.press(cx, cy);
  const rel = router.release(cx, cy);
  assert.equal(rel.handled, true);
  assert.deepEqual(router.stackOf(), [], 'the tap closed the form (ClosePopup @0x14403c leg)');
  assert.deepEqual(router.vmVerbs(), [{ screen: 'popupChar', verb: 'closePopup' }]);
  assert.match(router.vmOpen('popupChar').refusal, /no model supplied/);
});

test('screens: P5-C12 form 28 ItemPopup and form 29 InfoPopup wiring, content lanes, anchored rows, and TouchSkip release-inside close', async () => {
  const g = guestBytes();
  const t = loadTables();
  const m = await import("../../../src/packs/rop5/ui/item-info-popup.js");
  const { roP5AcquisitionScreenOf } = await import("../../../src/packs/rop5/ui/router.js");
  // Wiring constants pinned against the guest binary (§4.1):
  assert.equal(g.bytesAt(0x103acc, 4), 'd5f8c800', 'cBaseFormItemPopup::OnConstruct ldr.w r0,[r5,#0xc8] @0x103acc');
  assert.equal(g.bytesAt(0x103ba8, 4), 'd5f8cc00', 'cBaseFormInfoPopup::OnConstruct ldr.w r0,[r5,#0xcc] @0x103ba8');
  assert.equal(g.bytesAt(0x144080, 4), '0c110211', 'InfoPopup TouchSkip tbb table @0x144080');
  assert.equal(g.bytesAt(0x143eb0, 5), '03454c535d', '_pnlFileDscTxt__OnDraw 5-page tbb table @0x143eb0');
  assert.equal(g.bytesAt(0x2795a8, 4), '202d2000', '" - " join literal @0x2795a8');

  // Content lane (form 29 pages 0..4):
  const p0_0 = m.rop5InfoPopupContent(t, 0, 0);
  assert.equal(p0_0.titleRow, 50);
  assert.equal(p0_0.title, '인물 정보가 컬렉션에 추가되었습니다.');
  assert.equal(p0_0.text, '양시백 - 채무');
  assert.deepEqual(p0_0.img, { set: 661, frame: 0 });
  assert.equal(p0_0.pageFrameShown, true);
  assert.deepEqual(p0_0.refusals, []);

  assert.equal(m.rop5InfoPopupContent(t, 0, 99).text, '허건오 - 침잠');

  const p1_6 = m.rop5InfoPopupContent(t, 1, 6);
  assert.equal(p1_6.titleRow, 51);
  assert.equal(p1_6.title, '사건 정보가 컬렉션에 추가되었습니다.');
  assert.equal(p1_6.text, '국제회의');
  assert.deepEqual(p1_6.img, { set: 661, frame: 1 });
  assert.deepEqual(p1_6.refusals, []);
  assert.equal(m.rop5InfoPopupContent(t, 1, 303).text, '금고소리 증폭');

  const p2_0 = m.rop5InfoPopupContent(t, 2, 0);
  assert.equal(p2_0.titleRow, 52);
  assert.equal(p2_0.title, '지역 정보가 컬렉션에 추가되었습니다.');
  assert.equal(p2_0.text, '양지 태권도');
  assert.deepEqual(p2_0.img, { set: 661, frame: 2 });
  assert.equal(m.rop5InfoPopupContent(t, 2, 71).text, '인질극 공장');

  const p3_0 = m.rop5InfoPopupContent(t, 3, 0);
  assert.equal(p3_0.titleRow, 53);
  assert.equal(p3_0.title, '잡학 정보가 컬렉션에 추가되었습니다.');
  assert.equal(p3_0.text, '빡빡이');
  assert.deepEqual(p3_0.img, { set: 661, frame: 3 });
  assert.equal(m.rop5InfoPopupContent(t, 3, 157).text, '관계도21');

  const p4_3 = m.rop5InfoPopupContent(t, 4, 3);
  assert.equal(p4_3.titleRow, 54);
  assert.equal(p4_3.title, '전달 가능한 인물이 합류했습니다.');
  assert.equal(p4_3.text, '배준혁');
  assert.deepEqual(p4_3.img, { set: 661, frame: 0 });
  assert.equal(p4_3.pageFrameShown, false);
  assert.equal(m.rop5InfoPopupContent(t, 4, 0).text, '양시백');

  // Out of range (never throws):
  assert.match(m.rop5InfoPopupContent(t, 1, 304).refusals[0], /rop5-info-popup-id-oob:1:304/);
  assert.match(m.rop5InfoPopupContent(t, 4, 53).refusals[0], /rop5-info-popup-id-oob:4:53/);
  assert.match(m.rop5InfoPopupContent(t, 5, 0).refusals[0], /rop5-info-popup-page-oob:5/);

  // Item lane (form 28 SET_03):
  const it1 = m.rop5ItemPopupContent(t, 1);
  assert.equal(it1.itemIdx, 1);
  assert.equal(it1.name, '노루발못뽑이');
  assert.equal(it1.desc, '부식된 금속 지렛대. 속칭 "빠루"');
  assert.deepEqual(it1.refusals, []);
  const it3 = m.rop5ItemPopupContent(t, 3);
  assert.equal(it3.name, '서랍 열쇠');
  assert.equal(it3.desc, '관장실 서랍을 여는 열쇠');
  assert.match(m.rop5ItemPopupContent(t, 181).refusals[0], /rop5-item-popup-id-oob:181/);

  assert.equal(roP5AcquisitionScreenOf(0), 'popupItem');
  for (const k of [1, 2, 3, 4]) assert.equal(roP5AcquisitionScreenOf(k), 'popupInfo');
  assert.equal(roP5AcquisitionScreenOf(5), 'popupChar');
  assert.equal(roP5AcquisitionScreenOf(6), null);

  // Native anchored rows at 960x640 and PHONE (358x239):
  const forms = await routerForms();
  const { router } = makeRouter({ forms, surface: { width: 960, height: 640 } });
  const o28 = router.vmOpen('popupItem', { itemIdx: 1 });
  assert.equal(o28.opened, true);
  assert.deepEqual(
    o28.rows.map((r) => ({ panel: r.panel, reg: r.reg, rect: r.rect })),
    [
      { panel: 'pnlAllTouch', reg: 17, rect: { x: 0, y: 0, w: 960, h: 640 } },
      { panel: 'pnlTouchSkip', reg: 18, rect: { x: 844, y: 592, w: 116, h: 48 } },
    ],
  );
  router.close();

  const o29 = router.vmOpen('popupInfo', { page: 1, id: 6 });
  assert.equal(o29.opened, true);
  assert.deepEqual(
    o29.rows.map((r) => ({ panel: r.panel, reg: r.reg, rect: r.rect })),
    [
      { panel: 'pnlAllTouch', reg: 18, rect: { x: 0, y: 0, w: 960, h: 640 } },
      { panel: 'pnlTouchSkip', reg: 19, rect: { x: 844, y: 592, w: 116, h: 48 } },
    ],
  );
  // Skip polarity: press inside -> handled:false; release outside (on AllTouch) -> not-pressed-inside; release inside -> closes + closePopup verb.
  const skip29 = o29.rows.find((r) => r.panel === 'pnlTouchSkip');
  assert.equal(router.press(skip29.rect.x + 2, skip29.rect.y + 2).handled, false, 'press inside skip does not close');
  const relOut = router.release(10, 10);
  assert.equal(relOut.handled, false);
  assert.equal(router.stackOf().length, 1, 'release on a different row leaves the popup open');
  assert.equal(router.press(skip29.rect.x + 2, skip29.rect.y + 2).handled, false);
  assert.equal(router.release(skip29.rect.x + 2, skip29.rect.y + 2).handled, true);
  assert.deepEqual(router.stackOf(), []);
  assert.deepEqual(router.vmVerbs(), [{ screen: 'popupInfo', verb: 'closePopup' }]);

  const { router: rPhone } = makeRouter({ forms, surface: PHONE });
  const oPhone = rPhone.vmOpen('popupChar', { page: 4, id: 3 });
  assert.deepEqual(oPhone.rows.find((r) => r.panel === 'pnlTouchSkip').rect, { x: 242, y: 191, w: 116, h: 48 });
});

test('screens: the inquiry answer table is SET_26 — rop5-inquiry-answer-table-unpinned RESOLVED (P5-CC)', async () => {
  const g = guestBytes();
  const t = loadTables();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  // [X+0x54] = SET_26 (the [X+0x4c]=SET_24/[X+0x50]=SET_25 neighbours are the
  // pinned GetSpSubsAns/GetSpSubsClueStr slots); 12-byte records: the walk
  // computes id*16 - id*4 (NOT 20) and reads s16[rec+0] / u32[rec+8].
  assert.equal(g.bytesAt(0x17f0b8, 6), '90001201121a', 'id*12 arithmetic @0x17f0b8-bc');
  assert.equal(g.bytesAt(0x17f0be, 4), '1868895e', 'ldr r0,[r3]; ldrsh r1,[r1,r2] @0x17f0be-c0');
  assert.equal(g.bytesAt(0x17f620, 8), '456d691889680129', '[X+0x54] base, +12*id, gate u32[rec+8] @0x17f620-26');
  const sheet = t.sheets.SET_26;
  assert.equal(sheet.stride, 12, 'SET_26 stride 12 (the 64 rows x 12 bytes match the walk)');
  assert.equal(sheet.count, 64);
  const r0 = m.roP5InquiryAnsRecord(t, 0);
  assert.equal(r0.result, 354, 'result s16[0] @0x17f0c0 (the next script block, fed to ExitInquiryAns @0x140c80)');
  assert.equal(r0.gate, 0);
  assert.ok(r0.text && !r0.text.includes('\uFFFD'), 'u32[+4] is a real pool string (the answer choice text @0x17f624 lane)');
  const r4 = m.roP5InquiryAnsRecord(t, 4);
  assert.equal(r4.gate, 1, 'the gate byte @0x17f624-2a');
  assert.match(m.roP5InquiryAnsRecord(t, 64).refusal, /rop5-inquiry-ans-id-oob:64/, 'out of range refuses by name, never throws');
  assert.match(m.roP5InquiryAnsRecord(null, 0).refusal, /table-shape/);
});

test('screens: the three investigation InfoButs mount Collection + pause/resume timer via router (PG-19)', async () => {
  const g = guestBytes();
  const t = loadTables();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  // inquiry: release -> one-shot ETimerPause(1,1) @0x1400e8 + sprite + sound 0x48
  assert.equal(g.bytesAt(0x17e9dc, 26), '33bb154b29462a4684f8f8517b441b6884f86e521868c1f779fb',
    '[0x1f8]/[0x26e] stores + bl.w 0x1400e8 @0x17e9dc');
  assert.equal(g.bytesAt(0x17ea04, 2), '4821', 'UI sound 0x48 @0x17ea04');
  let v = m.createRoP5Inquiry({});
  v = m.roP5InquirySetAnswers(v, [1, 2, -1, -1, -1, -1, -1]);
  const rows = m.roP5InquiryRows(v, 960, 640);
  const inqInfo = rows.find((r) => r.panel === 'pnlInfoBut');
  let a = m.roP5InquiryActivate(v, inqInfo);
  assert.equal(a.fx[0].kind, 'inq-info-pause', 'modelled, NOT refused');
  assert.equal(a.fx[1].id, 0x48);
  assert.deepEqual(a.fx[2], { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] }, '[p5-S06] ETimerPause(1,1) @0x17ea66');
  assert.equal(a.view.infoPaused, true);
  assert.equal(a.view.timerHold, true, '[0x26e] @0x17e9ec');
  a = m.roP5InquiryActivate(a.view, inqInfo);
  assert.match(a.fx[0].kind, /info-pause-used/, 'the one-shot gate @0x17e9dc');
  const vInqTick = m.roP5InquiryTick(a.view);
  assert.equal(vInqTick.infoPaused, false);
  assert.equal(vInqTick.timerHold, true);
  assert.equal(vInqTick.fx[0].type, 'screen');
  assert.equal(vInqTick.fx[0].screen, 'collection');
  // subs: release -> [0x140]=1, ChangeMotSpr(1,[0xc0]) @0x17fe5e + sound 0x48, sprite end -> Collection
  assert.equal(g.bytesAt(0x17fffa, 8), '0121204684f84011', 'strb [form+0x140]=1 @0x17fffe');
  const sv = m.createRoP5SubsView({ idx: 0, clueTexts: ['a', 'b', 'c', 'd', 'e'] });
  const srow = m.roP5SubsRows(sv, 960, 640).find((r) => r.panel === 'pnlInfoBut');
  const sa = m.roP5SubsActivate(sv, srow);
  assert.equal(sa.fx[0].kind, 'subs-info-mot');
  assert.equal(sa.fx[1].id, 0x48);
  assert.equal(sa.view.infoPaused, true);
  assert.equal(sa.view.timerHold, true);
  const sTick = m.roP5SubsTick(sa.view);
  assert.equal(sTick.infoPaused, false);
  assert.equal(sTick.timerHold, true);
  assert.equal(sTick.fx[0].type, 'screen');
  assert.equal(sTick.fx[0].screen, 'collection');
  assert.equal(sTick.fx[0].owner, 'subs');
  // insight: release -> 0x17c136(form,0x24,[0x1d4]) + [0x425]=1 + sound 0x48, sprite end -> Collection
  assert.equal(g.bytesAt(0x17d9c0, 2), '2421', 'control 0x24 @0x17d9c0');
  assert.equal(g.bytesAt(0x17d9d0, 2), '4821', 'sound 0x48 @0x17d9d0');
  const iv = m.createRoP5InsightView({ left: ['a'], right: ['b'] });
  const irow = m.roP5InsightRows(iv, 960, 640).find((r) => r.panel === 'pnlInfoBut');
  const ia = m.roP5InsightActivate(iv, irow);
  assert.equal(ia.fx[0].kind, 'insight-info-control');
  assert.equal(ia.fx[1].id, 0x48);
  assert.equal(ia.view.infoPaused, true);
  assert.equal(ia.view.timerHold, true);
  const iTick = m.rop5InsightTick(ia.view);
  assert.equal(iTick.infoPaused, false);
  assert.equal(iTick.timerHold, true);
  assert.equal(iTick.fx[0].type, 'screen');
  assert.equal(iTick.fx[0].screen, 'collection');
  assert.equal(iTick.fx[0].owner, 'insight');
  // and the server-fed lanes STAY refused (evidence unchanged from BC)
  const intu = m.roP5InquiryActivate(v, rows.find((r) => r.panel === 'pnlIntuBut'));
  assert.equal(intu.fx[0].type, 'offline-notice', 'intuition is StartNetwork @0x17f288 — offline surfaces the notice [P5-G09]');

  // End-to-end router round-trip: Inquiry/Subs/Insight -> InfoBut -> tick mounts Collection -> CollectionCancel resumes owner
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const collection = buildRoP5CollectionState(t);
  const tapRow = (router, screen, panel) => {
    const row = router.rowsOf(screen).find((r) => r.panel === panel);
    assert.ok(row, `${screen}:${panel} row exists`);
    const x = row.rect.x + Math.trunc(row.rect.w / 2);
    const y = row.rect.y + Math.trunc(row.rect.h / 2);
    router.press(x, y);
    return router.release(x, y);
  };
  const router = createRoP5FormRouter({
    forms: Object.fromEntries(parsed.forms.map((f) => [f.formId, f])),
    surface: { width: 960, height: 640 },
    collection,
  });

  // 1. Inquiry -> InfoBut -> Collection -> Cancel
  router.vmOpen('inquiry', { question: 'Q?', timeMs: 5000 });
  router.vmSetView('inquiry', m.roP5InquirySetAnswers(router.vmViewOf('inquiry'), [1, 2, -1, -1, -1, -1, -1]));
  router.vmSetView('inquiry', m.roP5InquiryTick(m.roP5InquiryTick(router.vmViewOf('inquiry'))));
  router.vmVerbs(); // drain resolveInquiryOpen
  tapRow(router, 'inquiry', 'pnlInfoBut');
  assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [true] }]);
  router.stepVmScreen('inquiry');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry', 'collection']);
  assert.equal(router.vmViewOf('inquiry').timerHold, true);
  tapRow(router, 'collection', 'CollectionCancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry']);
  assert.equal(router.vmViewOf('inquiry').timerHold, false);
  assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [false] }]);
  router.close();

  // 2. Subs -> InfoBut -> Collection -> Cancel (timerHold freezes intermediate ticks, resumes on exit)
  router.vmOpen('subs', { idx: 0, clueTexts: ['a', 'b', 'c', 'd', 'e'] });
  tapRow(router, 'subs', 'pnlInfoBut');
  router.stepVmScreen('subs');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['subs', 'collection']);
  assert.equal(router.vmViewOf('subs').timerHold, true);
  tapRow(router, 'collection', 'CollectionCancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['subs']);
  assert.equal(router.vmViewOf('subs').timerHold, false);
  router.close();

  // 3. Insight -> InfoBut -> Collection -> Cancel
  router.vmOpen('insight', { left: ['a'], right: ['b'] });
  tapRow(router, 'insight', 'pnlInfoBut');
  router.stepVmScreen('insight');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['insight', 'collection']);
  assert.equal(router.vmViewOf('insight').timerHold, true);
  tapRow(router, 'collection', 'CollectionCancel');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['insight']);
  assert.equal(router.vmViewOf('insight').timerHold, false);
  router.close();
});

test('router & ui Round-1 fixes: PG-02 sound-option, PG-06 optionsOpen/Close, PG-16 profile formId 66, PG-15 HUD, PG-22/39/41/42 dialogue', async () => {
  const { ROP5_ROUTER_SCREENS, createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const {
    ROP5_HUD_CONTROLS, roP5HudLayout, rop5HudHitTest, rop5HudTouchStep,
    roP5HudFormOps, rop5HudUnreadVariant,
  } = await import("../../../src/packs/rop5/ui/hud.js");
  const {
    ROP5_CHOICE_COLORS, ROP5_CHOICE_RESUME_GRACE_MS, ROP5_NAME_PLATE,
    applyRoP5PrintLine, applyRoP5PrintState, boxKindForPrintType, choiceRowColors,
    createRoP5Choice, createRoP5ChoiceTimer, createRoP5Play, namePlateRectFor,
    normalizeRoP5PrintForm, pauseRoP5ChoiceTimer, printTextBox, resumeRoP5ChoiceTimer,
    stepRoP5ChoiceTimer,
  } = await import("../../../src/packs/rop5/ui/dialogue.js");

  // PG-16: profile.formId === 66
  assert.equal(ROP5_ROUTER_SCREENS.profile.formId, 66);

  // PG-02 + PG-06: router options audio wiring
  const { info, blobs } = await loadGameui();
  const parsed = parseRoP5Forms(info, blobs);
  const forms = Object.fromEntries(parsed.forms.map((f) => [f.formId, f]));
  const optionSounds = [];
  const audioEvents = [];
  const router = createRoP5FormRouter({
    forms,
    surface: { width: 960, height: 640 },
    audio: {
      playUiSoundForOption: (line, id) => optionSounds.push([line, id]),
      playAudioEvent: (ev) => audioEvents.push(ev),
    },
  });
  const tap = (screen, panel) => {
    const r = router.rowsOf(screen).find((x) => x.panel === panel);
    const x = r.rect.x + Math.trunc(r.rect.w / 2);
    const y = r.rect.y + Math.trunc(r.rect.h / 2);
    router.press(x, y);
    return router.release(x, y);
  };
  router.open('menu');
  tap('menu', 'OptionBtn');
  tap('options', 'SoundBtnA');
  tap('options', 'Sound_Line1_RBtn');
  tap('options', 'Sound_Line3_RBtn');
  tap('options', 'CancelBtn');
  assert.deepEqual(optionSounds, [[0, 106], [2, 184]]);
  assert.deepEqual(audioEvents, [
    { k: 'optionsOpen', inGame: true },
    { k: 'optionsClose', inGame: true },
  ]);
  assert.ok(router.logOf().some((e) => e.fx === 'sound-option' && e.line === 0 && e.id === 106));
  router.close();
  // Route-opened options passes inGame: false and omits optionsClose
  audioEvents.length = 0;
  router.open('options');
  tap('options', 'CancelBtn');
  assert.deepEqual(audioEvents, [{ k: 'optionsOpen', inGame: false }]);

  // PG-15: Form-1 HUD expanded controls & guest gating
  const form1 = forms[1];
  const hudLayout = roP5HudLayout(form1, { width: 960, height: 640 });
  assert.deepEqual(hudLayout.itemTouch, { x: 0, y: -5, w: 163, h: 94 });
  assert.deepEqual(hudLayout.passToggle, { x: 0, y: 94, w: 112, h: 106 });
  assert.equal(rop5HudUnreadVariant(5).dataIdx, 1);
  assert.equal(rop5HudUnreadVariant(42).dataIdx, 0);
  assert.equal(rop5HudUnreadVariant(120).dataIdx, 2);
  assert.equal(ROP5_HUD_CONTROLS.backBtn.touchReg, 87);
  const hudState = { guestFlag: 1, tutoAvailable: 1, closeMode: -1, itemActive: true, backVisible: true, observeVisible: true, talkVisible: true, mapBackScp: 12, talkEvent: 7 };
  assert.equal(rop5HudHitTest(900, 30, { width: 960, height: 640 }, form1, hudState), null, 'guestFlag blocks MenuBut');
  assert.equal(rop5HudHitTest(20, 580, { width: 960, height: 640 }, form1, hudState), null, 'guestFlag blocks ObserveBtn');
  assert.equal(rop5HudHitTest(450, 600, { width: 960, height: 640 }, form1, hudState), 'backBtn', 'BackButton active in guest mode');
  const obsPress = rop5HudTouchStep({ ...hudState, guestFlag: 0 }, 'press', 20, 580, { width: 960, height: 640 }, form1);
  assert.equal(obsPress.control, 'observeBtn');
  assert.equal(obsPress.verdict.art, 'pressed');
  const obsStep = rop5HudTouchStep({ ...hudState, guestFlag: 0, capturedControl: obsPress.nextCaptured }, 'release', 20, 580, { width: 960, height: 640 }, form1);
  assert.equal(obsStep.control, 'observeBtn');
  assert.equal(obsStep.verdict.sound, 0xa5);
  assert.equal(obsStep.verdict.refusal, null, '[P5-G26] release requests the offline grant, never a refusal');
  assert.equal(obsStep.verdict.observeOn, true);
  assert.equal(obsStep.verdict.art, 'activatedRest');
  const guestOps = roP5HudFormOps({ form: form1, surface: { width: 960, height: 640 }, guestFlag: 1, unreadCount: 5, backVisible: true, observeVisible: true, talkVisible: true });
  assert.deepEqual(guestOps.map((o) => o.role), ['hud-pass', 'hud-back', 'hud-talk']);

  // PG-39: ShowPrintWindow mapping {0,4}->S, {1,3}->B, 2->NA + casing + op64 align
  assert.deepEqual([0, 1, 2, 3, 4].map(boxKindForPrintType), ['S', 'B', 'NA', 'B', 'S']);
  assert.equal(normalizeRoP5PrintForm('Na'), 'NA');
  assert.equal(printTextBox('Na').w, 910);
  const play = createRoP5Play();
  applyRoP5PrintState(play, { k: 'print-type', a: 1 });
  assert.equal(play.form, 'B');
  applyRoP5PrintState(play, { k: 'print-align', align: 'center' });
  const rLine = applyRoP5PrintLine(play, { text: 'AB', speaker: -1, voice: -1 }, { measure: (_b, _p, len) => len * 10 });
  assert.equal(rLine.form, 'B');
  assert.equal(play.typewriter.xs[0], Math.trunc(752 / 2) - 10);

  // PG-41: ROP5_NAME_PLATE anchored coords
  assert.deepEqual(ROP5_NAME_PLATE.S.big.L.abs, { x: 19, y: 411, w: 186, h: 46 });
  assert.deepEqual(ROP5_NAME_PLATE.S.big.R.abs, { x: 755, y: 411, w: 186, h: 46 });
  assert.deepEqual(ROP5_NAME_PLATE.S.small.L.abs, { x: 19, y: 466, w: 186, h: 46 });
  assert.deepEqual(ROP5_NAME_PLATE.S.small.R.abs, { x: 755, y: 466, w: 186, h: 46 });
  assert.deepEqual(namePlateRectFor('R', 'big', 800, 640), { x: 595, y: 411, w: 186, h: 46 });

  // PG-42: choiceRowColors ARM32 truth
  assert.equal(choiceRowColors({ rowVisible: false }), null);
  assert.deepEqual(choiceRowColors({ rowVisible: true, firstAns: false }), ROP5_CHOICE_COLORS.rest);
  assert.deepEqual(choiceRowColors({ rowVisible: true, firstAns: true }), ROP5_CHOICE_COLORS.first);
  assert.deepEqual(choiceRowColors({ rowVisible: true, pressed: true }), ROP5_CHOICE_COLORS.selected);

  // PG-22: pause-aware stepRoP5ChoiceTimer with +4000ms resume grace (strict-original parity)
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const timed = createRoP5Choice({ kind: 0, mode: 0, timerSec: 5, defaultBranch: 9, a5: -1, question: null, answers: [{ text: 'A', branch: 1 }, { text: 'B', branch: 2 }] });
    let cTimer = createRoP5ChoiceTimer(1000);
    cTimer = pauseRoP5ChoiceTimer(cTimer, 3000);
    assert.deepEqual(stepRoP5ChoiceTimer(timed, 99000, cTimer), { expired: false, paused: true });
    cTimer = resumeRoP5ChoiceTimer(cTimer, 13000);
    assert.equal(ROP5_CHOICE_RESUME_GRACE_MS, 4000);
    // 2000ms elapsed before pause; 10000ms paused; +4000ms grace => expires at 1000 + 10000 + 5000 + 4000 = 20000
    assert.deepEqual(stepRoP5ChoiceTimer(timed, 19999, cTimer), { expired: false });
    assert.deepEqual(stepRoP5ChoiceTimer(timed, 20000, cTimer), { expired: true, branch: 9 });
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('screens: the subs verdict rides SET_24 and the == idiom — rop5-subs-verdict-rule-unpinned RESOLVED (P5-CC)', async () => {
  const g = guestBytes();
  const t = loadTables();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  assert.equal(g.bytesAt(0x180560, 4), 'a4f83a01', 'GetSpSubsAns result -> [form+0x13a] @0x180560');
  assert.equal(g.bytesAt(0x18035e, 6), 'd01a424242eb', 'subs/rsbs/adc == idiom @0x18035e-62 (NOT a magnitude)');
  assert.equal(g.bytesAt(0x180366, 4), 'd4f84401', 'answer-flag array ldr.w r0,[r4,#0x144] @0x180366');
  // reveal ceiling: [form+0x130] = u16[SET_25 row*24 + 2] @0x18048e
  const s25 = t.sheets.SET_25;
  const v25 = new DataView(s25.rows.buffer, s25.rows.byteOffset, s25.rows.byteLength);
  assert.equal(m.roP5SubsRevealCount(t, 0), v25.getUint16(0 * 24 + 2, true), 'reveal count from SET_25+2');
  assert.equal(m.roP5SubsRevealCount(t, 99), null, 'out of range -> null, never a throw');
  // [p5-S06] verdict: answer === tapped column (the == idiom), now published at
  // the state-11 confirm ENTRY (@0x180326), not the raw tap. SET_24 row 0 col 0 = 0.
  const realAns0 = getRoP5SubsAns(t, 0, 0);
  const v = m.createRoP5SubsView({ idx: 0, clueTexts: ['a', 'b', 'c', 'd', 'e'], clueAns: [realAns0, 1, 0, 2, 3], answer: realAns0 });
  const toConfirm = (view, idx) => {
    let dv = m.roP5SubsReveal(view, 5);
    const rr = m.roP5SubsRows(dv, 960, 640);
    dv = m.roP5SubsActivate(dv, m.roP5SubsHit(rr, rr[idx].rect.x + 2, rr[idx].rect.y + 2)).view;
    for (let i = 0; i < 30 && dv.stage !== 'confirm'; i += 1) dv = m.roP5SubsTick(dv);
    return dv;
  };
  const right = toConfirm(v, realAns0);
  assert.equal(right.correct, true, `tapping the answered column (${realAns0}) is correct @0x18035e`);
  const wrongCol = realAns0 === 1 ? 0 : 1;
  const wrong = toConfirm(v, wrongCol);
  assert.equal(wrong.correct, false, 'a different column is not');
  const noAns = m.createRoP5SubsView({ idx: 0, clueTexts: ['a', 'b', 'c', 'd', 'e'] });
  const nn = toConfirm(m.roP5SubsReveal(noAns, 5), 0);
  assert.equal(nn.correct, null, 'without the host-supplied answer it stays data-free');
  // P5-CC tick contract: the tick returns the VIEW (boot vmSetViews it
  // directly) and carries drained fx.
  let tv = m.roP5SubsTick(m.roP5SubsSelectPopYesNo(right, true).view);
  for (let i = 0; i < 30 && !tv.done; i += 1) tv = m.roP5SubsTick(tv);
  assert.equal(tv.done, true);
  assert.ok(m.roP5SubsVerbs(tv).some((e) => e.verb === 'resolveSubs'), 'resolveSubs rides view.fx');
});

test('screens: the subs per-clue byte [0x144] is calloc/memset-only — subtitle writer CLOSED (P5-DC)', async () => {
  const g = guestBytes();
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  // SetQuestion creates the 5-byte array and ZEROES it; nothing else writes a
  // non-zero byte (all 33 GameEvSpSubs methods scanned):
  assert.equal(g.bytesAt(0x180586, 4), 'd4f84401', 'SetQuestion: ldr.w r0,[r4,#0x144] (free-guard) @0x180586');
  assert.equal(g.bytesAt(0x1805a0, 4), 'c4f84401', 'SetQuestion: str.w r0,[r4,#0x144] (store calloc ptr) @0x1805a0');
  assert.equal(g.bytesAt(0x1805a4, 4), '7ff7f0ef', 'SetQuestion: bl memset (r1=0,r2=5) zeroes the 5 bytes @0x1805a4');
  // The clue TAP only stores the selected index [0x142] — NOT [0x144]:
  assert.equal(g.bytesAt(0x180a24, 4), 'a0f84211', 'PressEachClue: strh.w r1,[r0,#0x142] @0x180a24 (the only tap effect)');
  // SetSubsState state-11 READS the flag byte (always 0):
  assert.equal(g.bytesAt(0x180366, 4), 'd4f84401', 'SetSubsState: ldr.w r0,[r4,#0x144] (the reader) @0x180366');
  // The subtitle card writer: SetCommonSubsStr(clueStr, correct, flag) @0x12ea82
  // text->[popup+0x144] (@0x12ea87 add #0x144), correct->[0x174], flag->[0x175],
  // sprite element 7 when flag==0 (@0x12ea9e movs r1,#7) — the always-taken arm.
  assert.equal(g.bytesAt(0x12ea86, 4), '00f5a270', 'SetCommonSubsStr: add.w r0,r0,#0x144 (the subtitle text slot) @0x12ea86');
  assert.equal(g.bytesAt(0x12ea92, 4), '84f87451', 'SetCommonSubsStr: strb.w r5,[r4,#0x174] (correct) @0x12ea92');
  assert.equal(g.bytesAt(0x12ea9e, 2), '0721', 'SetCommonSubsStr: movs r1,#7 (element, flag==0) @0x12ea9e');
  // Closed-loop behaviour: the flag is provably 0 -> element 7, never a throw.
  const fl = m.roP5SubsClueFlag(2);
  assert.equal(fl.flag, 0, '[0x144] is calloc/memset-only, so the per-clue flag is always 0');
  assert.equal(fl.element, 7, 'flag==0 pins the subtitle card to sprite element 7 (@0x12ea9f)');
  assert.equal(m.roP5SubsClueFlag(-99).flag, 0, 'out-of-band index still resolves to the same zero, no throw');
  // [p5-S06] a legal clue tap now only arms state 5; the subtitle publishes at
  // the state-11 confirm entry (@0x180326 -> SetCommonSubsStr @0x12ea82):
  const t = loadTables();
  const realAns0 = getRoP5SubsAns(t, 0, 0);
  let v = m.createRoP5SubsView({ idx: 0, clueTexts: ['c0', 'c1', 'c2', 'c3', 'c4'], clueAns: [realAns0, 1, 0, 2, 3], answer: realAns0 });
  v = m.roP5SubsReveal(v, 5);
  const tap = m.roP5SubsActivate(v, m.roP5SubsRows(v, 960, 640)[0]);
  assert.equal(tap.view.stage, 'highlight', 'the tap only arms state 5');
  assert.equal(tap.view.subtitle, null, 'the subtitle publishes at the confirm entry');
  let cv = tap.view;
  for (let i = 0; i < 30 && cv.stage !== 'confirm'; i += 1) cv = m.roP5SubsTick(cv);
  assert.equal(cv.stage, 'confirm');
  assert.equal(cv.subtitle.text, 'c0', 'the subtitle text is the tapped clue string');
  assert.equal(cv.subtitle.flag, 0, 'the flag byte is the proven zero');
  assert.equal(cv.subtitle.element, 7, 'the card element follows flag==0 -> 7');
  assert.ok(cv.fx.some((e) => e.type === 'popup' && e.element === 7), 'the confirm tick publishes the card');
});

test('screens: the router tears down one mounted form by name (host frame-close) (P5-DC)', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const router = createRoP5FormRouter({ surface: { width: 960, height: 640 } });
  // closing a screen that was never mounted is a no-op, not a throw:
  const miss = router.closeForm('inquiry');
  assert.equal(miss.closed, false);
  assert.deepEqual([...miss.removed], []);
  // mount the inquiry, then a subs band layered ON TOP of it:
  assert.equal(router.vmOpen('inquiry', m.createRoP5Inquiry({ question: 'q' })).opened, true);
  assert.equal(router.vmOpen('subs', m.createRoP5SubsView({ idx: 0 })).opened, true);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry', 'subs']);
  // close the inquiry by name: it and the frame above it are removed (a form
  // window destroy takes its overlays) — this is what `close()` (top-only) cannot do.
  const closed = router.vmClose('inquiry');
  assert.equal(closed.closed, true);
  assert.deepEqual([...closed.removed], ['inquiry', 'subs'], 'the named frame and everything layered above it are torn down');
  assert.deepEqual(router.stackOf(), [], 'the surface is empty after the teardown');
});

test('screens: every wired vm screen activates ONLY on a release inside (type 3), never on a press (P5-DC §5)', async () => {
  const { createRoP5FormRouter } = await import("../../../src/packs/rop5/ui/router.js");
  const m = await import("../../../src/packs/rop5/ui/inquiry.js");
  const info = await import("../../../src/packs/rop5/ui/item-info-popup.js");
  const router = createRoP5FormRouter({ surface: { width: 960, height: 640 } });
  assert.equal(router.vmOpen('inquiry', m.createRoP5Inquiry({ question: 'q' })).opened, true);
  const row = router.rowsOf('inquiry')[0]; // pnlAllTouch (start stage)
  const cx = row.rect.x + 4;
  const cy = row.rect.y + 4;
  // a bare PRESS (type 1) must NOT activate — @0x1a067e release-inside is the arm.
  const press = router.press(cx, cy);
  assert.equal(press.handled, false, 'press (type 1) does not fire a vm-screen row');
  assert.deepEqual(router.vmVerbs(), [], 'no park verb queued on press');
  // the RELEASE inside (type 3) activates and queues the resolver.
  const rel = router.release(cx, cy);
  assert.equal(rel.handled, true);
  assert.equal(rel.touchType, 3, 'release inside -> touch type 3 (@0x1a067e)');
  // [p5-S06] P5-C28: the tap starts the title outro; no verb until its end.
  assert.deepEqual(router.vmVerbs(), []);
  assert.equal(router.vmViewOf('inquiry').mot, 'title-out');
  // and the printpopup AllTouch gate keeps its proven polarity: type 3 releases,
  // types 1/2 never respond, a non-release (press) does nothing (info.js).
  assert.equal(info.roP5PrintPopupAllTouch(3, 1).inert, true, 'press (touchType 1) never dismisses @0x12e326-2c');
  assert.equal(info.roP5PrintPopupAllTouch(1, 3).inert, true, 'common type 1 never responds');
  assert.equal(info.roP5PrintPopupAllTouch(2, 3).inert, true, 'common type 2 never responds');
  assert.equal(info.roP5PrintPopupAllTouch(3, 3).inert, false, 'type 3 + release inside dismisses');
  assert.equal(info.roP5PrintPopupAllTouch(3, 3).releases, 'printpopup', 'the release clears [ev+0x48] @0x12e34a');
});

test('screens: op241 form 39 is the MONTAGE — thread-parked, vector read from .rodata, controller built (P5-C07/S01)', async () => {
  const g = guestBytes();
  const fm = await import("../../../src/packs/rop5/ui/form-map.js");
  // op241 shares the minigame dispatch arm @0x113581: `cmp r6,#0xf1` then a
  // TAIL `b.w Montage.Run` (fwd 8, argc 3, calls StopSkip +
  // SetDeadAllEventUiForm + Run). Run opens form 39 + SetMontageParam.
  // [p5-S01] the tail never meant non-blocking: op241 is a THREAD op
  // (IsThisFuncForThread constant-1 @0x11065a-5c) and parks on tbh @0x11045a
  // -> Montage::Proc @0x165a8c (instance-null check) — wait kind
  // `minigame-montage`. The old "no script park" note misread the tail.
  assert.equal(g.bytesAt(0x1135e6, 2), 'f12e', 'op241: cmp r6,#0xf1 in the shared minigame dispatch @0x1135e6');
  assert.equal(g.bytesAt(0x1135f4, 4), '53f066be', 'op241: tail b.w #0x1672c5 Montage.Run @0x1135f4 (THREAD parks via tbh @0x11045a)');
  assert.equal(g.bytesAt(0x1672d8, 2), '2721', 'ShowForm #0x27 = form 39 @0x1672d8');
  assert.equal(g.bytesAt(0x165e4e, 16), 'c0f87412c0f87042c0f87822c0f87c32',
    'SetMontageParam: p1->[0x274], -1->[0x270], p2->[0x278], p3->[0x27c] @0x165e4e');
  // AcceptionDlg YES @0x1670f0: state gate s8[0x265]==2, then memcpy(scratch,
  // correctVector,5) + memcmp -> [0x270]=p1(equal)/p2(diff).
  assert.equal(g.bytesAt(0x167110, 4), '94f96532', 'AcceptionDlg YES: ldrsb r3,[r4,#0x265]; cmp #2 @0x167110');
  assert.equal(g.bytesAt(0x167118, 2), '2149', 'the correct-vector literal load (ldr r1,[pc,#0x84]) @0x167118');
  assert.equal(g.bytesAt(0x167122, 2), '7944', 'add r1,pc — the pc-relative correct-vector base @0x167122');
  assert.equal(g.bytesAt(0x16715c, 6), 'd4f8743207e0', 'equal picks [0x274]=p1 @0x16715c');
  assert.equal(g.bytesAt(0x167162, 6), 'd4f8783204e0', 'unequal picks [0x278]=p2 @0x167162');
  assert.equal(g.bytesAt(0x167172, 4), 'c4f87032', 'the choice lands in the result word [0x270] @0x167172');
  // [p5-S01/P5-C07] the vector IS offline data: literal @0x1671a0 (0x116887)
  // + pc @0x167126 = 0x27D9AD (pc-relative addends are never GOT-relocated;
  // the former GOT-unreadable claim is disproven by the read).
  assert.equal(g.bytesAt(0x1671a0, 4), '87681100', 'the correct-vector literal 0x116887 @0x1671a0');
  assert.equal(g.bytesAt(0x27d9ad, 5), '0004030001', 'the correct vector bytes @0x27D9AD');
  const row = fm.rop5FormPlayability(39);
  assert.equal(row.status, 'mounted');
  assert.match(row.why, /mg-montage\.js/);
  assert.match(row.why, /0x1672c4/);
  // [p5-S01/P5-C07] the settled pieces, re-derived from the bytes:
  assert.match(row.why, /minigame-montage/, 'op241 parks on the per-game wait kind (thread-1 @0x11065a-5c)');
  assert.match(row.why, /0x27D9AD/, 'the correct-vector target address is pinned');
  assert.match(row.why, /00 04 03 00 01/, 'the correct-vector bytes are pinned');
});

test('screens: the 41 offline-openable forms now have a closed per-form answer (P5-CC)', async () => {
  const fm = await import("../../../src/packs/rop5/ui/form-map.js");
  const p = fm.rop5FormsPlayableOffline();
  assert.equal(p.openableCount, 46, 'the round-8 map + Extra 48..52 (offline, [P5-G25])');
  assert.equal(p.listed, 46, 'EVERY openable form is answered — no estimates');
  assert.deepEqual([...p.unlistedOpenable], [], 'no openable form left unlisted');
  assert.deepEqual([...p.unknownForms], [], 'no listed form outside the openable set');
  assert.ok(p.mountedForms.includes(28), 'form 28 (popupItem) joined the mounted set (P5-C12)');
  assert.ok(p.mountedForms.includes(29), 'form 29 (popupInfo + popupChar) is mounted');
  assert.ok(p.mountedForms.includes(31) && p.mountedForms.includes(34) && p.mountedForms.includes(22));
  // [p5-FC] form 59 (the op255 game-over popup, ShowPopup_CostToken @0x176c28
  // type 5 via the router `gameover` screen) joined the set: 13 -> 14.
  assert.ok(p.mountedForms.includes(59), 'form 59 (game-over popup) is now mounted by touch');
  // [audit A-LP-1/A-03 fix] form 36 (LockPick, op239) IS finger-mounted
  // in the shipped app: startRoP5 supplies rop5LockPickFormGeometry
  // (form 36 + SET_40 sprite areas), so the park mounts and plays.
  assert.ok(p.mountedForms.includes(36), 'form 36 (lockpick) is now mounted by touch');
  // [P5-C31] form 37 (Jigsaw, Run @0x163df8) joined: the play loop mounts
  // its controller on the op240 park — 14 -> 15.
  assert.ok(p.mountedForms.includes(37), 'form 37 (Jigsaw) is now mounted by touch');
  // [G-MG-7] form 42 (the op245 dial lock, DialLock::Run @0x1630c4) joined
  // the set via ui/rop5/mg-dial.js mounted on the S01 park: 15 -> 16.
  assert.ok(p.mountedForms.includes(42), 'form 42 (dial lock) is now mounted by touch');
  // [audit A-03 fix] the remaining driven minigame parks (38 scratch,
  // 39 montage, 40 keypad, 41 roll) are touch-driven end to end in the
  // shipped app like 37/42, so they carry the same label: 16 -> 21.
  for (const id of [38, 39, 40, 41]) {
    assert.ok(p.mountedForms.includes(id), `form ${id} is now mounted by touch`);
  }
  assert.ok(p.mountedForms.includes(9), 'form 9 (backlog) is now mounted by touch (G-BL P5-C58)');
  assert.equal(p.mountedForms.length, 28, '28 forms mount as touch screens (+3 drawer, +35 worldmap, +48 extra, +53/54 title [P5-G01..G06/G25])');
  const notWired = p.rows.filter((r) => r.status === 'not-wired');
  for (const r of notWired) {
    assert.ok(/0x[0-9a-f]{4,}/.test(r.why), `form ${r.formId} why carries a byte cite`);
    assert.ok(r.why.length > 24, `form ${r.formId} why is a sentence`);
  }
});

test('screens: THE FINAL FORMS LIST — every one of the 76 forms has exactly one home (P5-HC closing record)', async () => {
  const fm = await import("../../../src/packs/rop5/ui/form-map.js");
  const c = fm.rop5FormMapCensus();
  const p = fm.rop5FormsPlayableOffline();
  // (1) the 76-form partition by DERIVER verdict — exact ids, ascending, no
  // bucket guessed: each row's cite lives in ROP5_FORM_MAP (ID words
  // 0x2b6004..0x2b6130 + the CreateForm/ShowForm drivers, P5-BC/CC re-derivation).
  const byVerdictIds = {};
  for (const r of fm.ROP5_FORM_MAP) (byVerdictIds[r.verdict] ??= []).push(r.formId);
  assert.deepEqual(byVerdictIds.router, [4, 8, 12, 13, 14, 43], 'the 6 forms the route menu opens by touch');
  assert.deepEqual(byVerdictIds.investigation, [22, 31, 34], 'insight / inquiry / subs (op150-164)');
  assert.deepEqual(byVerdictIds['vm-engine'],
    [2, 6, 7, 9, 18, 19, 25, 26, 27, 28, 29, 36, 37, 38, 39, 40, 41, 42, 48, 49, 50, 51, 52, 72],
    'opened from the script VM / event procs (+ Extra 48..52 offline [P5-G25])');
  assert.deepEqual(byVerdictIds['game-state'], [1, 3, 24, 35], 'opened by LoadState/MakeInGameForm');
  assert.deepEqual(byVerdictIds.host, [44, 53, 54], 'the title/intro mounts');
  assert.deepEqual(byVerdictIds.collection, [15, 55, 56, 57, 58], 'the collection panes under form 12');
  assert.deepEqual(byVerdictIds.menu, [59], 'the small-popup lane (game-over + SystemMenu confirm)');
  assert.deepEqual(byVerdictIds['server-fed'],
    [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 76],
    'a driver exists, the trigger is a ServerData/network lane (the GATE-4 survivors; Extra 48..52 left [P5-G25])');
  assert.deepEqual(byVerdictIds.dead, [10, 16], 'abstract bases, zero derivers');
  assert.deepEqual(byVerdictIds['data-only'], [5, 11, 17, 20, 21, 23, 30, 32, 33, 45, 46, 47, 70], 'no driver, no caller');
  const total = Object.values(byVerdictIds).reduce((n, v) => n + v.length, 0);
  assert.equal(total, 76, 'every form id lands in exactly one verdict bucket');
  assert.equal(6 + 3 + 24 + 4 + 3 + 5 + 1 + 15 + 2 + 13, 76, 'the bucket sums ARE 76 (pinned explicitly)');
  // (2) the 41 offline-openable rows by PORT status — the closed per-form
  // answer each row of `rop5FormsPlayableOffline()` carries.
  const byStatus = {};
  for (const r of p.rows) (byStatus[r.status] ??= []).push(r.formId);
  assert.deepEqual(byStatus.mounted, [3, 4, 8, 9, 12, 13, 14, 18, 19, 22, 28, 29, 31, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 48, 53, 54, 59],
    'the 28 forms a finger actually opens (+3 drawer, +35 worldmap, +48 extra, +53/54 title)');
  assert.deepEqual(byStatus['vm-park'], [26, 27], 'map-name + big-goal: the loop drives the park without player controls');
  assert.equal(byStatus['park-answered'] ?? null, null, 'form 28 moved from park-answered to mounted (P5-C12)');
  assert.deepEqual(byStatus['data-lane'], [2, 6, 7, 15, 25, 49, 50, 51, 52, 55, 56, 57, 58], 'content ported in another lane (49..52 ride the form-48 Extra pages [P5-G25])');
  assert.deepEqual(byStatus.painter, [72], 'staff roll: staff.js paints it, no controls');
  assert.deepEqual(byStatus['not-wired'], [1, 24],
    'openable offline, nothing reaches them (each row cites why); 3/35 left the set [P5-G06/G25]');
  assert.equal(28 + 2 + 0 + 13 + 1 + 2, 46, 'the openable rows sum to 46 with no leftovers');
  assert.equal(46 + c.serverFed.length + c.neverOpenable.length, 76, 'openable + server-fed + never-openable = 76');
  // (3) the player-facing answer in one line: 23 touch-mounted forms — 6
  // menu-navigable from the route screen, 17 mounted by a script park/host leg.
  const reach = rop5RouterReachability();
  assert.deepEqual([...reach.reached].sort((a, b) => a - b), [4, 8, 12, 13, 14, 43, 48]);
  assert.deepEqual(
    p.mountedForms.filter((id) => !reach.reached.includes(id)).sort((a, b) => a - b),
    [3, 9, 18, 19, 22, 28, 29, 31, 34, 35, 36, 37, 38, 39, 40, 41, 42, 44, 53, 54, 59],
    'park/host-mounted: backlog 9, choice 18/19, insight 22, popupItem 28, popupInfo/Char 29, inquiry 31, subs 34, minigames 36-42, intro 44, game-over 59',
  );
});

test('screens: the game-over popup is a VM-park router screen and stays out of the menu-navigable set (P5-FC)', async () => {
  const fm = await import("../../../src/packs/rop5/ui/form-map.js");
  // form 59 mounts now, but it is op255-driven, not one of the 6 the route menu opens.
  assert.equal(fm.rop5FormPlayability(59).status, 'mounted');
  assert.match(fm.rop5FormPlayability(59).why, /answerGameOverRetryGiveUp/,
    'the mounted row names the give-up verb the surface queues');
  assert.match(fm.rop5FormPlayability(59).why, /StartNetwork\(0x1d\) @0x1424e8/,
    'the mounted row names the YES network refusal');
  const reach = rop5RouterReachability();
  assert.equal(reach.reachedCount, 7, 'the game-over screen is a park surface, not a menu route (the 7th reach is Extra 48 [P5-G25])');
  assert.ok(!reach.reached.includes(59), 'form 59 is not in the menu-navigable reached set');
  assert.equal(ROP5_ROUTER_SCREENS.gameover.formId, 59);
  assert.equal(ROP5_ROUTER_SCREENS.gameover.vmScreen, true);
  assert.equal(ROP5_ROUTER_SCREENS.gameover.verb, 'answerGameOverRetryGiveUp');
  // the give-up verb is what the boot.js [p5-FA] drain maps to session.answerGameOverRetry(false).
  assert.match(ROP5_ROUTER_SCREENS.gameover.enter, /RunGameOverRetryScp @0x142454/);
});

test('router: [p5-S08 mfix] A-02 / [p5-S10] P5-C41 + P5-C11 runSave records save-failure and exposes saveFailureOf and popupStateOf outcome on failed/unmounted/gated saves', async () => {
  const forms = await routerForms();
  const rFailed = createRoP5FormRouter({
    forms,
    surface: PHONE,
    save: (info) => ({
      saved: false,
      saveType: info.saveType ?? 0,
      keys: [],
      failed: [{ key: 'roomofprey5.sfa', reason: 'rop5-save-storage-refused (setItem returned false)' }],
      reason: 'rop5-save-storage-refused (setItem returned false)',
    }),
  });
  rFailed.showPage('gameMenu', ['SaveBut']);
  rFailed.open('gameMenu');
  tapAt(rFailed, rowRect(rFailed, 'gameMenu', 'SaveBut'));
  rFailed.tick();
  assert.deepEqual(rFailed.saveFailureOf(), {
    via: 'cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2f9',
    saveType: 0,
    keys: ['roomofprey5.sfa'],
    reason: 'rop5-save-storage-refused (setItem returned false)',
  });
  assert.equal(rFailed.popupStateOf()?.failed, true);
  assert.equal(rFailed.popupStateOf()?.saveOutcome?.saved, false);
  assert.ok(rFailed.logOf().some((e) => e.fx === 'save-failure' && e.reason.includes('rop5-save-storage-refused')));

  const rUnmounted = createRoP5FormRouter({ forms, surface: PHONE, save: null });
  rUnmounted.showPage('gameMenu', ['SaveBut']);
  rUnmounted.open('gameMenu');
  tapAt(rUnmounted, rowRect(rUnmounted, 'gameMenu', 'SaveBut'));
  rUnmounted.tick();
  assert.equal(rUnmounted.saveFailureOf()?.reason, 'rop5-router-save-unmounted');
  assert.equal(rUnmounted.popupStateOf()?.failed, true);
  assert.equal(rUnmounted.popupStateOf()?.saveOutcome?.saved, false);

  const rGated = createRoP5FormRouter({
    forms,
    surface: PHONE,
    save: () => ({ saved: false, gated: true, saveType: 0, reason: 'rop5-save-gated:guest' }),
  });
  rGated.showPage('gameMenu', ['SaveBut']);
  rGated.open('gameMenu');
  tapAt(rGated, rowRect(rGated, 'gameMenu', 'SaveBut'));
  rGated.tick();
  assert.equal(rGated.saveFailureOf(), null);
  assert.deepEqual(rGated.popupStateOf(), {
    type: 0,
    mode: 2,
    textRow: 43,
    saveOutcome: { saved: false, gated: true, failure: null },
    failed: false,
  });
});

test('router: [p5-S09] P5-C44 (SM-008) StoryBut -> popup 9 YES runs EventProc_LoadingBtn and queues loadRequest; NO stays on gameMenu', async () => {
  assert.equal(ROP5_POPUP_CALLBACKS[9].code, 0x149f98);
  assert.deepEqual(loadingBtnCallback(true).fx, [
    { type: 'dead', screen: 'gameMenu' },
    { type: 'load-data', loadType: 1, arg: 0, via: 'EventProc_LoadingBtn @0x149f98' },
    { type: 'game-state', state: 4, arg: 1 },
  ]);
  assert.deepEqual(loadingBtnCallback(false).fx, []);

  const forms = await routerForms();
  const { router } = makeRouter({ forms });
  router.showPage('gameMenu', ['StoryBut']);
  router.showPage('popup', ['LeftButton', 'RightButton']);
  router.open('gameMenu');
  tapAt(router, rowRect(router, 'gameMenu', 'StoryBut'));
  assert.deepEqual(
    router.stackOf().map((f) => [f.screen, f.popupType]),
    [['gameMenu', null], ['popup', 9]],
  );

  // YES -> popup closes + EventProc_LoadingBtn closes gameMenu and queues loadRequest
  tapAt(router, rowRect(router, 'popup', 'LeftButton'));
  assert.deepEqual(router.stackOf(), []);
  assert.deepEqual(router.takeLoadRequest(), {
    loadType: 1,
    arg: 0,
    gameState: 4,
    via: 'EventProc_LoadingBtn @0x149f98',
  });
  assert.equal(router.takeLoadRequest(), null);
  assert.ok(router.logOf().some((e) => e.fx === 'popup-callback' && e.type === 9 && e.yes === true));

  // NO -> popup closes, gameMenu stays, no loadRequest
  router.open('gameMenu');
  tapAt(router, rowRect(router, 'gameMenu', 'StoryBut'));
  tapAt(router, rowRect(router, 'popup', 'RightButton'));
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['gameMenu']);
  assert.equal(router.takeLoadRequest(), null);
});

test('router: [p5-S10] P5-C14 menu family anchored rests, options mode bank, native hops, SM-004 Cancel close, and unknown-push refusal', async () => {
  const forms = await routerForms();
  const r960 = createRoP5FormRouter({
    forms,
    surface: { width: 960, height: 640 },
    save: () => ({ saved: true }),
  });

  // 1. Anchored rests at W960 (§1.3d)
  const rectMap = (rows) => Object.fromEntries(rows.map((r) => [r.panel, [r.rect.x, r.rect.y, r.rect.w, r.rect.h]]));
  r960.open('gameMenu');
  assert.deepEqual(rectMap(r960.rowsOf('gameMenu')), {
    CancelBut: [820, 0, 140, 140],
    SaveBut: [570, 0, 193, 92],
    StoryBut: [593, 92, 187, 70],
    CollBut: [652, 162, 189, 118],
    SystemBut: [841, 176, 119, 144],
  });
  r960.close();
  r960.open('menu');
  assert.deepEqual(rectMap(r960.rowsOf('menu')), {
    OptionBtn: [223, 264, 140, 140],
    HelpBtn: [423, 264, 140, 140],
    MainMenuBtn: [623, 264, 140, 140],
    CancelBtn: [857, 0, 103, 98],
  });
  r960.close();

  // 2. Options mode rows + anchored rests at W960. Native Form 14 has no
  // synthetic OptionTab_* strip: bottom-left GamePlayBtnA/SoundBtnA switch
  // mode 0 (gameplay + account rows) and mode 1 (sound rows).
  r960.open('options');
  assert.equal(r960.optionStateOf().mode, 0);
  assert.deepEqual(r960.rowsOf('options').map((r) => r.panel), [...ROP5_OPTION_MODE_ROWS[0]]);
  assert.ok(!r960.rowsOf('options').some((r) => /^OptionTab_/.test(String(r.panel))),
    'mode 0 emits no synthetic OptionTab_* rows');
  assert.deepEqual(rectMap(r960.rowsOf('options')), {
    GamePlay_Line1_LBtn: [448, 197, 205, 60],
    GamePlay_Line1_RBtn: [653, 197, 205, 60],
    GamePlay_Line2_LBtn: [448, 258, 205, 60],
    GamePlay_Line2_RBtn: [653, 258, 205, 60],
    Touch_LogoutBtn: [396, 332, 320, 70],
    Touch_WithdrawalBtn: [583, 462, 135, 51],
    Touch_CustomerCenterBtn: [387, 462, 135, 51],
    CancelBtn: [857, 0, 103, 98],
    DefaultBtn: [791, 576, 169, 64],
    SoundBtnA: [0, 539, 150, 80],
  });

  tapAt(r960, rowRect(r960, 'options', 'SoundBtnA'));
  assert.equal(r960.optionStateOf().mode, 1);
  assert.deepEqual(r960.rowsOf('options').map((r) => r.panel), [...ROP5_OPTION_MODE_ROWS[1]]);
  assert.ok(!r960.rowsOf('options').some((r) => /^OptionTab_/.test(String(r.panel))),
    'mode 1 emits no synthetic OptionTab_* rows');
  assert.deepEqual(rectMap(r960.rowsOf('options')), {
    Sound_Line1_LBtn: [448, 232, 205, 60],
    Sound_Line1_RBtn: [653, 232, 205, 60],
    Sound_Line2_LBtn: [448, 293, 205, 60],
    Sound_Line2_RBtn: [653, 293, 205, 60],
    Sound_Line3_LBtn: [448, 354, 205, 60],
    Sound_Line3_RBtn: [653, 354, 205, 60],
    CancelBtn: [857, 0, 103, 98],
    DefaultBtn: [791, 576, 169, 64],
    GamePlayBtnA: [0, 444, 150, 80],
  });

  tapAt(r960, rowRect(r960, 'options', 'GamePlayBtnA'));
  assert.equal(r960.optionStateOf().mode, 0);

  // 3. [P5-G27] push has a deterministic offline default (0): the toggle
  // lands instead of throwing unknown-push.
  tapAt(r960, rowRect(r960, 'options', 'GamePlay_Line2_RBtn'));
  assert.equal(r960.optionStateOf().push, 1, 'push toggles from the deterministic 0 default');
  assert.ok(!r960.logOf().some((e) => e.fx === 'refusal' && e.reason === 'options:unknown-push'));
  r960.close();

  // 4. Hops: gameMenu -> SystemBut -> ['menu'] -> OptionBtn -> ['options'] -> CancelBtn -> ['menu'] -> CancelBtn -> ['gameMenu']
  r960.open('gameMenu');
  tapAt(r960, rowRect(r960, 'gameMenu', 'SystemBut'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['menu']);
  tapAt(r960, rowRect(r960, 'menu', 'OptionBtn'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['options']);
  tapAt(r960, rowRect(r960, 'options', 'CancelBtn'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['menu']);
  tapAt(r960, rowRect(r960, 'menu', 'CancelBtn'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['gameMenu']);

  // [p5-S10 mfix] A-03: CollBut with no collection model keeps the current frame (the destination cannot mount, so
  // the GameMenu is not torn down) + the named note.
  const logBefore = r960.logOf().length;
  tapAt(r960, rowRect(r960, 'gameMenu', 'CollBut'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['gameMenu'], 'a failed collection mount keeps the GameMenu');
  assert.equal(r960.gameMenuStateOf(), ROP5_GAMEMENU_STATE.ACTIVE);
  assert.ok(r960.logOf().some((e) => e.fx === 'note' && e.kind === 'game-state-7-collection-unavailable'));
  assert.ok(!r960.logOf().slice(logBefore).some((e) => e.fx === 'close' && e.screen === 'gameMenu'), 'the GameMenu was never torn down');

  // 5. SM-004 router: open('gameMenu') -> tapAt(CancelBut) -> ['gameMenu'] with gameMenuStateOf() === 3 -> tapAt(SaveBut) does nothing -> 20 ticks -> [], log has game-menu-dead
  r960.close();
  r960.open('gameMenu');
  assert.equal(r960.gameMenuStateOf(), ROP5_GAMEMENU_STATE.ACTIVE);
  tapAt(r960, rowRect(r960, 'gameMenu', 'CancelBut'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['gameMenu']);
  assert.equal(r960.gameMenuStateOf(), ROP5_GAMEMENU_STATE.CLOSING);
  tapAt(r960, rowRect(r960, 'gameMenu', 'SaveBut'));
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['gameMenu'], 'SaveBut gated out while CLOSING');
  for (let i = 0; i < ROP5_GAMEMENU_CLOSE_TICKS - 1; i += 1) r960.tick();
  assert.deepEqual(r960.stackOf().map((f) => f.screen), ['gameMenu'], 'still closing one tick before OnSpriteEnd');
  r960.tick();
  assert.deepEqual(r960.stackOf(), []);
  assert.equal(r960.gameMenuStateOf(), null);
  assert.ok(r960.logOf().some((e) => e.fx === 'game-menu-dead'));
});

test('router: [p5-S10] P5-C57 options Default confirm on form 59, entry keep across Default, and vib option routing', async () => {
  const forms = await routerForms();
  const W960 = { width: 960, height: 640 };

  assert.equal(ROP5_SMALLPOPUP_CALLBACKS.NoticeDefaultTouched.code, 0x14c998);
  assert.equal(ROP5_SMALLPOPUP_CALLBACKS.NoticeDefaultTouched.textRow, 109);
  const cv = createRoP5ConfirmView({ callback: 'NoticeDefaultTouched' });
  assert.equal(cv.formId, 59);
  assert.deepEqual(roP5ConfirmRows(cv, 960, 640).map((r) => r.panel), [
    'pnlCard', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn',
  ]);
  assert.equal(roP5ConfirmActivate(cv, { panel: 'pnlCard', kind: 'shield' }).view, cv);

  const set = [];
  const played = [];
  const calls = [];
  const r1 = createRoP5FormRouter({
    forms,
    surface: W960,
    audio: {
      setOption: (b, v) => set.push([b, v]),
      playUiSound: (id) => played.push(id),
    },
    save: (req) => { calls.push(req); return { saved: true }; },
  });

  // 1. open('options'); tap SoundBtnA, Sound_Line1_RBtn (bg 50); tap DefaultBtn -> stack ['options', 'confirm'], played ends with 99
  r1.open('options');
  tapAt(r1, rowRect(r1, 'options', 'SoundBtnA'));
  tapAt(r1, rowRect(r1, 'options', 'Sound_Line1_RBtn'));
  assert.equal(r1.optionStateOf().vol.bg, 50);
  tapAt(r1, rowRect(r1, 'options', 'DefaultBtn'));
  assert.deepEqual(r1.stackOf().map((f) => f.screen), ['options', 'confirm']);
  assert.equal(played.at(-1), 99);

  // 2. Confirm rows
  assert.deepEqual(r1.rowsOf('confirm').map((r) => r.panel), [
    'pnlCard', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn',
  ]);

  // 3. LeftBtn (YES) -> stack ['options'], played ends with 124, set ends with [['vib',1],['bg',40],['eff',60],['voice',100]]
  set.length = 0;
  tapAt(r1, rowRect(r1, 'confirm', 'pnlTouch_LeftBtn'));
  assert.deepEqual(r1.stackOf().map((f) => f.screen), ['options']);
  assert.equal(played.at(-1), 124);
  assert.deepEqual(set, [['vib', 1], ['bg', 40], ['eff', 60], ['voice', 100]]);
  assert.deepEqual({ ...r1.optionStateOf().vol }, { bg: 40, eff: 60, voice: 100 });
  assert.ok(r1.logOf().some((e) => (
    e.fx === 'popup-callback'
    && e.name === 'cGameInOptionMenu::CallBack_NoticeDefaultTouched'
    && e.code === 0x14c998
    && e.yes === true
  )));

  // With default state (entry bg 4), reset returns every live byte to its entry value, so CancelBtn saves nothing
  tapAt(r1, rowRect(r1, 'options', 'CancelBtn'));
  assert.deepEqual(calls, []);

  // 4. The entry keep (S08 hand-off): entry snapshot at open has bg level 7 -> Default resets to 4 -> CancelBtn saves type 1
  const calls2 = [];
  const r2 = createRoP5FormRouter({
    forms,
    surface: W960,
    option: createOptionState({ vol: { bg: 70 }, push: 1 }),
    save: (req) => { calls2.push(req); return { saved: true }; },
  });
  r2.open('options');
  tapAt(r2, rowRect(r2, 'options', 'DefaultBtn'));
  tapAt(r2, rowRect(r2, 'confirm', 'pnlTouch_LeftBtn'));
  tapAt(r2, rowRect(r2, 'options', 'CancelBtn'));
  assert.deepEqual(calls2, [{ saveType: 1, via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc22' }]);

  // 5. NO: RightBtn -> 125, optionStateOf() unchanged, no set entries; CloseBtn -> 125, a NO
  r1.open('options');
  tapAt(r1, rowRect(r1, 'options', 'SoundBtnA'));
  tapAt(r1, rowRect(r1, 'options', 'Sound_Line1_RBtn'));
  assert.equal(r1.optionStateOf().vol.bg, 50);
  set.length = 0;
  tapAt(r1, rowRect(r1, 'options', 'DefaultBtn'));
  tapAt(r1, rowRect(r1, 'confirm', 'pnlTouch_RightBtn'));
  assert.deepEqual(r1.stackOf().map((f) => f.screen), ['route', 'options']);
  assert.equal(played.at(-1), 125);
  assert.equal(r1.optionStateOf().vol.bg, 50);
  assert.deepEqual(set, []);

  tapAt(r1, rowRect(r1, 'options', 'DefaultBtn'));
  tapAt(r1, rowRect(r1, 'confirm', 'pnlTouch_CloseBtn'));
  assert.deepEqual(r1.stackOf().map((f) => f.screen), ['route', 'options']);
  assert.equal(played.at(-1), 125);
  assert.equal(r1.optionStateOf().vol.bg, 50);
  assert.deepEqual(set, []);

  // 6. Vib routing: GamePlay_Line1_RBtn -> set gets ['vib', 0]
  tapAt(r1, rowRect(r1, 'options', 'GamePlayBtnA'));
  set.length = 0;
  tapAt(r1, rowRect(r1, 'options', 'GamePlay_Line1_RBtn'));
  assert.deepEqual(set, [['vib', 0]]);
});
