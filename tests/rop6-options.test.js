/** RoP6 (grey-city 2) Option screen (gap G7) proofs.
 *
 * Drives the REAL form-22 blob (public/assets6/blobs/gameui.png/1_21.bin),
 * the REAL sheet bytes (xlsx.png container.bin: SET_07 labels, SET_03 sample
 * rows, SOUND filenames) and the REAL staged audio files through the new
 * option state machine, the option paint ops, and the audio setRoP6Volumes
 * verb. Guest vaddrs cite the pack-6 main binary. Korean strings are carried
 * as \\uXXXX escapes transcribed from getRoP6Text output (ASCII file, zero
 * U+FFFD risk); every escape is asserted against the shipped pool bytes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP6Tables, getRoP6Text, getRoP6SoundFileName } from '../src/game/rop6/tables.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import {
  ROP6_OPTION_ACCOUNT_TITLES,
  ROP6_OPTION_BUTTONS,
  ROP6_OPTION_BYTE_INDEX,
  ROP6_OPTION_FORM_ID,
  ROP6_OPTION_GAME_ROWS,
  ROP6_OPTION_SAMPLES,
  ROP6_OPTION_SOUND_ROWS,
  ROP6_OPTION_STRING_CELLS,
  ROP6_OPTION_TABS,
  ROP6_OPTION_TAB_TEXT,
  RoP6OptionError,
  createRoP6OptionScreen,
  rop6OptionCycleValue,
  rop6OptionSeedSoundValue,
  rop6OptionSoundVolume,
} from '../src/ui/rop6/options.js';
import {
  ROP6_OPTION_CENTER_STYLE,
  ROP6_OPTION_TAB_STYLE,
  ROP6_OPTION_TITLE_STYLE,
  blitRoP6ImageOps,
  countRoP6RasterPx,
  createRoP6Raster,
  optionOps,
} from '../src/render/rop6/options-paint.js';
import {
  ROP6_BUSES,
  ROP6_OPT_VIB,
  ROP6_OPTION_VOLUME_ADDR,
  ROP6_VOLUME_DEFAULTS,
  createRoP6AudioController,
  setRoP6Volumes,
} from '../src/game/rop6/audio.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FORM = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_21.bin');
const IMGB = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin');
const XLSX = path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin');
const AUDIO = path.join(ROOT, 'public', 'assets6', 'audio');

const fb = new Uint8Array(fs.readFileSync(FORM));
const ib = new Uint8Array(fs.readFileSync(IMGB));
const form = parseRoP6Form(fb, { formIndex: 21 });
const els = rop6UiFormElements(fb, ib, form);
const byName = new Map(els.map((e) => [e.name, e]));

const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX)));
const s7 = tables.sheets.SET_07.rows;
const s7dv = new DataView(s7.buffer, s7.byteOffset, s7.byteLength);
const cellPool = (off) => s7dv.getUint32(off, true);
const cellText = (off) => getRoP6Text(tables, cellPool(off));

// Transcribed getRoP6Text output (pool offsets asserted below, so any
// transcription slip fails loudly instead of passing quietly).
const T = {
  vol50: '50',
  vol60: '60',
  vol100: '100',
  tabGame: '게임일반',
  tabSound: '사운드',
  tabNet: '네트워크',
  tabAccount: '계정설정',
  vib: '진동',
  vibOff: '진동 없음',
  vibOn: '진동 있음',
  push: '게임 알림',
  pushOff: '메시지 수신 거부',
  pushOn: '메시지 수신',
  screen: '화면 표시',
  rate0: '5:3 기본비',
  rate1: '화면 맞춤',
  bgm: '배경음 크기',
  eff: '효과음 크기',
  voice: '음성 크기',
  off: 'OFF',
  accId: '유저 ID',
  accMail: '이메일 주소',
  accPw: '패스워드',
  accPwRe: '패스워드(재입력)',
  defGame: '게임 진행 탭의 설정을 기본으로 되돌리시겠습니까?',
  defSound: '사운드 탭의 설정을 기본으로 되돌리시겠습니까?',
  exit: '메인메뉴로 나가시겠습니까?',
};

const strings = () => ({
  tab: [T.tabGame, T.tabSound, T.tabNet, T.tabAccount],
  gameTitle: [T.vib, T.push, T.screen],
  gameLabels: [[T.vibOff, T.vibOn], [T.pushOff, T.pushOn], [T.rate0, T.rate1]],
  soundTitle: [T.bgm, T.eff, T.voice],
  soundZero: T.off,
  accountTitle: [T.accId, T.accMail, T.accPw, T.accPwRe],
  defaultGame: T.defGame,
  defaultSound: T.defSound,
  exit: '메인메뉴로 나가시겠습니까?',
});

// Fresh-install payload: InitOption @0x153260 (SetOptDefVal(-1) @0x153268,
// push=1 @0x153284, rateGate/span=0): vib=1, push=1, 29dd=0, fullview=1,
// vols=atoi xls (50/60/100), span=0.
const FRESH = [1, 1, 0, 1, 50, 60, 100, 0, 0];

test('P6-CE form identity: blob 1_21.bin is form 22 with 133 named elements', () => {
  assert.equal(ROP6_OPTION_FORM_ID, 22);
  assert.equal(form.formId, 22);
  assert.equal(els.length, 133);
});

test('P6-CE SET_07 cells: pool offsets + exact strings', () => {
  const cases = [
    [0x18, 205352, T.vol50], [0x1c, 205355, T.vol60], [0x20, 205358, T.vol100],
    [0xb4, 205953, T.tabGame], [0xbc, 205979, T.tabSound],
    [0xb8, 205966, T.tabNet], [0xc0, 205989, T.tabAccount],
    [0xc4, 206002, T.vib], [0xc8, 206009, T.vibOff], [0xcc, 206023, T.vibOn],
    [0xd0, 206037, T.push], [0xd4, 206051, T.pushOff], [0xd8, 206075, T.pushOn],
    [0xdc, 206092, T.screen], [0xe0, 206106, T.rate0], [0xe4, 206120, T.rate1],
    [0xe8, 206134, T.bgm], [0xec, 206151, T.eff], [0xf0, 206168, T.voice],
    [0xf4, 206182, T.off],
    [0xf8, 206186, T.accId], [0xfc, 206196, T.accMail],
    [0x100, 206213, T.accPw], [0x104, 206226, T.accPwRe],
    [0x118, 206683, T.defGame], [0x11c, 206753, T.defSound], [0x120, 206819, T.exit],
  ];
  for (const [off, pool, text] of cases) {
    assert.equal(cellPool(off), pool, `SET_07[+0x${off.toString(16)}] pool`);
    assert.equal(cellText(off), text, `SET_07[+0x${off.toString(16)}] text`);
  }
  assert.deepEqual([...ROP6_OPTION_STRING_CELLS.volumeDefault], [0x18, 0x1c, 0x20]);
});

test('P6-CE geometry: every touch rect matches its named blob element', () => {
  const check = (name, rect, blob) => {
    const e = byName.get(name);
    assert.ok(e, `blob element ${name} exists`);
    assert.equal(e.offset, blob, `${name} blob offset`);
    assert.deepEqual({ x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }, { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, `${name} rect`);
  };
  ROP6_OPTION_TABS.forEach((t, i) => check(`m_pnlTouch_TabBtn${i}`, t.rect, t.blob));
  ROP6_OPTION_TAB_TEXT.forEach((r, i) => check(`m_pnlTabBtn${i}_TextArea`, r, r.blob));
  ROP6_OPTION_GAME_ROWS.forEach((r) => {
    check(`m_pnlGameOp_List${r.row}_Title`, r.title, r.blobs.title);
    check(`m_pnlGameOp_List${r.row}_CenterText`, r.center, r.blobs.center);
    check(`m_pnlTouch_GameOp_List${r.row}_LBtn`, r.touchL, r.blobs.touchL);
    check(`m_pnlTouch_GameOp_List${r.row}_RBtn`, r.touchR, r.blobs.touchR);
  });
  ROP6_OPTION_SOUND_ROWS.forEach((r) => {
    check(`m_pnlSoundOp_List${r.row}_Title`, r.title, r.blobs.title);
    check(`m_pnlSoundOp_List${r.row}_CenterText`, r.center, r.blobs.center);
    check(`m_pnlTouch_SoundOp_List${r.row}_LBtn`, r.touchL, r.blobs.touchL);
    check(`m_pnlTouch_SoundOp_List${r.row}_RBtn`, r.touchR, r.blobs.touchR);
  });
  const B = ROP6_OPTION_BUTTONS;
  check('m_pnlTouch_DefaultBtn', B.defaultBtn, 7636);
  check('m_pnlTouch_DefaultBtn_Center', B.defaultCenter, 7668);
  check('m_pnlTouch_MainMenuBtn', B.mainMenu, 7732);
  check('m_pnlTouch_CancelBtn', B.cancel, 7764);
  check('m_pnlTouch_CollaboBtn', B.collabo, 7796);
  check('m_pnlTouch_NetworkOp_CSBtn', B.cs, 3604);
  check('m_pnlTouch_NetworkOp_WithdrawBtn', B.withdraw, 3636);
  check('m_pnlTouchUserID_CopyBtn', B.userIdCopy, 3668);
  check('m_pnlTouch_Account_ID_CopyBtn', B.accountIdCopy, 6456);
  check('m_pnlTouch_Account_Mail_InputBtn', B.accountMail, 6488);
  check('m_pnlTouch_Account_PW_InputBtn', B.accountPw, 6520);
  check('m_pnlTouch_Account_PWRe_InputBtn', B.accountPwRe, 6552);
  check('m_pnlTouch_Account_SetBtn', B.accountSet, 6584);
  const accNames = ['m_pnlAccount_ID_Title', 'm_pnlAccount_Mail_Title', 'm_pnlAccount_PW_Title', 'm_pnlAccount_PWRe_Title'];
  ROP6_OPTION_ACCOUNT_TITLES.forEach((r, i) => check(accNames[i], r, r.blob));
  // List3 ships in the blob (dead on device — no [+0x30], never shown).
  assert.ok(byName.get('m_pnlTouch_GameOp_List3_LBtn'), 'List3 L touch ships (dead)');
  assert.ok(byName.get('m_pnlTouch_GameOp_List3_RBtn'), 'List3 R touch ships (dead)');
  assert.ok(!byName.get('m_pnlTouch_NetworkOp_LogoutBtn'), 'logout has no touch panel (dead)');
  assert.ok(!byName.get('m_pnlTouch_HelpBtn') || byName.get('m_pnlTouch_HelpBtn').rect.w === 1, 'help touch is 1x1 (vestigial)');
});

test('P6-CE samples: SET_03 rows 60/62/64 name shipped files', () => {
  const s3 = tables.sheets.SET_03.rows;
  const dv = new DataView(s3.buffer, s3.byteOffset, s3.byteLength);
  assert.equal(tables.sheets.SET_03.stride, 12);
  for (const s of ROP6_OPTION_SAMPLES) {
    const name = getRoP6Text(tables, dv.getUint32(s.set03 * 12, true));
    assert.equal(name, s.name, `SET_03 row ${s.set03} name`);
    const id = dv.getInt16(s.set03 * 12 + 4, true);
    assert.equal(id, s.id, `SET_03 row ${s.set03} s16@+4`);
    assert.equal(getRoP6SoundFileName(tables, s.id), s.file, `sound ${s.id} file`);
    assert.ok(fs.existsSync(path.join(AUDIO, s.file)), `staged ${s.file}`);
  }
});

test('P6-CE seeds: fresh payload gives game [1,1,1] + sound [5,6,10], clean', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  assert.equal(scr.tab, 0);
  assert.equal(scr.dirty(), false);
  const snap = scr.snapshot();
  assert.deepEqual(snap.game.map((r) => r.value), [1, 1, 1]);
  assert.deepEqual(snap.sound.map((r) => r.value), [5, 6, 10]);
  assert.deepEqual(snap.game.map((r) => r.label), [T.vibOn, T.pushOn, T.rate1]);
  assert.deepEqual(snap.sound.map((r) => r.label), ['5', '6', '10']);
  assert.deepEqual([...scr.bytes()], FRESH);
});

test('P6-CE seed rule: clamp(trunc(s8/10)) over the whole byte range', () => {
  assert.equal(rop6OptionSeedSoundValue(0), 0);
  assert.equal(rop6OptionSeedSoundValue(50), 5);
  assert.equal(rop6OptionSeedSoundValue(100), 10);
  assert.equal(rop6OptionSeedSoundValue(127), 10);
  assert.equal(rop6OptionSeedSoundValue(250), 0); // s8 -6 -> trunc -> 0
  assert.equal(rop6OptionSeedSoundValue(255), 0); // s8 -1 -> 0
  assert.equal(rop6OptionSeedSoundValue(128), 0); // s8 -128 -> clamp 0
  assert.equal(rop6OptionCycleValue(0, 11, 'L'), 10);
  assert.equal(rop6OptionCycleValue(10, 11, 'R'), 0);
  assert.equal(rop6OptionCycleValue(0, 2, 'L'), 1);
  assert.equal(rop6OptionCycleValue(1, 2, 'R'), 0);
  assert.equal(rop6OptionSoundVolume(0), 0);
  assert.equal(rop6OptionSoundVolume(10), 100);
});

test('P6-CE sound row: L/R step 10, sample intent, wrap both ends', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  scr.tap(400, 40); // sound tab (386..578)
  assert.equal(scr.tab, 1);
  let out = scr.tap(500, 250); // bgm L (481..764 x 238..312)
  assert.equal(out[0].type, 'option-row');
  assert.deepEqual([out[0].tab, out[0].row, out[0].dir, out[0].value, out[0].label], ['sound', 0, 'L', 4, '4']);
  assert.equal(out[1].type, 'option-volumes');
  assert.deepEqual([out[1].bgm, out[1].eff, out[1].voice], [40, 60, 100]);
  assert.equal(out[2].type, 'option-sample');
  assert.deepEqual([out[2].bus, out[2].id, out[2].file], [0, 446, 's446.mp3']);
  assert.equal(scr.dirty(), true);
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.bgm], 40);
  // R twice: 4 -> 5 -> 6 (eff row untouched).
  scr.tap(900, 250);
  out = scr.tap(900, 250);
  assert.equal(out[0].value, 6);
  assert.equal(out[1].bgm, 60);
  // Wrap: drive bgm to 10 then R -> 0 (OFF, vol 0).
  for (let i = 0; i < 4; i += 1) scr.tap(900, 250);
  assert.equal(scr.snapshot().sound[0].value, 10);
  out = scr.tap(900, 250);
  assert.deepEqual([out[0].value, out[0].label, out[1].bgm], [0, T.off, 0]);
  // And L at 0 wraps back to 10 (vol 100).
  out = scr.tap(500, 250);
  assert.deepEqual([out[0].value, out[0].label, out[1].bgm], [10, '10', 100]);
});

test('P6-CE game rows: vib/push bytes, push report, screen arm (no byte write)', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  let out = scr.tap(500, 250); // vib L: 1 -> 0
  assert.deepEqual([out[0].value, out[0].label], [0, T.vibOff]);
  assert.deepEqual(out[1], { type: 'option-vib', enabled: false });
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.vib], 0);
  out = scr.tap(500, 350); // push L: 1 -> 0
  assert.deepEqual([out[0].value, out[0].label], [0, T.pushOff]);
  assert.deepEqual(out[1], { type: 'option-push', enabled: false });
  assert.deepEqual(out[2], { type: 'option-push-report', enabled: false });
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.push], 0);
  out = scr.tap(900, 450); // screen R: 1 -> wrap 0; byte NOT written by the handler
  assert.deepEqual([out[0].value, out[0].label], [0, T.rate0]);
  assert.deepEqual(out[1], { type: 'option-screen-rate' });
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.fullview], 1);
  assert.equal(scr.dirty(), true);
  // Untouched bytes are preserved verbatim.
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.rateGate], 0);
  assert.equal(scr.bytes()[7], 0);
  assert.equal(scr.bytes()[8], 0);
});

test('P6-CE tabs: all four switch with the tab click; List3 taps miss', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  for (const [x, tab, key] of [[250, 0, 'game'], [400, 1, 'sound'], [600, 2, 'network'], [800, 3, 'account']]) {
    const out = scr.tap(x, 40);
    assert.equal(scr.tab, tab);
    assert.deepEqual(out[0], { type: 'option-tab', tab, key, sound: 'option_menu_tab_btn' });
  }
  scr.tap(250, 40);
  assert.deepEqual(scr.tap(500, 560), []); // List3 L (dead: no handler, never shown)
  assert.deepEqual(scr.tap(900, 560), []); // List3 R
  assert.deepEqual(scr.tap(300, 700), []); // empty chrome (left of DefaultBtn)
});

test('P6-CE defaults: modal confirm, game resets vib+fullview, sound resets vols', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: [0, 0, 0, 0, 10, 20, 30, 7, 8], strings: strings() });
  let out = scr.tap(450, 690); // DefaultBtn (406..687 x 655..743)
  assert.deepEqual(out, [{ type: 'option-popup-open', kind: 'default-game', text: T.defGame }]);
  assert.deepEqual(scr.popup, { kind: 'default-game', text: T.defGame });
  assert.deepEqual(scr.tap(500, 250), []); // modal: row taps swallowed
  out = scr.answerPopup(false);
  assert.deepEqual(out, [{ type: 'option-popup-dismissed', kind: 'default-game' }]);
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.vib], 0);
  scr.tap(450, 690);
  out = scr.answerPopup(true);
  assert.deepEqual(out[0], { type: 'option-default-applied', tab: 0, vib: 1, fullview: 1 });
  assert.deepEqual(out[1], { type: 'option-fullview', fullview: 1 });
  assert.deepEqual(scr.snapshot().game.map((r) => r.value), [1, 0, 1]); // push untouched
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.push], 0);
  assert.equal(scr.dirty(), true); // snapshots NOT reseeded -> close saves
  scr.tap(400, 40); // sound tab
  scr.tap(450, 690);
  out = scr.answerPopup(true);
  assert.deepEqual(out[0], { type: 'option-default-applied', tab: 1, bgm: 50, eff: 60, voice: 100 });
  assert.deepEqual(out[1], { type: 'option-volumes', bgm: 50, eff: 60, voice: 100 });
  assert.deepEqual(scr.snapshot().sound.map((r) => r.value), [5, 6, 10]);
  scr.tap(600, 40); // network tab: no default button visible
  assert.deepEqual(scr.tap(450, 690), []);
});

test('P6-CE exit + close: popup text, dirty flag, standalone rules, back key', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  let out = scr.tap(750, 690); // MainMenuBtn (711..992 x 655..743)
  assert.deepEqual(out, [{ type: 'option-popup-open', kind: 'exit-main', text: T.exit }]);
  out = scr.answerPopup(true);
  assert.deepEqual(out, [{ type: 'option-exit-main', dirty: false }]);
  scr.tap(500, 250); // dirty the screen (vib 1 -> 0)
  out = scr.tap(100, 50); // collabo covers the band in-game (cancel hidden)
  assert.deepEqual(out, [{ type: 'option-refused', name: 'option-collabo-url', blob: 7796 }]);
  // In-game Cancel is hidden AND inert (cbnz [0x2bc] -> return @0x17a586):
  // even the collabo-free strip misses.
  assert.deepEqual(scr.tap(-2, 100), []);
  assert.deepEqual(scr.back(), [{ type: 'option-close', dirty: true }]);

  const solo = createRoP6OptionScreen({ mode: 'standalone', option9: FRESH, strings: strings() });
  assert.deepEqual(solo.tap(-2, 100), [{ type: 'option-close', dirty: false }]); // cancel closes standalone
  assert.deepEqual(solo.tap(100, 50), [{ type: 'option-close', dirty: false }]); // collabo hidden: cancel wins
  assert.deepEqual(solo.tap(900, 690), []); // mainmenu hidden standalone (900 misses Center 552..833)
  assert.deepEqual(solo.back(), [{ type: 'option-close', dirty: false }]); // back exits
  solo.tap(500, 250);
  assert.deepEqual(solo.tap(-2, 100), [{ type: 'option-close', dirty: true }]); // dirty close
  assert.deepEqual(solo.back(), [{ type: 'option-close', dirty: true }]);
  solo.tap(600, 40); // network tab: cancel survives the hide leg standalone
  assert.deepEqual(solo.tap(-2, 100), [{ type: 'option-close', dirty: true }]);
  solo.tap(250, 40); // back to the game tab for the default-button probe below
  const soloDef = solo.tap(600, 690); // DefaultBtn_Center (552..833)
  assert.equal(soloDef[0].type, 'option-popup-open');
  // canExitToMain=false (legacy QA override of the [0x56c]==0 leg) hides the
  // exit in-game; the device gate is createArg ([0x56c], P6-C26 router test).
  const gated = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), canExitToMain: false });
  assert.deepEqual(gated.tap(750, 690), []);
});

test('P6-CE refused shells + copies never throw; garbage seeds stay safe', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  scr.tap(600, 40);
  assert.deepEqual(scr.tap(600, 300), [{ type: 'option-refused', name: 'option-cs-webview', blob: 3604 }]);
  assert.deepEqual(scr.tap(600, 400), [{ type: 'option-refused', name: 'option-withdraw-form', blob: 3636 }]);
  assert.deepEqual(scr.tap(1000, 520), [{ type: 'option-copy', field: 'network-userid' }]);
  scr.tap(800, 40);
  assert.deepEqual(scr.tap(600, 140), [{ type: 'option-copy', field: 'account-id' }]);
  assert.deepEqual(scr.tap(600, 220), [{ type: 'option-refused', name: 'option-account-server', blob: 6488 }]);
  assert.deepEqual(scr.tap(600, 300), [{ type: 'option-refused', name: 'option-account-server', blob: 6520 }]);
  assert.deepEqual(scr.tap(600, 380), [{ type: 'option-refused', name: 'option-account-server', blob: 6552 }]);
  assert.deepEqual(scr.tap(600, 470), [{ type: 'option-refused', name: 'option-account-server', blob: 6584 }]);
  // Garbage seeds: no crash, OnDraw guard hides the label, L/R still cycle.
  const g = createRoP6OptionScreen({ mode: 'ingame', option9: [7, 0, 0, 0, 250, 60, 100, 0, 0], strings: strings() });
  const snap = g.snapshot();
  assert.equal(snap.game[0].value, 7);
  assert.equal(snap.game[0].label, null);
  assert.equal(snap.sound[0].value, 0);
  assert.equal(snap.sound[0].label, T.off);
  const out = g.tap(500, 250); // vib L: 7 -> 6, device-exact (no clamp)
  assert.equal(out[0].value, 6);
  assert.deepEqual(out[1], { type: 'option-vib', enabled: false });
});

test('P6-CE errors are named (bad mode / payload / strings / popup)', () => {
  assert.throws(() => createRoP6OptionScreen({ mode: 'x', option9: FRESH, strings: strings() }), (e) => e instanceof RoP6OptionError && e.kind === 'bad-mode');
  assert.throws(() => createRoP6OptionScreen({ mode: 'ingame', option9: [1, 2], strings: strings() }), (e) => e.kind === 'bad-option9');
  assert.throws(() => createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: {} }), (e) => e.kind === 'no-strings');
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  assert.throws(() => scr.answerPopup(true), (e) => e.kind === 'no-popup');
});

test('P6-CE paint: game tab texts carry exact strings + styles', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  const ops = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const texts = ops.filter((o) => o.t === 'text');
  // 4 tab titles + 3 row titles + 3 center labels.
  assert.equal(texts.length, 10);
  const tabTexts = texts.slice(0, 4);
  assert.deepEqual(tabTexts.map((t) => t.str), [T.tabGame, T.tabSound, T.tabNet, T.tabAccount]);
  assert.deepEqual(tabTexts.map((t) => t.color), [ROP6_OPTION_TAB_STYLE.active, ROP6_OPTION_TAB_STYLE.inactive, ROP6_OPTION_TAB_STYLE.inactive, ROP6_OPTION_TAB_STYLE.inactive]);
  // [p6-TXT] RC2-04: tab text = font slot 1 = 28 px (theater OnDraw_TabBtnText
  // @0x1cc164: SetNOLFontColor(1,..) @0x1cc1a0; DrawString(w>>1, h>>1, w, 0x12)
  // @0x1cc1bc-ce) - the old 18 was that align byte 0x12.
  assert.ok(tabTexts.every((t) => t.size === 28 && t.slot === 1 && t.align === 'center'));
  // Tab title centers = TextArea panel centers (214+77, 23+17) etc.
  assert.deepEqual([tabTexts[0].cx, tabTexts[0].cy], [214 + 77, 23 + 17]);
  // [p6-TXT] titles = slot 0 = 38 px, RIGHT-aligned at the panel's right edge
  // (OnDraw_GameOption_Title theater @0x1cc1e0: SetNOLFontColor(0, 0xff818fa1)
  // @0x1cc20e-20; DrawString(w, h>>1, w, 0x14) @0x1cc22e-40); 20 was 0x14.
  const titles = texts.filter((t) => t.color === ROP6_OPTION_TITLE_STYLE.color);
  assert.deepEqual(titles.map((t) => t.str), [T.vib, T.push, T.screen]);
  assert.ok(titles.every((t) => t.size === 38 && t.slot === 0 && t.align === 'right'));
  assert.deepEqual(titles.map((t) => t.cx), ROP6_OPTION_GAME_ROWS.map((g) => g.title.x + g.title.w));
  assert.deepEqual(titles.map((t) => t.cy), ROP6_OPTION_GAME_ROWS.map((g) => g.title.y + (g.title.h >> 1)));
  assert.equal(ROP6_OPTION_TITLE_STYLE.color, 0xff818fa1);
  // [p6-TXT] centre labels = slot 0 = 38 px (@0x1cc250: SetNOLFontColor(0,
  // 0xff4b5868) @0x1cc288-9e; DrawString(w>>1, h>>1, w, 0x12) @0x1cc2ac-bc).
  const centers = texts.filter((t) => t.size === 38 && t.slot === 0 && t.color === ROP6_OPTION_CENTER_STYLE.color);
  assert.deepEqual(centers.map((t) => t.str), [T.vibOn, T.pushOn, T.rate1]);
  assert.equal(ROP6_OPTION_CENTER_STYLE.color, 0xff4b5868);
  // Sound tab: titles + numeric labels (OFF at 0).
  scr.tap(400, 40);
  scr.tap(900, 250); // bgm 5 -> 6
  const ops2 = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const texts2 = ops2.filter((o) => o.t === 'text');
  assert.deepEqual(texts2.filter((t) => t.size === 38 && t.align === 'right').map((t) => t.str), [T.bgm, T.eff, T.voice]);
  assert.deepEqual(texts2.filter((t) => t.size === 38 && t.color === 0xff4b5868).map((t) => t.str), ['6', '6', '10']);
  // Garbage value: the OnDraw guard draws NO center text for that row.
  const g = createRoP6OptionScreen({ mode: 'ingame', option9: [7, 0, 0, 0, 50, 60, 100, 0, 0], strings: strings() });
  const ops3 = optionOps({ shot: g.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  assert.equal(ops3.filter((o) => o.t === 'text').length, 9); // one center label missing
});

test('P6-CE paint: account tab paints the 4 field titles; network stays strip-only', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  scr.tap(800, 40); // account tab
  const ops = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 8); // 4 tab titles + 4 field titles (echoes refused: runtime)
  const titles = texts.filter((t) => t.color === 0xff818fa1);
  assert.deepEqual(titles.map((t) => t.str), [T.accId, T.accMail, T.accPw, T.accPwRe]);
  // [p6-TXT] the account titles take the same title leg (theater
  // OnDraw_AccountOption_Title @0x1cc3b8: SetNOLFontColor(0, 0xff818fa1)
  // @0x1cc3e6-f8; DrawString(w, h>>1, w, 0x14) @0x1cc406-18): slot 0, 38 px,
  // right-aligned at the panel's right edge, v-centred.
  assert.ok(titles.every((t) => t.size === 38 && t.slot === 0 && t.align === 'right'));
  assert.ok(titles.every((t) => t.cite === 'OnDraw_AccountOption_Title @0x17adb5'));
  assert.deepEqual(titles.map((t) => [t.cx, t.cy]), ROP6_OPTION_ACCOUNT_TITLES.map((b) => [b.x + b.w, b.y + (b.h >> 1)]));
  assert.deepEqual([titles[0].cy, titles[3].cy], [119 + 22, 358 + 22]);
  const accMarkers = ops.filter((o) => o.t === 'marker' && String(o.cite).startsWith('account-title-box'));
  assert.equal(accMarkers.length, 4);
  // Network tab: strip-only — zero OnDraw_Network* symbols exist; its panels
  // show runtime strings (recorded, not omitted).
  scr.tap(600, 40);
  const opsN = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  assert.equal(opsN.filter((o) => o.t === 'text').length, 4);
});

test('P6-CE paint: sprite-state per mode/tab; markers land pixels (blank fails)', () => {
  const ing = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  const ops = optionOps({ shot: ing.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const states = Object.fromEntries(ops.filter((o) => o.t === 'sprite-state').map((o) => [o.name, [o.visible, o.state]]));
  assert.deepEqual(states, {
    m_sgDefaultBtn: [true, 1], m_sgDefaultBtn_Center: [false, 0], m_sgMainMenuBtn: [true, 1], m_sgCancelBtn: [false, 0],
  });
  ing.tap(600, 40); // network tab: bottom bar hides; cancel hidden in-game
  const opsN = optionOps({ shot: ing.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const statesN = Object.fromEntries(opsN.filter((o) => o.t === 'sprite-state').map((o) => [o.name, [o.visible, o.state]]));
  assert.deepEqual(statesN, {
    m_sgDefaultBtn: [false, 0], m_sgDefaultBtn_Center: [false, 0], m_sgMainMenuBtn: [false, 0], m_sgCancelBtn: [false, 0],
  });
  const solo = createRoP6OptionScreen({ mode: 'standalone', option9: FRESH, strings: strings() });
  const opsS = optionOps({ shot: solo.snapshot(), strings: strings(), view: { mode: 'standalone' } });
  const statesS = Object.fromEntries(opsS.filter((o) => o.t === 'sprite-state').map((o) => [o.name, [o.visible, o.state]]));
  assert.deepEqual(statesS, {
    m_sgDefaultBtn: [false, 0], m_sgDefaultBtn_Center: [true, 1], m_sgMainMenuBtn: [false, 0], m_sgCancelBtn: [true, 1],
  });
  solo.tap(600, 40); // network tab standalone: cancel survives the hide leg
  const opsSN = optionOps({ shot: solo.snapshot(), strings: strings(), view: { mode: 'standalone' } });
  const cancelSN = opsSN.filter((o) => o.t === 'sprite-state' && o.name === 'm_sgCancelBtn');
  assert.deepEqual(cancelSN.map((o) => [o.visible, o.state]), [[true, 1]]);
  // Pixels: markers fill the device's own placement boxes.
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ImageOps(ops, {}, raster);
  assert.equal(out.texts.length, 10);
  const px = countRoP6RasterPx(raster);
  assert.ok(px > 20000, `markers land pixels, got ${px}`);
  // Every marker box lies inside the 1280x768 view — except cancel, whose own
  // blob rect starts at x=-3 (the raster clips it, like the device).
  for (const o of ops.filter((m) => m.t === 'marker')) {
    assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= 1280 && o.y + o.h <= 768, 'marker in view');
  }
  const soloRaster = createRoP6Raster(1280, 768);
  blitRoP6ImageOps(opsS, {}, soloRaster);
  const cancelMark = opsS.filter((o) => o.t === 'marker' && String(o.cite).startsWith('cancel-touch-box'));
  assert.equal(cancelMark.length, 1);
  assert.equal(cancelMark[0].x, -3); // device-exact blob rect, clipped on blit
  const soloNoCancel = opsS.filter((o) => !(o.t === 'marker' && String(o.cite).startsWith('cancel-touch-box')));
  const r2 = createRoP6Raster(1280, 768);
  blitRoP6ImageOps(soloNoCancel, {}, r2);
  assert.equal(countRoP6RasterPx(soloRaster) - countRoP6RasterPx(r2), 132 * 106); // clipped box lands exactly
  // A blank op list paints nothing — the pixel assertion above is not vacuous.
  const blank = createRoP6Raster(1280, 768);
  blitRoP6ImageOps([], {}, blank);
  assert.equal(countRoP6RasterPx(blank), 0);
});

test('P6-CE audio: setRoP6Volumes in-game re-mixes stored vols', () => {
  assert.deepEqual({ ...ROP6_VOLUME_DEFAULTS }, { bgm: 50, eff: 60, voice: 100 });
  assert.deepEqual({ ...ROP6_OPTION_VOLUME_ADDR }, { bgm: 0x329de, eff: 0x329df, voice: 0x329e0 });
  const made = [];
  const ctl = createRoP6AudioController({
    tables,
    createAudioElement: ({ key }) => { const el = { key, volume: 1, src: '', loop: false }; made.push(el); return el; },
  });
  ctl.setBusOption(0, 50);
  ctl.setBusOption(1, 60);
  // Start a BGM at stored vol 80 and an FX at stored 100.
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 80, loop: 255, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 255, target: 100, loop: 1, frames: 0 });
  const bgmEl = made.find((e) => e.key === 'bgm');
  assert.equal(bgmEl.volume, 40 / 100); // mix(50, 80)
  // In-game trio: stored vols kept, channels re-programmed.
  const ret = setRoP6Volumes(ctl, { bgm: 100 });
  assert.deepEqual(ret, { bgm: 100, eff: 60, voice: 100 });
  assert.equal(bgmEl.volume, 80 / 100); // mix(100, 80)
  const st = ctl.channelState();
  assert.equal(st[0][0].vol, 80); // stored kept (ChApplyOptionValueInGame leg)
  const vols = ctl.callsOf().filter((c) => c.op === 'option-volume');
  assert.equal(vols.length, 1); // only bus 0 has one usable slot; only bus 0 supplied
  assert.deepEqual(vols[0], { op: 'option-volume', bus: 0, slot: 0, opt: 100, stored: 80, real: 80, inGame: true });
  // Atomicity: a bad value stores nothing.
  assert.throws(() => setRoP6Volumes(ctl, { bgm: 10, eff: Number.NaN }), (e) => e.kind === 'bad-vol');
  assert.equal(ctl.getBusOption(0), 100);
  assert.equal(ctl.getBusOption(1), 60);
  assert.throws(() => setRoP6Volumes({}, { bgm: 1 }), (e) => e.kind === 'bad-controller');
});

test('P6-CE audio: out-of-game leg stores opt and programs mix(opt, opt)', () => {
  const made = [];
  const ctl = createRoP6AudioController({
    tables,
    createAudioElement: ({ key }) => { const el = { key, volume: 1, src: '', loop: false }; made.push(el); return el; },
  });
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  const bgmEl = made.find((e) => e.key === 'bgm');
  setRoP6Volumes(ctl, { bgm: 50 }, { inGame: false });
  const st = ctl.channelState();
  assert.equal(st[0][0].vol, 50); // stored := opt (direct ChSetVol leg)
  assert.equal(bgmEl.volume, 25 / 100); // mix(50, 50)
  const vols = ctl.callsOf().filter((c) => c.op === 'option-volume');
  assert.deepEqual(vols[0], { op: 'option-volume', bus: 0, slot: 0, opt: 50, stored: 50, real: 25, inGame: false });
});

// ---------- P6-CE round 10 ----------
const GUEST = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.original.4a6c17d3.arm32');
const guestU8 = new Uint8Array(fs.readFileSync(GUEST));
const guestDV = new DataView(guestU8.buffer, guestU8.byteOffset, guestU8.byteLength);
const guestHex = (addr, len) => [...guestU8.subarray(addr, addr + len)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
const guestCstr = (addr) => {
  let e = addr;
  while (guestU8[e] !== 0) e += 1;
  return new TextDecoder('utf-8').decode(guestU8.subarray(addr, e));
};

test('P6-CE round 10: AV11 D1 Cancel polarity re-derived from bytes (confirmation)', () => {
  // m_sgCancelBtn__OnAction @0x17a580: ldrb [0x2bc] then cbnz -> the inert
  // leg (return 1, no close) when the in-game byte is set.
  assert.equal(guestHex(0x17a582, 4), '90 f8 bc 32'); // ldrb r3,[r0,#0x2bc] @0x17a582
  assert.equal(guestHex(0x17a586, 2), '33 b9'); // cbnz r3 -> @0x17a596 (inert) @0x17a586
  // BackButton @0x17a5ac goes STRAIGHT to the appear gate: no [0x2bc] load.
  assert.equal(guestHex(0x17a5ac, 6), '08 b5 d0 f8 98 33'); // push; ldr r3,[r0,#0x398]
  // Behaviour (already modelled; re-pinned): in-game cancel taps MISS the
  // visible set (handler inert), standalone cancel closes.
  const mk = (mode) => createRoP6OptionScreen({ mode, option9: FRESH, strings: strings(), canExitToMain: mode === 'ingame' });
  const inTap = mk('ingame').tap(64, 53); // the standalone cancel rect
  assert.ok(!inTap.some((it) => it.type === 'option-close'), 'in-game: no close intent on the cancel strip');
  const stTap = mk('standalone').tap(64, 53);
  assert.ok(stTap.some((it) => it.type === 'option-close'), 'standalone: cancel closes');
});

test('P6-CE round 10: sound value format is "%d" (retires option-sound-value-format)', () => {
  // sl = pc + pool (NOT a GOT literal, NOT the @0x17c62a bind sl): ldr.w
  // sl,[pc,#0x330] @0x17c9a8 + add sl,pc @0x17c9b0; no other sl write
  // reaches the sprintf @0x17cc62 (scanned @0x17c9b0-@0x17cc62: read only).
  assert.equal(guestHex(0x17c9a8, 4), 'df f8 30 a3'); // ldr.w sl,[pc,#0x330]
  assert.equal(guestDV.getUint32(0x17ccdc, true), 0x635334); // pool delta
  assert.equal(0x17c9b4 + 0x635334, 0x7b1ce8); // 16-bit add keeps bit1 (no clear)
  assert.equal(guestHex(0x7b1ce8, 3), '25 64 00'); // "%d\0"
  assert.equal(guestCstr(0x7b1ce8), '%d');
});

test('P6-CE round 10: the exit vtbl14 call is CloseUI (retires option-exit-vtbl14)', () => {
  // PopupCB_ExitToMainMenu @0x17a41c-22: [[gp_uiEngineInstance]]+0x14 where
  // the GOT slot 0x93cf8c holds &gp_uiEngineInstance (R_ARM_RELATIVE) and
  // [0x9537d8] is the cUiEngineController whose +0 is its vtable: vtable+8
  // (ctor @0x13cb76) + 0x14 = [vaddr 0x92db84] = vfunc index 5. That vaddr
  // lives in the 0x917d20 PT_LOAD (file offset 0x916d20), so the test reads
  // file offset 0x92cb84.
  assert.equal(guestDV.getUint32(0x92cb84, true), 0x1b3559); // cflUi::CloseUI @0x1b3558 (THUMB +1)
});

test('P6-CE round 10: List3 touches are membered but handlerless (no row alias)', () => {
  // Base lookups DO member them (the old "no member" leg was wrong):
  assert.equal(guestHex(0x127b12, 4), 'c4 f8 60 21'); // str.w r2,[r4,#0x160] (List3-L touch)
  assert.equal(guestHex(0x127b44, 4), 'c4 f8 64 21'); // str.w r2,[r4,#0x164] (List3-R touch)
  // But the derived OnConstruct never loads +0x160/+0x164 (complete
  // immediate-offset census, zero computed member access): no
  // SetEventHandler, no [+0x30] store — a List3 tap dispatches to nothing,
  // so the L/R row guard (cmp r5,#2 / bhi @0x17a90c-0x17a90e) is unreachable.
  const s = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), canExitToMain: true });
  assert.deepEqual(s.tap(500, 560), []); // inside the List3-L touch rect: nothing
  assert.deepEqual(s.tap(900, 560), []); // inside the List3-R touch rect: nothing
});

test('P6-CE round 10: true option-byte pins (the 0x30029dx misread corrected)', () => {
  // Old -> new: 0x30029de->0x329de, 0x30029df->0x329df, 0x30029da->0x329da
  // (movt #3 sets the HIGH halfword 0x0003, not 0x3000).
  assert.deepEqual(ROP6_BUSES.map((b) => b.optAddr), [0x329de, 0x329df, 0x329e0]);
  assert.equal(ROP6_OPT_VIB, 0x329da);
  assert.equal(guestHex(0x1530f6, 8), '42 f6 de 14 c0 f2 03 04'); // movw r4,#0x29de + movt r4,#3
  assert.equal(guestHex(0x13d33a, 4), '42 f6 da 15'); // movw r5,#0x29da (vib gate)
});

test('P6-CE round 10: playOptionSample plays the row sample with the double mix', () => {
  const made = [];
  const ctl = createRoP6AudioController({
    tables,
    createAudioElement: ({ key }) => { const el = { key, volume: 1, src: '', loop: false, played: 0, play() { this.played += 1; } }; made.push(el); return el; },
  });
  ctl.setBusOption(0, 40);
  ctl.setBusOption(1, 60);
  const row0 = ROP6_OPTION_SAMPLES[0];
  const out = ctl.playOptionSample(0, row0.name);
  assert.equal(out.op, 'sample-play');
  assert.equal(out.bus, 0);
  assert.equal(out.slot, 2); // FX slot 2 media cell (eng+0x4c @0x13e1d6)
  assert.equal(out.mix1, 40); // mix(rowOpt-NEW 40, recVol 100) @0x13e1b4
  assert.equal(out.volume, 24); // mix(FXopt 60, mix1 40) @0x13e1e0-0x13e1f4
  assert.equal(out.loop, false);
  assert.equal(out.loopOperand, 1); // r3 = 1 @0x13e1d0 (direct, no 0->1 rule; 0x13e1d2 is movs r5,#0)
  const el = made.find((e) => e.key === '1:2');
  assert.equal(el.volume, 24 / 100);
  assert.equal(el.loop, false);
  assert.equal(el.played, 1);
  assert.ok(el.src.endsWith(out.file));
  const ops = ctl.callsOf().map((c) => c.op);
  // [p6-AUA] pin moved 'stop-void' -> 'stop' (H-CE5 applied): ChStopSound(1,2) passes the THEATER gates (FX gate slot>2
  // @T 0x18e148-0x18e15c), PlayUISoundFxForOption's stop leg is real (@T 0x18e84c).
  assert.deepEqual(ops, ['stop', 'sample-volume', 'sample-play']);
  // The FX row re-mixes with the SAME byte twice (rowOpt == FXopt).
  const ctl2 = createRoP6AudioController({ tables, createAudioElement: () => null });
  ctl2.setBusOption(1, 60);
  const fx = ctl2.playOptionSample(1, ROP6_OPTION_SAMPLES[1].name);
  assert.equal(fx.mix1, 60); // mix(60, 100)
  assert.equal(fx.volume, 36); // mix(60, 60)
});

test('P6-CE round 10: playOptionSample silent legs and validation', () => {
  const ctl = createRoP6AudioController({ tables, createAudioElement: () => null });
  assert.deepEqual(ctl.playOptionSample(0, 'no-such-ui-sound').op, 'sample-unknown'); // NULL leg @0x13e1a0
  assert.equal(ctl.callsOf().length, 1); // no audio verbs ran
  assert.throws(() => ctl.playOptionSample(3, ROP6_OPTION_SAMPLES[0].name), (e) => e.kind === 'bad-bus');
  assert.throws(() => ctl.playOptionSample(-1, ROP6_OPTION_SAMPLES[0].name), (e) => e.kind === 'bad-bus');
  // id<0 rows (skip-on) run the stop+volume legs, then fail closed.
  const skip = ctl.playOptionSample(1, 'event_press_skip_btn');
  assert.equal(skip.op, 'sample-silent');
  assert.deepEqual(ctl.callsOf().map((c) => c.op), ['sample-unknown', 'stop', 'sample-volume', 'sample-silent']); // [p6-AUA] 'stop-void' -> 'stop' (FX slot 2 legal)
});

test('P6-CE round 10: option tap -> volumes then sample with the NEW byte (end to end)', () => {
  const s = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), canExitToMain: true });
  s.tap(482, 43); // sound tab
  const before = s.snapshot().sound[0].value;
  const intents = s.tap(958, 275); // sound row 0 R touch centre
  assert.deepEqual(intents.map((it) => it.type), ['option-row', 'option-volumes', 'option-sample']);
  const sample = intents[2];
  assert.equal(sample.bus, 0);
  assert.equal(sample.row, 0);
  // The host applies option-volumes FIRST (the device trio runs before the
  // sample call in every handler leg @0x17a948-90), so the sample mixes the
  // NEW byte.
  const ctl = createRoP6AudioController({ tables, createAudioElement: () => null });
  ctl.setBusOption(0, 50);
  ctl.setBusOption(1, 60);
  setRoP6Volumes(ctl, { bgm: intents[1].bgm, eff: intents[1].eff, voice: intents[1].voice });
  const out = ctl.playOptionSample(sample.bus, sample.name);
  const newVol = (before + 1 > 10 ? 0 : before + 1) * 10;
  assert.equal(out.mix1, Math.trunc((newVol * 100) / 100)); // mix(NEW, 100)
  assert.equal(out.volume, Math.trunc((60 * out.mix1) / 100)); // mix(FX 60, mix1)
});

test('P6-C26: an in-game Option with [0x56c]!=0 takes the standalone-shaped bottom bar (__ShowCommonUI @T 0x1cc638-3e)', () => {
  // OptionMenu::Create stores its 2nd arg in [0x56c] (@T 0x1ccf20); the embedded
  // Option gets InGameMenu [0x1bc] (@T 0x1ca3de-e8). [0x56c]!=0 skips the
  // in-game leg (@T 0x1cc6ea) for @T 0x1cc640-9e: Center shown, left Default,
  // MainMenu (+twins) and Collabo hidden — the standalone call set.
  const bar = (scr, y = 699) => [420, 700, 900].map((x) => {
    const out = scr.tap(x, y);
    if (out.length && out[0].type === 'option-popup-open') scr.answerPopup(false);
    return out.map((i) => i.kind ?? i.type).join(',');
  });
  const solo = createRoP6OptionScreen({ mode: 'standalone', option9: FRESH, strings: strings() });
  const ing0 = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  const ing1 = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), createArg: 1 });
  assert.deepEqual(bar(ing0), ['default-game', '', 'exit-main']);
  assert.deepEqual(bar(ing1), ['', 'default-game', '']);
  assert.deepEqual(bar(solo), ['', 'default-game', '']);
  ing1.tap(400, 40); // sound tab: the same leg (__ChangedTab_SoundOption b.w @T 0x1cc780)
  assert.deepEqual(bar(ing1), ['', 'default-sound', '']);
  ing1.tap(600, 40); // network tab: the hide leg (r2==0 @T 0x1cc62c -> @T 0x1cc6a0)
  assert.deepEqual(bar(ing1), ['', '', '']);
  assert.equal(createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), createArg: true }).snapshot().createArg, 1);
  assert.equal(ing0.snapshot().createArg, 0);
  // Paint: the leg comes from the snapshot, so a view without createArg still agrees.
  const names = /^m_sg(DefaultBtn|DefaultBtn_Center|MainMenuBtn)$/;
  const st = (scr) => Object.fromEntries(optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } })
    .filter((o) => o.t === 'sprite-state' && names.test(o.name)).map((o) => [o.name, o.visible]));
  const ing1Game = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings(), createArg: 1 });
  assert.deepEqual(st(ing1Game), { m_sgDefaultBtn: false, m_sgDefaultBtn_Center: true, m_sgMainMenuBtn: false });
  assert.deepEqual(st(createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() })),
    { m_sgDefaultBtn: true, m_sgDefaultBtn_Center: false, m_sgMainMenuBtn: true });
});
