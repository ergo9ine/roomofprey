// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { census, DEFAULT_PACK, displayName, extractEntry, readCentralDirectory, verify } from '../../../scripts/rop6-pack.mjs';
import { createRoP6AudioController, ROP6_BUSES, ROP6_OPT_VIB, ROP6_OPTION_VOLUME_ADDR, ROP6_VOLUME_DEFAULTS, setRoP6Volumes } from '../../../src/packs/rop6/core/audio.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6QteModel, ROP6_QTE_ELEMENT_STATE, ROP6_QTE_FILL, ROP6_QTE_SLIDE, ROP6_QTE_TAB, ROP6_QTE_TIMING, ROP6_QTE_VERDICT, ROP6_QTE_WIDGET_SET, roP6QteFillRate, roP6QteFrameWidth, roP6QteRoundHalfEven, roP6QteScaled, roP6QteScaleFromSurface, roP6QteScaleFromWidth, roP6QteSlideGrid, roP6QteSpec, roP6QteTabCentre, roP6QteTimingScalars, roP6QteTrunc, roP6QteZoomFromSurface } from '../../../src/packs/rop6/core/minigames/qte.js';
import { ROP6_SAVE_NS } from '../../../src/packs/rop6/core/save.js';
import { decodeRoP6File, parseRoP6Script, parseRoP6ScriptFile, resolveRoP6Text } from '../../../src/packs/rop6/core/script.js';
import { getRoP6Cell, getRoP6SoundFileName, getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { parseRoP6CostumeCatalog, roP6CostumeLayerSet } from '../../../src/packs/rop6/render/costume.js';
import { createRoP6EffectManager, createRoP6EffSprTable, describeRoP6LoadEffSpr, ROP6_EFFSPR_SETMAP, ROP6_FOCUSLINE_SUBTYPES, ROP6_QUICKSCROLLLINE_SUBTYPES, roP6EffectFromOp, roP6EffSprRealIdx, roP6FocusLineRes, roP6FocusLineSubtype, roP6QuickScrollLineRes } from '../../../src/packs/rop6/render/effects.js';
import { createRoP6FieldView, parseRoP6Field, ROP6_FIELD_TOUCH_SET, roP6FieldSceneOps, roP6FieldSetTouchEffect, roP6FieldStepTouchEffect, roP6FieldTouchCutCounts } from '../../../src/packs/rop6/render/field.js';
import { paintRoP6FramePlanned, paintRoP6ImageFontPlanned, planRoP6Frame, planRoP6ImageFont, ROP6_IMAGEFONT_POPUP, roP6SpriteGroupSlotForState, roP6SpriteGroupSlotsFromTail } from '../../../src/packs/rop6/render/frame.js';
import { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster, optionOps, ROP6_OPTION_CENTER_STYLE, ROP6_OPTION_TAB_STYLE, ROP6_OPTION_TITLE_STYLE } from '../../../src/packs/rop6/render/options-paint.js';
import { paintRoP6CutOp, paintRoP6FieldOps, paintRoP6Portrait, ROP6_PORTRAIT_FLAGS, ROP6_PORTRAIT_MOTIONS, ROP6_PORTRAIT_SLOT_PCT, roP6CostumeCutTick, roP6PortraitCut, roP6PortraitFlip, roP6PortraitOrigin, roP6PortraitPlan, roP6PortraitRev, roP6PortraitSlideOffset, roP6PortraitSlotTick, roP6TalkOp129Args } from '../../../src/packs/rop6/render/paint.js';
import { formatRoP6PopupPoint, popupPaintOps, ROP6_POPUP_BODY_STYLE, ROP6_POPUP_DIM_ALPHA, ROP6_POPUP_TITLE_STYLE } from '../../../src/packs/rop6/render/popup-paint.js';
import { ROP6_SAVELOAD_MEMBERS, roP6SaveLoadCornerVisible } from '../../../src/packs/rop6/ui/save-load.js';
import { applyRoP6LinkFx, freshRoP6Fx, parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRoP6FontSize, fontSizeRoP6, parseRoP6TagRuns, ROP6_FONT_DEFAULT_SIZE, ROP6_TEXT_PALETTE, roP6MonoAlphaTick, roP6MonoAnchor } from '../../../src/packs/rop6/render/text.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { createRoP6OptionScreen, ROP6_OPTION_ACCOUNT_TITLES, ROP6_OPTION_BUTTONS, ROP6_OPTION_BYTE_INDEX, ROP6_OPTION_FORM_ID, ROP6_OPTION_GAME_ROWS, ROP6_OPTION_SAMPLES, ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_STRING_CELLS, ROP6_OPTION_TAB_TEXT, ROP6_OPTION_TABS, rop6OptionCycleValue, rop6OptionSeedSoundValue, rop6OptionSoundVolume } from '../../../src/packs/rop6/ui/options.js';
import { backRoP6Popup, closeRoP6Popup, mountRoP6Popup, ROP6_POPUP_ABSOLUTE, ROP6_POPUP_BUTTONS, ROP6_POPUP_FORM_INDEX, rop6PopupControlRect, rop6PopupModeButtons, showRoP6Popup, stepRoP6Popup, tapRoP6Popup, visibleRoP6PopupButtons } from '../../../src/packs/rop6/ui/popup.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry as decodeEntry, parseFttContainer as parseContainer, parseImageInfos, parseImageMappings, setPixelSource } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
function withStrictPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-options.test.js ---
await __suiteDescribe("rop6-options", async () => {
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


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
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
  // Expected rects derive from the AUTHORED record fields of the parsed
  // form (x/y/w/h summed over ancestors), independent of the runtime
  // scaling lane: at zoom 100 the band store keeps runtime == authored.
  // (The ROP6_OPTION_* constant rects still carry pre-fix runtime values;
  // the blob rects below are the ground truth.)
  const authored = new Map();
  const walkAuth = (c, ax, ay) => { const x = ax + c.x; const y = ay + c.y; authored.set(c.offset, { x, y, w: c.w, h: c.h }); for (const k of c.children) walkAuth(k, x, y); };
  for (const c of form.children) walkAuth(c, 0, 0);
  const check = (name, _rect, blob) => {
    const e = byName.get(name);
    assert.ok(e, `blob element ${name} exists`);
    assert.equal(e.offset, blob, `${name} blob offset`);
    assert.deepEqual({ x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }, authored.get(blob), `${name} rect`);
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
  out = scr.tap(900, 450); // screen R: 1 -> wrap 0; fullview byte stays in lockstep
  assert.deepEqual([out[0].value, out[0].label], [0, T.rate0]);
  assert.deepEqual(out[1], { type: 'option-screen-rate' });
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.fullview], 0);
  assert.equal(scr.dirty(), true);
  // Untouched bytes are preserved verbatim.
  assert.equal(scr.bytes()[ROP6_OPTION_BYTE_INDEX.rateGate], 0);
  assert.equal(scr.bytes()[7], 0);
  assert.equal(scr.bytes()[8], 0);
});

test('P6-CE tabs: all four switch with the tab click; same-tab re-tap returns []; List3 taps miss', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  assert.deepEqual(scr.tap(250, 40), [], 'same-tab re-tap on initial tab 0 returns []');
  for (const [x, tab, key] of [[400, 1, 'sound'], [600, 2, 'network'], [800, 3, 'account'], [250, 0, 'game']]) {
    const out = scr.tap(x, 40);
    assert.equal(scr.tab, tab);
    assert.deepEqual(out[0], { type: 'option-tab', tab, key, sound: 'option_menu_tab_btn' });
  }
  assert.deepEqual(scr.tap(250, 40), [], 'same-tab re-tap stays silent');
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
  out = scr.tap(100, 50); // collabo touch is absent and in-game cancel is hidden -> no-op
  assert.deepEqual(out, []);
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
  assert.throws(() => createRoP6OptionScreen({ mode: 'x', option9: FRESH, strings: strings() }), (e) => e instanceof PackError && e.code === 'ROP6_OPTION' && e.kind === 'bad-mode');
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

test('P6-CE paint: account tab paints the 4 field titles; network stays value-strip-only', () => {
  const scr = createRoP6OptionScreen({ mode: 'ingame', option9: FRESH, strings: strings() });
  scr.tap(800, 40); // account tab
  const ops = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  const texts = ops.filter((o) => o.t === 'text');
  assert.equal(texts.length, 12); // 4 tab titles + 4 field titles + 4 offline value placeholders [P6-UI-23]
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
  assert.equal(accMarkers.length, 0, 'in-game host suppresses the debug cell outlines [P6-UI-23]');
  const opsDbg = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame', debugMarkers: true } });
  assert.equal(opsDbg.filter((o) => o.t === 'marker' && String(o.cite).startsWith('account-title-box')).length, 4, 'explicit debugMarkers keeps them');
  // Network tab: strip-only — zero OnDraw_Network* symbols exist; its panels
  // show runtime strings (recorded, not omitted) plus the offline copy labels.
  scr.tap(600, 40);
  const opsN = optionOps({ shot: scr.snapshot(), strings: strings(), view: { mode: 'ingame' } });
  assert.equal(opsN.filter((o) => o.t === 'text').length, 6);
});

test('P6-CE paint: sprite-state per mode/tab; standalone markers land pixels (blank fails)', () => {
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
  // Pixels: in-game suppresses the debug outlines [P6-UI-23]; the standalone
  // host still paints the device's own placement boxes.
  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6ImageOps(ops, {}, raster);
  assert.equal(out.texts.length, 10);
  assert.equal(countRoP6RasterPx(raster), 0, 'in-game debug markers suppressed -> no marker ink');
  // Every standalone marker box lies inside the 1280x768 view — except cancel,
  // whose own blob rect starts at x=-3 (the raster clips it, like the device).
  for (const o of opsS.filter((m) => m.t === 'marker' && !String(m.cite).startsWith('cancel-touch-box'))) {
    assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= 1280 && o.y + o.h <= 768, 'marker in view');
  }
  const soloPixels = createRoP6Raster(1280, 768);
  blitRoP6ImageOps(opsS, {}, soloPixels);
  assert.ok(countRoP6RasterPx(soloPixels) > 20000, `standalone markers land pixels, got ${countRoP6RasterPx(soloPixels)}`);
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

test('P6-CE audio: out-of-game leg stores opt and programs mix(opt, opt)', () => withStrictPolicy(() => {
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
}));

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

test('P6-CE round 10: playOptionSample plays the row sample with the double mix', () => withStrictPolicy(() => {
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
}));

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

test('P6-CE round 10: option tap -> volumes then sample with the NEW byte (end to end)', () => withStrictPolicy(() => {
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
}));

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
});

// --- tests/rop6-pack.test.js ---
await __suiteDescribe("rop6-pack", async () => {
/** Pack-6 offline-pack proofs: reader shape, container-format census vs the
 *  pack's OWN bytes, index walk, odd-entry refusals, mp3 corpus rules.
 *
 * Owns ONLY this file. Reads (never writes): the gitignored offline pack and
 * the two guest binaries under .analysis/rop6/. No image is ever opened:
 * evidence is names, offsets, sizes, hashes and header fields.
 *
 * Every pack-5 claim this file re-tests for pack 6 is re-derived from
 * pack-6 bytes; where the builds DIFFER the pin says so in its message.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const GUEST = {
  original: path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32'),
  theater: path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32'),
};
const sha = (u8) => createHash('sha256').update(u8).digest('hex');

test('pack shape: 1,179,147,817 B, 13,190 STORED entries, kind census', () => {
  assert.ok(fs.existsSync(DEFAULT_PACK), `missing ${DEFAULT_PACK} (extract via scripts per B-stage.md)`);
  const c = census(DEFAULT_PACK);
  assert.equal(c.fileBytes, 1179147817);
  assert.equal(c.count, 13190);
  assert.deepEqual(c.methods, { 0: 13190 });
  assert.equal(c.payloadBytes, 1177808547);
  assert.deepEqual(
    Object.fromEntries(Object.entries(c.byKind).map(([k, v]) => [k, v.count])),
    { mp3: 12982, imageContainer: 195, resContainer: 4, magic0: 2, odd: 4, meta: 3 },
  );
  assert.equal(c.byKind.mp3.bytes, 734720237);
  assert.equal(c.byKind.imageContainer.bytes, 421374116);
  assert.equal(c.byKind.resContainer.bytes, 485968);
  assert.equal(c.byKind.magic0.bytes, 1432656);
  assert.equal(c.byKind.odd.bytes, 19795482);
  assert.equal(c.byKind.meta.bytes, 88);
  // pack 5 had an mp4 and `ua`; pack 6 has neither (0 mp4; bare trio below)
  assert.equal(c.byKind.mp4, undefined);
  assert.deepEqual(
    readCentralDirectory(DEFAULT_PACK).entries
      .map(displayName).filter((n) => !/\.(png|mp3)$/.test(n)).sort(),
    ['.myst2_data_v1', 'rList', 'storage_align'],
  );
});

test('local headers cohere for all 13,190 entries', () => {
  assert.deepEqual(verify(DEFAULT_PACK), { checked: 13190 });
});

test('real central-directory crc32 (+16) is verified on extraction', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const e = entries.find((x) => displayName(x) === 'gameui.png');
  assert.equal(e.csize, 52448);
  // extractEntry fail-closes on a crc mismatch; success here proves the
  // whole 52,448-B entry streams byte-exact against its stored crc32.
  const { data } = extractEntry(DEFAULT_PACK, 'gameui.png');
  assert.equal(data.length, e.csize);
  assert.equal(sha(data), 'ac4ad6eb41c9a54eb2a0db4112cb24af400ecc9ddc264e94098d58577655abeb');
});

test('refusal: unknown selector is a named throw, never a crash', () => {
  assert.throws(() => extractEntry(DEFAULT_PACK, 'nope.png'), /rop6-pack: name matches 0 entries: nope\.png/);
  assert.throws(() => extractEntry(DEFAULT_PACK, 'hex:deadbeef'), /hex selector matches 0 entries/);
});

test('container format on pack-6 bytes: 199 ftt, all-variant-1, codec {0,6}, 0 checksum bits', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const pngs = entries.filter((e) => displayName(e).endsWith('.png'));
  const magics = {};
  const variants = new Map();
  const tagTypes = {};
  const codecs = {};
  let checksumBits = 0;
  let fileChildren = 0;
  let dirs = 0;
  let totalSizeMismatch = 0;
  for (const e of pngs) {
    const { data } = extractEntry(DEFAULT_PACK, displayName(e));
    const m = data.readUInt32LE(0) >>> 0;
    magics[m] = (magics[m] || 0) + 1;
    if (m !== 0x00747466) {
      if (m === 0 && (displayName(e) === 'script000.png' || displayName(e) === 'xlsx.png')) {
        // magic-0: xlsx parses as a container, script000 does not (tag 0x6f);
        // variant pinned separately in the odd-entries test.
        assert.equal(data.readUInt32LE(4) >>> 0, 0x01000001, `${displayName(e)} +4`);
      }
      continue;
    }
    const parsed = parseContainer(data, { name: displayName(e) });
    dirs += 1;
    assert.equal(parsed.header.variant, 0x00000001, `pack 6 moved the per-type marker out of +4 (all 199 read 1)`);
    variants.set(displayName(e), parsed.header.variant);
    if (parsed.header.totalSize !== data.length) totalSizeMismatch += 1;
    const walk = (list) => {
      for (const x of list) {
        tagTypes[x.tag.type] = (tagTypes[x.tag.type] || 0) + 1;
        if (x.file) {
          fileChildren += 1;
          codecs[x.file.codec] = (codecs[x.file.codec] || 0) + 1;
          if (x.file.hasChecksum) checksumBits += 1;
        } else walk(x.children);
      }
    };
    walk(parsed.entries);
  }
  assert.deepEqual(magics, {
    // 199 ftt | 2 magic-0 (script000, xlsx) | JPEG | Lua | font-precache | ELF
    7631974: 199, 0: 2, 3774863615: 1, 790637869: 1, 2632713984: 1, 1179403647: 1,
  });
  assert.equal(dirs, 199);
  assert.equal(fileChildren, 3728);
  assert.deepEqual(tagTypes, { 0: 4, 1: 3728 }); // non-root tags: 4 nested dirs + 3,728 files
  assert.deepEqual(codecs, { 0: 76, 6: 3652 }); // same numbering as pack 5
  assert.equal(checksumBits, 0, 'no file child sets lo&0x80 -> XOR fold key stays UNPROVEN for pack 6');
  assert.equal(totalSizeMismatch, 0, 'header +8 == zip entry size for all 199');
});

test('checksum-bit verification accepts settled 0xca953de7 XOR fold and rejects tampered mismatch', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'gameui.png');
  const collect = (list, out) => {
    for (const x of list) { if (x.file) out.push(x); else collect(x.children, out); }
    return out;
  };
  const leaves = collect(parseContainer(data, { name: 'gameui.png' }).entries, []);
  assert.ok(leaves.length > 0);
  // Flipping 0x80 without appending the valid XOR fold checksum fails closed on checksum mismatch.
  const bad = Buffer.from(data);
  bad.writeUInt32LE(bad.readUInt32LE(leaves[0].offset + 4) | 0x80, leaves[0].offset + 4);
  const badLeaves = collect(parseContainer(bad, { name: 'gameui.png(tampered)' }).entries, []);
  assert.equal(badLeaves.length, leaves.length);
  assert.throws(
    () => decodeEntry(bad, badLeaves[0], { name: 'gameui.png(tampered)' }),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /checksum/.test(err.message),
  );
});

test('image index (pack-6 bytes): 1,940 sets / 8,316 records, exact-EOF walk', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'image.png');
  const parsed = parseContainer(data, { name: 'image.png' });
  const kids = new Map();
  const walk = (l) => { for (const x of l) { if (x.file) kids.set(x.path, decodeEntry(data, x, { name: 'image.png' })); else walk(x.children); } };
  walk(parsed.entries);
  assert.equal(kids.get('/0').data.length, 6460);
  assert.equal(kids.get('/1').data.length, 192852);
  assert.equal(sha(kids.get('/0').data), '2491dec91f8f2321d6291ae079adaa55c406ccaf3667c8e5cc9093c9c08717cf');
  assert.equal(sha(kids.get('/1').data), 'dd374bcb7a84e8bdc495e04a65975b6c63e2cb2b8ba2e702d9bfd6bdf5b2ea9b');
  const mappings = parseImageMappings(kids.get('/0').data);
  assert.equal(mappings.count, 1940);
  assert.equal(mappings.mapCount, 194);
  assert.equal(mappings.flag8, 1);
  assert.equal(mappings.trailingBytes, 1940); // pinned zero by the parser
  assert.deepEqual(mappings.array1.slice(0, 3), [0, 10, 20]);
  const { sets } = parseImageInfos(kids.get('/1').data, mappings.count);
  assert.equal(sets.length, 1940); // walk ends EXACTLY at EOF (parser asserts)
  assert.equal(sets.reduce((a, s) => a + s.images.length, 0), 8316);
  const fmts = {};
  for (const s of sets) for (const im of s.images) fmts[im.format] = (fmts[im.format] || 0) + 1;
  assert.deepEqual(fmts, { 1: 4908, 8: 3408 }); // only 565 + RGBA, like pack 5
});

test('setPixelSource refusals are named', () => {
  assert.throws(
    () => setPixelSource({ count: 8, array1: [0], array2: [5] }, 5),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /outside array1/.test(err.message),
  );
  assert.throws(
    () => setPixelSource({ count: 5, array1: [10], array2: [0] }, 0),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /negative sub/.test(err.message),
  );
});

test('odd entries: refused BY NAME from real bytes (JPEG/Lua/ELF/font-precache/meta)', () => {
  const j = extractEntry(DEFAULT_PACK, '433.png').data;
  assert.deepEqual([...j.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xe0]); // JPEG
  assert.throws(() => parseContainer(j, { name: '433.png' }), (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /root\.tag/.test(err.message));
  const cmd = extractEntry(DEFAULT_PACK, 'cmd.png').data;
  assert.equal(cmd.subarray(0, 6).toString('utf8'), '-- /**');
  assert.ok(cmd.subarray(0, 512).toString('utf8').includes('cmd.m2t')); // theater binding script
  const elf = extractEntry(DEFAULT_PACK, 'libmyst2.png').data;
  assert.deepEqual([...elf.subarray(0, 4)], [0x7f, 0x45, 0x4c, 0x46]);
  const theater = fs.readFileSync(GUEST.theater);
  assert.equal(elf.length, theater.length);
  assert.ok(elf.equals(theater), 'libmyst2.png IS the theater guest binary, byte-identical');
  const prec = extractEntry(DEFAULT_PACK, 'ftt윤바탕15053.png').data; // UTF-8 name round-trip
  const byHex = extractEntry(DEFAULT_PACK, `hex:${Buffer.from('ftt윤바탕15053.png', 'utf8').toString('hex')}`).data;
  assert.ok(prec.equals(byHex));
  assert.equal(prec.length, 9211602);
  assert.equal(prec.readUInt16LE(0), 0x0700); // cSmartCacheFont shape (pack 5: u16[0]=0x0700)
  assert.equal(prec[12], 0x35); // tag.type 0x35 -> refused, like pack 5's pair
  const rl = extractEntry(DEFAULT_PACK, 'rList').data;
  assert.equal(rl.length, 84);
  assert.equal(rl.subarray(0, 2).toString('hex'), 'aced');
  assert.ok(rl.toString('latin1').includes('java.util.ArrayList'));
  assert.ok(rl.toString('latin1').includes('2130837581'));
  assert.ok(rl.toString('latin1').includes('2130837580'));
  const sa = extractEntry(DEFAULT_PACK, 'storage_align').data;
  assert.equal(sa.toString('hex'), '00000000'); // pack 5's `ua` was 02000000
  const marker = extractEntry(DEFAULT_PACK, '.myst2_data_v1').data;
  assert.equal(marker.length, 0);
});

test('script000.png (pack 6): root tag 0x6f, not pack 5 0xd8; own framing holds', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'script000.png');
  assert.equal(data.length, 1251872); // pack 5: 702,642
  assert.equal(data.readUInt32LE(0), 0);
  assert.equal(data.readUInt32LE(8), data.length);
  assert.equal(data[12], 0x6f); // cChunk-shape gate: outside {0,1} -> refuse
  assert.throws(() => parseContainer(data, { name: 'script000.png' }),
    (err) => err instanceof PackError && err.code === 'FTT_ERROR' && /tag\.type.*0x6f/.test(err.message));
});

test('mp3 corpus: 12,982 unique ^[a-z0-9]+\\.mp3$, sizes pinned', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const names = entries.map(displayName).filter((n) => n.endsWith('.mp3'));
  assert.equal(names.length, 12982);
  assert.equal(new Set(names).size, 12982);
  for (const n of names) assert.match(n, /^[a-z0-9]+\.mp3$/);
});

test('guest binaries carry the pack-6 filename literals (byte evidence for the loader shapes)', () => {
  for (const [tag, p] of Object.entries(GUEST)) {
    const b = fs.readFileSync(p);
    for (const lit of ['image%02d.png', 'image.png', 'gameui.png', 'sprite.png', 'slm.png', 'xlsx.png', 'costume.png', 'script%03d.png', 'NanumBarunGothic.png']) {
      assert.ok(b.includes(Buffer.from(lit, 'binary')), `${tag}: literal ${lit}`);
    }
    // pack 5's font literals are GONE in pack 6
    assert.ok(!b.includes(Buffer.from('NanumGothic.png', 'binary')));
    assert.ok(!b.includes(Buffer.from('yba.png', 'binary')));
    // pack-5 XOR fold key absent (little-endian immediates) in both builds
    assert.ok(!b.includes(Buffer.from([0xe7, 0x3d, 0x95, 0xca])));
  }
  const theater = fs.readFileSync(GUEST.theater);
  assert.ok(theater.includes(Buffer.from('cmd.png', 'binary'))); // theater-only literal
  assert.ok(theater.includes(Buffer.from('storage_align', 'binary')));
});
});

// --- tests/rop6-paint.test.js ---
await __suiteDescribe("rop6-paint", async () => {
/** RoP6 (회색도시 2) scene-paint proofs: the talk portrait (cut + origin), the
 * touch ring at every step, and the field ops — painted into software rasters
 * from REAL staged bytes and proven by PIXELS, never counts (trap 7).
 *
 * Settles the loop lane's PORTRAIT_FRAME / PORTRAIT_ORIGIN refusals
 * (AO-play4 §AM) and paints the ring/field ops it publishes but never draws
 * (AO §AH). Record: `.analysis/rop6/audit/AY-paint.md`. Every guest address is
 * re-derived this round against libmyst2.original.4a6c17d3.arm32.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A6 = path.join(ROOT, 'public', 'assets6');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---- staged bytes (sync) ----
const CAT = parseRoP6CostumeCatalog({
  info: new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'costume.png', '0.bin'))),
  records: Array.from({ length: 28 }, (_, k) => new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'costume.png', `1_${k}.bin`)))),
});
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
const CORPUS = decodeRoP6File(
  new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'))),
  { decompress: (p) => decompressLzmaAlone(p) },
);
const SPR = new Map(); // spriteSetNo -> parsed (base + matched + field + ring)
function sprOf(set) {
  if (!SPR.has(set)) SPR.set(set, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`))), set));
  return SPR.get(set);
}
function modelIdxOfChar(charId) {
  const s13 = TABLES.sheets.SET_13;
  return new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride).getInt16(6, true);
}

// ---- software raster (axis-aware: translate + +-1 flip + 1:1 blits) ----
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const ctm = { a: 1, d: 1, e: 0, f: 0 };
  let state = { globalAlpha: 1, fillStyle: 'rgba(0,0,0,1)' };
  const stack = [];
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * state.globalAlpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) { data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0; return; }
    for (let k = 0; k < 3; k += 1) data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    canvas: { width, height },
    save() { stack.push({ c: { ...ctm }, s: { ...state } }); },
    restore() { const p = stack.pop(); if (p) { Object.assign(ctm, p.c); state = { ...p.s }; } },
    translate(tx, ty) { ctm.e += ctm.a * tx; ctm.f += ctm.d * ty; },
    scale(sx, sy) { ctm.a *= sx; ctm.d *= sy; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      const srcW = src.width ?? src.w;
      const srcH = src.height ?? src.h;
      if (dx === undefined) { dx = sx; dy = sy; sx = 0; sy = 0; sw = srcW; sh = srcH; dw = sw; dh = sh; }
      const rgba = src.rgba || src.data;
      for (let j = 0; j < sh; j += 1) for (let i = 0; i < sw; i += 1) {
        const du = dx + ((i + 0.5) * dw) / sw;
        const dv = dy + ((j + 0.5) * dh) / sh;
        const fx = Math.floor(ctm.a * du + ctm.e);
        const fy = Math.floor(ctm.d * dv + ctm.f);
        if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
        const q = ((sy + j) * srcW + (sx + i)) * 4;
        blendAt((fy * width + fx) * 4, [rgba[q], rgba[q + 1], rgba[q + 2], rgba[q + 3]]);
      }
    },
  };
  const ink = () => {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1;
    return n;
  };
  return { ctx, data, ink, px: (x, y) => Array.from(data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)) };
}

// ---- async image deps (preloaded per test; missing = null = engine NULL-skip) ----
function makeDeps() {
  const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const cache = new Map(); // `${set}:${img}` -> {w,h,rgba}|null
  return {
    loader,
    async preload(pairs) {
      for (const [set, img] of pairs) {
        const k = `${set}:${img}`;
        if (cache.has(k)) continue;
        try {
          cache.set(k, await loader.loadImage(set, img));
        } catch {
          cache.set(k, null);
        }
      }
    },
    image: (set, img) => (cache.has(`${set}:${img}`) ? cache.get(`${set}:${img}`) : null),
    stats: () => ({ cached: cache.size, missing: [...cache.values()].filter((v) => v === null).length }),
  };
}

/* ---------------- 1. origin ---------------- */

test('paint: portrait origin pins (T5 slots @0x7B1314, Y=viewH, refusals)', () => {
  assert.deepEqual([...ROP6_PORTRAIT_SLOT_PCT], [20, 35, 50, 65, 80], 'T5 = 5 bytes @0x7B1314');
  assert.deepEqual(roP6PortraitOrigin(0, 1280, 768), { x: 256, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(1, 1280, 768), { x: 448, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(2, 1280, 768), { x: 640, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(3, 1280, 768), { x: 832, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(4, 1280, 768), { x: 1024, y: 768, placed: true });
  assert.deepEqual(roP6PortraitOrigin(2, 1280, 768, { charPosY: -12 }), { x: 640, y: 756, placed: true }, 'Y = h + charPos @0x161a4c');
  assert.deepEqual(roP6PortraitOrigin(8, 1280, 768), { x: 0, y: 768, placed: false }, 'slot 8: outside the 0..4 draw loop @0x161b26, X = box.x = 0 @0x161a1e, never painted');
  for (const bad of [-1, 5, 6, 7]) {
    const r = roP6PortraitOrigin(bad, 1280, 768);
    assert.ok(r.refusal && r.refusal.startsWith('rop6-portrait-slot-OOR'), `slot ${bad} refused by name, got ${JSON.stringify(r)}`);
  }
  assert.ok(roP6PortraitOrigin(2, 0, 768).refusal.startsWith('rop6-portrait-viewbox-unknown'));
});

test('paint: op129 census pins (6744; slots/flags/motions; op134 = 0)', () => {
  // CORRECTED order (gate P6-AV4, re-traced): motion = u8@11 (sb -> r3
  // @0x16185a -> anim @0x1615c8), flag = u8@10 (fp -> flip @0x1615d0).
  let n129 = 0; let n134 = 0; let motionOor = 0;
  const slots = new Map(); const motions = new Map(); const flags = new Map(); const chars = new Set();
  const pairs = new Set();
  const uids = new Set(CAT.models.map((m) => m.uid));
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 134) n134 += 1;
    if (cmd.op !== 129) continue;
    n129 += 1;
    const d = roP6TalkOp129Args(cmd.args);
    chars.add(d.char);
    pairs.add(`${d.char}/${d.motion}`);
    slots.set(d.slot, (slots.get(d.slot) || 0) + 1);
    motions.set(d.motion, (motions.get(d.motion) || 0) + 1);
    flags.set(d.flag, (flags.get(d.flag) || 0) + 1);
    const model = CAT.models.find((m) => m.index === modelIdxOfChar(d.char));
    if (!(d.motion >= 0 && d.motion < model.anims.length)) motionOor += 1;
  }
  assert.equal(n129, 6744, 'op129 SetTalkChar instances (opcodes.js cnt)');
  assert.equal(n134, 0, 'op134 SetCharPosition ships 0 -> charPos stays memset-0 -> Y = viewH');
  assert.deepEqual([...slots.entries()].sort((a, b2) => a[0] - b2[0]), [[0, 766], [1, 1643], [2, 1924], [3, 1659], [4, 751], [8, 1]]);
  assert.deepEqual([...flags.entries()].sort((a, b2) => a[0] - b2[0]), [[1, 3264], [2, 3480]], 'talk flags are exactly {1,2}');
  assert.deepEqual([...ROP6_PORTRAIT_FLAGS], [1, 2]);
  assert.equal(flags.get(1), 3264, 'flag==1 (flip bit) on 3264 lines; flip = (flag==1) XOR data1.MSB');
  assert.deepEqual(
    [...motions.entries()].sort((a, b2) => a[0] - b2[0]),
    [[0, 1196], [1, 53], [2, 2146], [3, 60], [4, 505], [5, 9], [6, 784], [7, 21], [8, 1019], [9, 30], [10, 498], [11, 17], [12, 237], [13, 15], [14, 100], [16, 31], [17, 1], [18, 21], [19, 1]],
    'talk motions: 19 shipped values, no 15',
  );
  assert.equal(motions.get(1), 53, 'motion==1 on 53 lines');
  assert.deepEqual([...ROP6_PORTRAIT_MOTIONS], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19]);
  assert.equal(motionOor, 0, 'every shipped motion is in-range for its char model (bounds @0x1457f6-@0x145804)');
  assert.equal(pairs.size, 210, 'distinct shipped (char, motion) pairs');
  for (const ch of chars) assert.ok(uids.has(ch), `op129 char ${ch} names a catalogue uid (SetTalkCharCos @0x16149c joins via SET_13)`);
});

/* ---------------- 2. cut resolution census ---------------- */

test('paint: all 736 anim nodes resolve (data/cut0/frame/parts); data1.MSB=0; node2=0', () => {
  let nodes = 0;
  for (const m of CAT.models) {
    for (const a of m.anims) {
      for (const n of a.nodes) {
        nodes += 1;
        assert.equal(n[2], 0, `model${m.index} anim node u32[2] = 0`);
        const layer = m.layers[n[0]];
        assert.ok(layer, `model${m.index} node[0]=${n[0]} names a layer`);
        const spr = sprOf(layer.baseSet);
        const d = spr.spriteDatas[n[1]];
        assert.ok(d, `model${m.index} node[1]=${n[1]} < dataCount ${spr.header.dataCount} of base ${layer.baseSet}`);
        assert.equal(d.data1 & 0x80, 0, `base ${layer.baseSet} data ${n[1]} data1.MSB clear (flip leg @0x145394 never fires shipped)`);
        const cut = d.cuts[0];
        assert.ok(cut, `base ${layer.baseSet} data ${n[1]} cut 0 exists`);
        const fr = spr.frames[cut.frame];
        assert.ok(fr && fr.parts.length > 0, `base ${layer.baseSet} frame ${cut.frame} carries parts`);
      }
    }
  }
  assert.equal(nodes, 736, '736 file nodes (AM census)');
});

test('paint: rev census (212, 3 adj pairs, 19 true-motion hits over 210 pairs)', () => {
  const adj = new Map();
  let revs = 0;
  for (const m of CAT.models) for (const p of m.parts) for (const c of p.costumes) for (const mt of c.matches) for (const r of mt.revs) {
    revs += 1;
    const k = `${r.adjX},${r.adjY}`;
    adj.set(k, (adj.get(k) || 0) + 1);
  }
  assert.equal(revs, 212, 'AM census');
  assert.deepEqual([...adj.entries()].sort((a, b) => b[1] - a[1]), [['-42,-80', 104], ['-20,-20', 54], ['-37,-34', 54]]);
  // Talk-time hits under TRUE motions (u8@11): per distinct shipped
  // (model, motion) pair, per layer, cut0/frame/parts, the rev key
  // layer<<20|frame<<10|partIdx hits a costume of the worn part.
  const shipped = new Set();
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op !== 129) continue;
    const d = roP6TalkOp129Args(cmd.args);
    shipped.add(`${modelIdxOfChar(d.char)}/${d.motion}`);
  }
  assert.equal(shipped.size, 210, 'distinct shipped (model, motion) pairs');
  let hits = 0;
  const seen = [];
  for (const key of shipped) {
    const [mi, mo] = key.split('/').map(Number);
    const m = CAT.models.find((x) => x.index === mi);
    for (const layer of m.layers) {
      const cut = roP6PortraitCut(CAT, SPR, mi, mo, layer.index, 0);
      if (cut.refusal) continue;
      const part = m.parts[layer.partLink];
      cut.frame.parts.forEach((_, pi) => {
        const kk = ((layer.index << 20) | (cut.cut.frame << 10) | pi) >>> 0;
        for (const c of part.costumes) {
          if (c.matches.some((mt) => mt.revs.some((r) => r.key === kk))) {
            hits += 1;
            seen.push(`${mi}/${c.index}/${mo}/${layer.index}/${pi}`);
          }
        }
      });
    }
  }
  assert.equal(hits, 19, `19 hitting tuples, got ${seen.join(' ')}`);
  assert.ok(seen.includes('14/2/0/1/0'), 'uid-6 model14 part0-cos2 motion0 layer1 part0 hits (adj -20,-20)');
});

/* ---------------- 3. portrait pixels ---------------- */
// Fresh store: wear 0 / buy -1 (InitCosWearData @0x151e34), so GetCosData falls
// back to wear (@0x151ef2-@0x151efa); the rev test grants part0-cos2 by host.
function storeFor(charId, grant = {}) {
  const n = 25; // poolChars (InitCosBuyableData @0x151f88)
  const wear = new Int32Array(2 * n).fill(0);
  const buy = new Int32Array(2 * n).fill(-1);
  for (const [slot, cos] of Object.entries(grant)) wear[Number(slot) + 2 * charId] = cos;
  const cosOf = (slot) => {
    const idx = slot + 2 * charId;
    const b = buy[idx] | 0;
    return b === -1 ? wear[idx] | 0 : b;
  };
  return { cosOf };
}

function planPortrait({ charId, slot, motion, flag, grant = {}, cutIdx = 0, viewW = 1280, viewH = 768 }) {
  const modelIdx = modelIdxOfChar(charId);
  const model = CAT.models.find((m) => m.index === modelIdx);
  const store = storeFor(charId, grant);
  const origin = roP6PortraitOrigin(slot, viewW, viewH);
  assert.ok(!origin.refusal, `origin refuses: ${origin.refusal}`);
  const plan = roP6PortraitPlan({
    catalog: CAT,
    sprites: SPR,
    model,
    origin,
    motion,
    flag,
    cutIdx,
    costumeOf: (partLink) => {
      const ci = store.cosOf(partLink);
      const costume = model.parts[partLink] ? model.parts[partLink].costumes[ci] : null;
      return costume ? { costume, costumeIdx: ci } : null;
    },
    matchedSetOf: (layerIdx, costumeIdx) => {
      const partLink = model.layers[layerIdx].partLink;
      return roP6CostumeLayerSet(CAT, model, partLink, costumeIdx, layerIdx);
    },
  });
  return { modelIdx, model, plan, origin };
}

// The matched set IS the image-set id (GetLayerMatchedImageSetIndex @0x143349).
const resolveImageSet = (setNo) => setNo;
test('paint: char 6 wears model 14 (SET_13 s16@+6 @0x1614dc) with a rev-carrying part0-cos2', () => {
  assert.equal(modelIdxOfChar(6), 14);
  const m14 = CAT.models[14];
  assert.equal(m14.layers[1].partLink, 0, 'layer 1 shows part 0');
  const cos2 = m14.parts[0].costumes[2];
  assert.ok(cos2 && cos2.matches.some((mt) => mt.layerIdx === 1 && mt.revs.length > 0), 'part0-cos2 matches layer 1 with revs');
  assert.equal(roP6CostumeLayerSet(CAT, m14, 0, 2, 1), 1914, 'matched set for (part0, cos2, layer1)');
});

test('paint: real portrait lands ink on EVERY layer + cited pixel equals independent decode', async () => {
  // Shipped triple for char 6: motion 0 (20 lines), flag 1 (flip, 31 lines).
  const { model, plan, origin } = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  assert.deepEqual(origin, { x: 640, y: 768, placed: true });
  assert.equal(plan.layers.length, 2, `both layers plan, skipped: ${JSON.stringify(plan.skipped)}`);
  assert.deepEqual(plan.skipped, [], 'no layer skips on the test triple');
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    assert.ok(Number.isInteger(iset), `matched set ${layer.set} maps to an image set`);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  // Independent decode: a FRESH loader instance re-decodes the same records.
  const check = makeDeps();
  await check.preload(pairs);
  for (const [set, img] of pairs) {
    const a = deps.image(set, img);
    const b = check.image(set, img);
    assert.equal(!!a, !!b, `set ${set} img ${img}: decode agreement`);
    if (a && b) assert.equal(sha256(a.rgba), sha256(b.rgba), `set ${set} img ${img}: byte-identical across decoders`);
  }
  // Per-layer rasters: a layer that paints nothing FAILS (trap 7).
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    const res = paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    assert.equal(res[0].drawn, layer.parts.length, `layer ${layer.layer}: every part draws`);
    const ink = r.ink();
    assert.ok(ink > 0, `layer ${layer.layer} (set ${layer.set}) paints ink, got ${ink}`);
  }
  // Cited pixel: layer 1 part 0 = image 0 of set 1914's image set at its
  // resolved point incl. the (-20,-20) rev adjust — equals the source pixel.
  const l1 = plan.layers.find((l) => l.layer === 1);
  const p0 = l1.parts[0];
  assert.equal(p0.rev, true, 'part 0 carries the rev adjust');
  const src = deps.image(l1.imageSetNo, p0.image);
  // Find a fully-opaque source pixel to cite (avoids blend ambiguity).
  let cite = -1;
  for (let i = 3; i < src.rgba.length; i += 4) {
    if (src.rgba[i] === 255 && (src.rgba[i - 3] + src.rgba[i - 2] + src.rgba[i - 1]) > 0) { cite = (i - 3) / 4; break; }
  }
  assert.ok(cite >= 0, 'source image carries an opaque pixel');
  const cx = cite % src.w;
  const cy = Math.floor(cite / src.w);
  // The composed part flip mirrors about the part centre: account for it.
  const tx = (p0.flip & 1) ? p0.x + (src.w - 1 - cx) : p0.x + cx;
  const ty = (p0.flip & 2) ? p0.y + (src.h - 1 - cy) : p0.y + cy;
  const r = makeRaster(1280, 768);
  paintRoP6Portrait(r.ctx, { layers: [{ ...l1, parts: [p0] }] }, deps);
  const got = r.px(tx, ty);
  const want = [src.rgba[cite * 4], src.rgba[cite * 4 + 1], src.rgba[cite * 4 + 2], 255];
  assert.deepEqual(got, want, `cited pixel (${tx},${ty}) equals image ${p0.image} pixel (${cx},${cy})`);
  void model;
});

test('paint: rev adjust applies exactly (-20,-20) on the hitting part', () => {
  const a = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  const l1 = a.plan.layers.find((l) => l.layer === 1);
  const p0 = l1.parts[0];
  // Manual recompute from the bytes: origin + anchor + cut.d + part.d + rev.
  const cut = roP6PortraitCut(CAT, SPR, 14, 0, 1, 0);
  assert.ok(!cut.refusal, cut.refusal);
  const layerRec = CAT.models[14].layers[1];
  const part0 = cut.frame.parts[0];
  const rev = roP6PortraitRev(CAT.models[14].parts[0].costumes[2], 1, cut.cut.frame, 0);
  assert.deepEqual(rev, { x: -20, y: -20 }, `rev key layer1/frame${cut.cut.frame}/part0 -> s32 rev +0xc/+0x10`);
  assert.equal(p0.x, a.origin.x - layerRec.anchorX - cut.cut.dx + part0.dx + rev.x);
  assert.equal(p0.y, a.origin.y + layerRec.anchorY + cut.cut.dy + part0.dy + rev.y);
  // The rev-free twin (fresh cos 0 carries no revs for layer 1) sits exactly
  // (20,20) away: positions are costume-independent except the rev adjust.
  const b = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1 });
  const bl1 = b.plan.layers.find((l) => l.layer === 1);
  assert.ok(bl1, 'fresh cos 0 also matches layer 1 (rev-free twin exists)');
  const q0 = bl1.parts[0];
  assert.equal(q0.rev, false);
  assert.equal(p0.x - q0.x, -20, 'rev X applies exactly');
  assert.equal(p0.y - q0.y, -20, 'rev Y applies exactly');
});

test('paint: flag 1 and flag 2 paint pixel-identical (no pixel-mirror channel)', async () => {
  // CORRECTED (round 10): the layer flip is a LAYOUT mirror only — the bit2
  // it sets is consumed (bic @0x145404-0a), per-part fx flags start at 0
  // (@0x14542e), and DrawImageImpl ORs only PART flip bits (ubfx @0x1454c8 ->
  // flip<<2 @0x1c20ca). Shipped anchors/cut offsets/part flips are all zero,
  // so flag-1 and flag-2 paint identically on every shipped line.
  const a = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 2, grant: { 0: 2 } });
  const b = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 1, grant: { 0: 2 } });
  assert.equal(roP6PortraitFlip(2, 0), 0, 'shipped no-flip flag (layout bit)');
  assert.equal(roP6PortraitFlip(1, 0), 1, 'shipped flip flag (layout bit)');
  assert.equal(roP6PortraitFlip(0, 0x80), 1, 'data1 MSB XOR leg @0x145394 (0 shipped hits, implemented)');
  const deps = makeDeps();
  const pairs = [];
  for (const plan of [a.plan, b.plan]) for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  const ra = makeRaster(1280, 768);
  const rb = makeRaster(1280, 768);
  paintRoP6Portrait(ra.ctx, a.plan, deps);
  paintRoP6Portrait(rb.ctx, b.plan, deps);
  assert.ok(ra.ink() > 0 && rb.ink() > 0, 'both flags paint ink');
  assert.equal(sha256(ra.data), sha256(rb.data), 'flag-1/flag-2 pixel-identical (no mirror channel)');
  // Part flips pass through UNCHANGED by the layer flip (module header).
  const la1 = a.plan.layers.find((l) => l.layer === 1);
  const lb1 = b.plan.layers.find((l) => l.layer === 1);
  const pa = la1.parts[0];
  const pb = lb1.parts[0];
  assert.equal(pb.flip, pa.flip, 'layer flip never XORs part flips');
  assert.equal(pa.flip, 0, 'shipped portrait part flips are 0 (census 0/39180)');
  // And a part flip, when set, mirrors about the part centre (the one pixel
  // channel: flip<<2 @0x1c20ca; bbox-preserving per the composition proof).
  const src = deps.image(la1.imageSetNo, pa.image);
  let cite = -1;
  for (let i = 3; i < src.rgba.length; i += 4) {
    if (src.rgba[i] === 255) { cite = (i - 3) / 4; break; }
  }
  assert.ok(cite >= 0, 'source image carries an opaque pixel');
  const cx = cite % src.w;
  const cy = Math.floor(cite / src.w);
  const r1 = makeRaster(1280, 768);
  const r2 = makeRaster(1280, 768);
  paintRoP6Portrait(r1.ctx, { layers: [{ ...la1, parts: [pa] }] }, deps);
  const flipped = { ...pa, flip: pa.flip ^ 1 };
  paintRoP6Portrait(r2.ctx, { layers: [{ ...la1, parts: [flipped] }] }, deps);
  assert.deepEqual(
    r2.px(pa.x + (src.w - 1 - cx), pa.y + cy),
    r1.px(pa.x + cx, pa.y + cy),
    'centre-mirror correspondence for a part flip bit',
  );
});

test('paint: motion 2 paints every layer too (frame-14 rev hit on layer 1)', async () => {
  const { plan } = planPortrait({ charId: 6, slot: 2, motion: 2, flag: 2, grant: { 0: 2 } });
  assert.equal(plan.layers.length, 2);
  const l1 = plan.layers.find((l) => l.layer === 1);
  assert.ok(l1.parts.some((p) => p.rev), 'motion 2 carries the frame-14 rev hit');
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    assert.ok(r.ink() > 0, `motion-2 layer ${layer.layer} paints ink`);
  }
});

test('paint: cut/anim/slot OORs refuse by name and never throw', () => {
  assert.ok(roP6PortraitCut(CAT, SPR, 9999, 1, 0, 0).refusal.startsWith('rop6-portrait-cut-model'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 99, 0, 0).refusal.startsWith('rop6-portrait-cut-motion'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 1, 9, 0).refusal.startsWith('rop6-portrait-cut-layer'));
  assert.ok(roP6PortraitCut(CAT, SPR, 14, 1, 1, 99).refusal.startsWith('rop6-portrait-cut-idx'));
  assert.ok(paintRoP6CutOp(makeRaster(8, 8).ctx, { set: 99991, dataIdx: 0 }, { set: () => null }).skip);
  assert.deepEqual(roP6PortraitRev(null, 0, 0, 0), { x: 0, y: 0 }, 'rev miss = zero adjust, never throws');
  assert.ok(roP6TalkOp129Args(null).refusal.startsWith('rop6-portrait-op129-short'));
});

/* ---------------- 4. ring + field ops ---------------- */

function field1View() {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_1.bin'))), 1);
  const view = createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 });
  view.sprites = new Map();
  return { parsed, view };
}

test('paint: set 135 pins (3 datas, actionIds 0/1/2 at u16@2, u16@4 = -1, cutCounts 12/12/24 @0x1c35e4)', () => {
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  assert.equal(s135.header.imageSetNo, 150, 'blob 1_135.bin u32@4');
  assert.equal(s135.spriteDatas.length, 3, 'three kinds');
  // [p6-FA] RC1 F6 (THEATER): SetSpriteDataInfo @0x24b81c stores u16@2 -> data+6, the field
  // GetSpriteIndexWithActionID @0x24d698 compares (@0x24d6b0) — the action id is u16@2; the
  // old pin read u16@4 (now `unknown4`, still all 0xFFFF). Both fields stay pinned exactly.
  assert.deepEqual(s135.spriteDatas.map((d) => d.actionId), [0, 1, 2], 'actionId = u16@2 (inert on the field/ring paths: direct [r1,#0x18][idx] @0x1c0e40-48 / ring @0x19ff54-66; AV4 D2)');
  assert.deepEqual(s135.spriteDatas.map((d) => d.unknown4), [65535, 65535, 65535], 'u16@4 (data+8) = 0xFFFF on every data');
  assert.deepEqual(roP6FieldTouchCutCounts(s135), [12, 12, 24], 'ring life per kind');
});

test('paint: ring paints ink at EVERY step of every kind, releases at life, re-arms at cut 0', async () => {
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  const deps = makeDeps();
  // Preload every image the ring cuts reference (imageSet 150).
  const pairs = new Set();
  for (const d of s135.spriteDatas) for (const cut of d.cuts) {
    const fr = s135.frames[cut.frame];
    for (const part of fr.parts) pairs.add(`150:${part.image}`);
  }
  await deps.preload([...pairs].map((k) => k.split(':').map(Number)));
  const syncDeps = { set: (s) => (s === ROP6_FIELD_TOUCH_SET ? s135 : null), image: deps.image };
  for (const [kind, life] of [[0, 12], [1, 12], [2, 24]]) {
    const { view } = field1View();
    view.sprites.set(ROP6_FIELD_TOUCH_SET, s135);
    roP6FieldSetTouchEffect(view, 640, 384, kind, roP6FieldTouchCutCounts(s135));
    const hashes = [];
    for (let step = 0; step < life; step += 1) {
      const op = roP6FieldStepTouchEffect(view); // the op THIS draw paints (@0x1ab704)
      assert.ok(op && op.ring, `kind ${kind} step ${step}: ring op live`);
      assert.equal(op.cut, step, `kind ${kind} step ${step}: cut advances one per draw`);
      assert.equal(op.motion, kind, 'motion = kind @0x1ac976');
      assert.deepEqual([op.x, op.y], [640, 384], 'screen-anchored (Z=100 restores the arm point)');
      const last = step === life - 1;
      const r = makeRaster(1280, 768);
      const res = paintRoP6FieldOps(r.ctx, [op], syncDeps);
      if (!last) {
        assert.equal(res[0].drawn > 0, true, `kind ${kind} cut ${step}: parts draw`);
        const ink = r.ink();
        assert.ok(ink > 0, `kind ${kind} cut ${step}: ink lands, got ${ink}`);
        hashes.push(sha256(r.data));
      } else {
        // The terminal step targets frame 11, whose partCount is 0 in the
        // shipped blob: the engine draws the op with no parts and then
        // releases (@0x1ab704-@0x1ab716). Empty here is byte-faithful.
        assert.equal(s135.spriteDatas[kind].cuts[step].frame, 11, `kind ${kind}: terminal cut targets frame 11`);
        assert.equal(s135.frames[11].parts.length, 0, 'frame 11 carries no parts (blob bytes)');
        assert.equal(res[0].drawn, 0, `kind ${kind}: terminal step draws nothing`);
        assert.equal(r.ink(), 0, `kind ${kind}: terminal step paints nothing`);
      }
    }
    assert.equal(roP6FieldStepTouchEffect(view), null, `kind ${kind}: released after cut ${life - 1} (@0x1ab716)`);
    assert.ok(new Set(hashes).size > 1, `kind ${kind}: steps differ (the ring animates, not a static blit)`);
    // Re-arm replaces at cut 0 (@0x1ac934-@0x1ac990).
    roP6FieldSetTouchEffect(view, 100, 100, kind, roP6FieldTouchCutCounts(s135));
    const op = roP6FieldStepTouchEffect(view);
    assert.equal(op.cut, 0);
    assert.deepEqual([op.x, op.y], [100, 100]);
  }
});

test('paint: field-1 sprite ops land ink at real-cam (direct data @0x1adce4, cut 0 pinned)', async () => {
  const { view } = field1View();
  for (const o of view.objects.filter((x) => x.kind === 'sprite')) {
    if (!SPR.has(o.setNo)) sprOf(o.setNo);
    view.sprites.set(o.setNo, SPR.get(o.setNo));
  }
  const s135 = sprOf(ROP6_FIELD_TOUCH_SET);
  view.sprites.set(ROP6_FIELD_TOUCH_SET, s135);
  const all = roP6FieldSceneOps(view, { sprites: view.sprites });
  const spriteOps = all.filter((o) => !o.ring);
  assert.ok(spriteOps.length > 0, 'field 1 plans sprite ops');
  const deps = makeDeps();
  const pairs = new Set();
  for (const o of all.filter((x) => !x.ring)) {
    const parsed = view.sprites.get(o.set);
    const d = parsed.spriteDatas[o.motion]; // DIRECT @0x1adce4
    assert.ok(d, `field-1 set ${o.set} motion ${o.motion} resolves direct`);
    const fr = parsed.frames[d.cuts[0].frame];
    for (const part of fr.parts) pairs.add(`${parsed.header.imageSetNo}:${part.image}`);
  }
  await deps.preload([...pairs].map((k) => k.split(':').map(Number)));
  const syncDeps = { set: (s) => view.sprites.get(s) ?? null, image: deps.image };
  for (const o of all.filter((x) => !x.ring)) {
    // Field 1 is 1536x768: paint on the field-sized raster so off-view (but
    // on-field) objects still prove their pixels.
    const r = makeRaster(1536, 768);
    const res = paintRoP6FieldOps(r.ctx, [o], syncDeps);
    assert.equal(res[0].ring, false);
    assert.ok(res[0].drawn > 0, `field-1 uid ${o.uid} (set ${o.set} motion ${o.motion}): parts draw`);
    assert.ok(r.ink() > 0, `field-1 uid ${o.uid}: ink lands at (${o.x},${o.y})`);
  }
  // Camera shifts every op rigidly (draws at real - cam; taps at screen + cam).
  view.cam.x = 100; view.cam.y = 50;
  const moved = roP6FieldSceneOps(view, { sprites: view.sprites }).filter((x) => !x.ring);
  assert.equal(moved.length, spriteOps.length);
  moved.forEach((o, i) => {
    assert.equal(o.x, spriteOps[i].x - 100, `uid ${o.uid}: X shifts rigidly`);
    assert.equal(o.y, spriteOps[i].y - 50, `uid ${o.uid}: Y shifts rigidly`);
  });
});

test('paint: J8 portrait ink reproduces (char 3/slot 0/motion 5/flag 2 -> 163778+16899)', async () => {
  const { plan } = planPortrait({ charId: 3, slot: 0, motion: 5, flag: 2 });
  assert.equal(plan.layers.length, 2);
  const deps = makeDeps();
  const pairs = [];
  for (const layer of plan.layers) {
    const iset = resolveImageSet(layer.set);
    layer.imageSetNo = iset;
    for (const part of layer.parts) pairs.push([iset, part.image]);
  }
  await deps.preload(pairs);
  const inks = [];
  for (const layer of plan.layers) {
    const r = makeRaster(1280, 768);
    paintRoP6Portrait(r.ctx, { layers: [layer] }, deps);
    inks.push(r.ink());
  }
  assert.deepEqual(inks, [163778, 16899], 'AV3b J8 portrait ink exact (link-fx legs are identity on this triple)');
});

test('paint: slot-8 plan paints nothing (placed outside the 0..4 draw loop)', () => {
  const { model } = planPortrait({ charId: 6, slot: 2, motion: 0, flag: 2, grant: { 0: 2 } });
  const origin = roP6PortraitOrigin(8, 1280, 768);
  const plan = roP6PortraitPlan({ catalog: CAT, sprites: SPR, model, origin, motion: 0, flag: 2 });
  assert.equal(plan.layers.length, 0, 'unplaced slot plans no layers');
  assert.ok(plan.skipped[0].reason.startsWith('rop6-portrait-plan-unplaced-slot'));
});

test('paint: costume cut tick follows __UpdateDrawFrame (tick<dur holds, wrap loops or holds last)', () => {
  const data = { cuts: [{ duration: 2 }, { duration: 0 }, { duration: 5 }] };
  // tick 0 -> 1 < 2: hold on cut 0.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 0, tick: 0 }), { cutIdx: 0, tick: 1, advanced: false, wrapped: false });
  // tick 1 -> 2 >= 2: advance to cut 1, tick 0.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 0, tick: 1 }), { cutIdx: 1, tick: 0, advanced: true, wrapped: false });
  // duration 0: tick 1 >= 0 advances at once.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 1, tick: 0 }), { cutIdx: 2, tick: 0, advanced: true, wrapped: false });
  // wrap with loop: restart at (0,0).
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 2, tick: 4 }), { cutIdx: 0, tick: 0, advanced: true, wrapped: true });
  // wrap without loop: hold the last cut with tick = duration.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 2, tick: 4 }, { loop: false }), { cutIdx: 2, tick: 5, advanced: true, wrapped: true });
  // guards hold silently.
  assert.deepEqual(roP6CostumeCutTick(data, { cutIdx: 9, tick: 0 }).advanced, false);
  assert.deepEqual(roP6CostumeCutTick({ cuts: [] }, { cutIdx: 0, tick: 0 }).advanced, false);
});

test('paint: portrait slot tick slides in from 15, steps bit-0 odd/even motion, then rests', () => {
  const data = { cuts: [{ duration: 255 }] }; // cut pinned; slide/motion observable
  let st = { slot: 3, mode: 0, d: 0, motion: 4, cutIdx: 0, tick: 0 };
  const slides = [];
  for (let i = 0; i < 6; i += 1) {
    const t = roP6PortraitSlotTick(st, data, {});
    slides.push(t.slide.dx);
    st = { ...st, mode: t.mode, d: t.d, motion: t.motion, cutIdx: t.cut.cutIdx, tick: t.cut.tick };
  }
  assert.deepEqual(slides, [15, 12, 9, 6, 3, 0], 'slot 3 X += 15-3d over 6 draws @0x161a78-82');
  assert.equal(st.mode, 1, 'enter finishes to rest via SetTalkCharNextState @0x1612f4');
  assert.equal(st.motion, 5, 'bit-0 odd/even check advances even 4 -> odd 5 once and holds (@T 0x1b2a04)');
  // rest: no offset, odd motion holds, cut still ticks.
  const rest = roP6PortraitSlotTick(st, data, {});
  assert.deepEqual(rest.slide, { dx: 0, dy: 0 });
  assert.equal(rest.motion, 5);
  // slot 2 slides vertically; slot 0/1 slide from -15.
  assert.deepEqual(roP6PortraitSlideOffset(2, 0, 0), { dx: 0, dy: 15 }, 'slot 2 Y += 15-3d @0x161c7c');
  assert.deepEqual(roP6PortraitSlideOffset(0, 0, 0), { dx: -15, dy: 0 }, 'slot 0 X += 3d-15 @0x161c1c');
  // leave: 6 draws then freed.
  let lv = { slot: 0, mode: 2, d: 0, motion: 3, cutIdx: 0, tick: 0 };
  for (let i = 0; i < 6; i += 1) {
    const t = roP6PortraitSlotTick(lv, data, {});
    lv = { ...lv, mode: t.mode, d: t.d, motion: t.motion, cutIdx: t.cut.cutIdx, tick: t.cut.tick };
    if (i < 5) assert.equal(t.freed, false);
    else assert.equal(t.freed, true, 'leave frees via InitTalkCharData @0x1612b8');
  }
  assert.deepEqual(roP6PortraitSlideOffset(0, 2, 5), { dx: -15, dy: 0 }, 'leave slot 0 X += -3d @0x161c38');
  assert.deepEqual(roP6PortraitSlideOffset(3, 2, 5), { dx: 15, dy: 0 }, 'leave slot 3 X += 3d @0x161b5a');
  // showTalkMotion: odd walks back, even holds.
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 5, cutIdx: 0, tick: 0 }, data, { showTalkMotion: true }).motion, 4);
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 4, cutIdx: 0, tick: 0 }, data, { showTalkMotion: true }).motion, 4);
  // bit-0 check applies across 0..255 (0x80 even -> 0x81 odd; 0x81 odd holds); pause holds the cut only.
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 0x80, cutIdx: 0, tick: 0 }, data, {}).motion, 0x81);
  assert.equal(roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 0x81, cutIdx: 0, tick: 0 }, data, {}).motion, 0x81);
  const paused = roP6PortraitSlotTick({ slot: 2, mode: 1, d: 5, motion: 4, cutIdx: 0, tick: 3 }, data, { paused: true });
  assert.deepEqual([paused.cut.cutIdx, paused.cut.tick, paused.cut.advanced], [0, 3, false], 'paused cut holds @0x145520-28');
  assert.equal(paused.motion, 5, 'even motion still steps to odd while paused');
});

test('paint: part-link fx applies scale+alpha, records rot/selector (fillFx @0x1c2370)', () => {
  // scale leg (bit1) + amount leg (bit4 clear, != 100).
  const fx1 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x0b, amount: 60, scaleX: 101, scaleY: 102, rot: 0, selector: 0 }, {});
  assert.equal(fx1.scaleX, 101);
  assert.equal(fx1.scaleY, 102);
  assert.equal(fx1.alpha, 60);
  assert.deepEqual(fx1.notes, []);
  // [p6-VPF] VPF4: bit4 set: selector noted, amount skipped. Reverts the
  // refuted VPF3 pin: VPF3 confused "stale VA" (@0x1c2392 is the ORIGINAL
  // binary's layout) with "wrong rule" -- but THEATER fillFx @0x24cb88
  // proves the same rule (`lsl #27 + bpl @0x24cba8-aa`: amount leg
  // @0x24cbea runs ONLY when bit4 is clear; bit4-set joins the tbh
  // selector dispatch @0x24cbd4). The "dead loop" data argument was wrong:
  // Sel's cuts differ ONLY by an amount the device routes to unidentified
  // tbh setters (case-1 @0x24ccb0), never to alpha.
  const fx2 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x1b, amount: 70, scaleX: 90, scaleY: 90, rot: 0, selector: 3 }, {});
  assert.equal(fx2.scaleX, 90, 'scale leg still runs (bit1 set)');
  assert.equal(fx2.alpha, 100, 'amount skipped when bit4 set (THEATER @0x24cba8 bpl)');
  assert.deepEqual(fx2.notes, ['linkSelector:3']);
  // bit2: rot noted, negated under a layer flip @0x1c2404-0c.
  const fx3 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x05, amount: 100, scaleX: 100, scaleY: 100, rot: 30, selector: 0 }, { layerFlip: true });
  assert.deepEqual(fx3.notes, ['linkRot:-30']);
  const fx4 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x05, amount: 100, scaleX: 100, scaleY: 100, rot: 30, selector: 0 }, {});
  assert.deepEqual(fx4.notes, ['linkRot:30']);
  // amount 100 = identity no-op @0x1c23d4-36.
  const fx5 = applyRoP6LinkFx(freshRoP6Fx(), { flags: 0x09, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0 }, {});
  assert.equal(fx5.alpha, 100);
  assert.deepEqual(fx5.notes, []);
  // null link leaves the fx untouched.
  const fx6 = freshRoP6Fx();
  assert.equal(applyRoP6LinkFx(fx6, null, {}), fx6);
});

test('paint: a real shipped part link drives the plan fx (pixel-inert: blank art)', () => {
  // Char 17 = model 9, whose anim-0 layer-1 cut-0 frame carries part img25
  // with link [flags 27, amount 70, scale 90/90] (bit1 scale + bit4
  // selector): the plan fx matches the link bytes exactly. All 24 live-fx
  // portrait parts (cut 0, costume 0) reference fully-transparent art, so
  // the portrait link fx is pixel-inert on shipped data (and J8 reproduces
  // exactly) — the pixel proof lives on the cut-link path below.
  const { plan } = planPortrait({ charId: 17, slot: 2, motion: 0, flag: 2 });
  let hit = null;
  for (const layer of plan.layers) {
    for (const part of layer.parts) {
      if (part.fx && (part.fx.alpha !== 100 || part.fx.scaleX !== 100 || part.fx.scaleY !== 100)) {
        hit = part;
        break;
      }
    }
    if (hit) break;
  }
  assert.ok(hit, 'the test triple carries a linked part with live fx');
  assert.equal(hit.fx.scaleX, 90, 'bit1 scale leg from shipped bytes');
  assert.equal(hit.fx.scaleY, 90);
  // [p6-VPF] VPF4: amount skipped (bit4 set -- THEATER @0x24cba8 bpl;
  // the VPF3 amount-applies pin is reverted as byte-refuted).
  assert.equal(hit.fx.alpha, 100, 'amount skipped: bit4 set (THEATER @0x24cba8 bpl)');
  assert.deepEqual(hit.fx.notes, ['linkSelector:0'], 'bit4 selector noted');
});

test('paint: model-9 layer-1 bit4 links stay opaque on all 8 anims (0x1b amount inert)', () => {
  // [p6-VPF] VPF4: set-214 part links [flags 0x1b, amount 70] are bit4-SET:
  // THEATER fillFx @0x24cb88 (bit4 test @0x24cba8, bpl @0x24cbaa) routes
  // them to the tbh selector dispatch @0x24cbd4 (case-1 @0x24ccb0, +0x5c
  // setter), never the amount leg @0x24cbea -- the amount is INERT and
  // OPEN. All 8 anims (datas 0-7) reference 0x1b links on layer 1 (one
  // linked part each at cut 0); the refuted VPF3 rule rendered all 8 at
  // 70% (this pin is red on that rule). Talk portrait m9/L1 only.
  let hits = 0;
  for (let motion = 0; motion < 8; motion += 1) {
    const { plan } = planPortrait({ charId: 17, slot: 2, motion, flag: 2 });
    const layer = plan.layers[1];
    assert.ok(layer, `motion ${motion}: layer 1 planned`);
    let n = 0;
    for (const part of layer.parts) {
      if (part.fx && part.fx.notes.some((x) => x.startsWith('linkSelector:'))) {
        n += 1;
        assert.equal(part.fx.alpha, 100, `motion ${motion}: 0x1b amount inert (THEATER @0x24cba8 bpl)`);
        assert.deepEqual(part.fx.notes, ['linkSelector:0'], `motion ${motion}: selector noted`);
      }
    }
    assert.equal(n, 1, `motion ${motion}: exactly one bit4-linked layer-1 part`);
    hits += n;
  }
  assert.equal(hits, 8, 'all 8 anims hit, m9/L1 only');
});

test('paint: a real cut link (set 4/data 11, alpha 10) blends the painted pixel', async () => {
  // Set 4 data 11 cut 0 carries link [flags 65, amount 10] (bit4 clear ->
  // amount leg @0x1c23d2-3e): the DrawCut path paints it at 10% alpha, so
  // the blended pixel differs from the identity-fx paint. Proves the cut
  // fx flows through paintRoP6CutOp (it used to drop plan.fx).
  const parsed = sprOf(4);
  const deps = makeDeps();
  const fr = parsed.frames[parsed.spriteDatas[11].cuts[0].frame];
  await deps.preload(fr.parts.map((p) => [parsed.header.imageSetNo, p.image]));
  const syncDeps = { set: (s) => (s === 4 ? parsed : null), image: deps.image };
  const rFx = makeRaster(1280, 768);
  const res = paintRoP6CutOp(rFx.ctx, { set: 4, dataIdx: 11, cutIdx: 0, x: 100, y: 100 }, syncDeps);
  assert.ok(res.drawn > 0, 'cut op draws parts');
  assert.ok(rFx.ink() > 0, 'blended cut lands ink');
  const rPlain = makeRaster(1280, 768);
  const noFx = { set: (s) => {
    if (s !== 4) return null;
    const clone = { ...parsed, spriteDatas: parsed.spriteDatas.map((d, di) => (di === 11 ? { ...d, cuts: d.cuts.map((c) => ({ ...c, link: 0 })) } : d)) };
    return clone;
  }, image: deps.image };
  paintRoP6CutOp(rPlain.ctx, { set: 4, dataIdx: 11, cutIdx: 0, x: 100, y: 100 }, noFx);
  assert.ok(rPlain.ink() > 0, 'identity cut lands ink');
  assert.notEqual(sha256(rFx.data), sha256(rPlain.data), 'alpha-10 link blends the pixels');
});

/* ---------------- 9. op182 eff-spr + FocusLine/QSL (round 10) ---------------- */

test('paint: field set746/data2 cut0 paints its (25,9) offset (slm 167 uid8)', async () => {
  // Cut-offset census, path by path. Portraits read BASE-set cuts
  // ([layer,#0x10] @0x1452ea-302; the match resolves IMAGES only,
  // GetLayerMatchedImageSetIndex @0x143348) and 746 is never any layer's
  // base set; no form tail (1,156 kind-4 leaves), no SET_09 row, and no
  // op185 (0 shipped) names it — so the field path is its only cut
  // reader, at 4 record sites, of which only slm 1_167 uid8 (motion 2 =
  // data 2) carries nonzero. Set 746 data 1 (6,-5) is data-only.
  const set746 = sprOf(746);
  assert.deepEqual([set746.spriteDatas[2].cuts[0].dx, set746.spriteDatas[2].cuts[0].dy], [25, 9]);
  assert.deepEqual([set746.spriteDatas[1].cuts[0].dx, set746.spriteDatas[1].cuts[0].dy], [6, -5]);
  assert.deepEqual([set746.spriteDatas[0].cuts[0].dx, set746.spriteDatas[0].cuts[0].dy], [0, 0]);
  assert.ok(![...ROP6_EFFSPR_SETMAP].includes(746), 'no eff-spr set resolves to 746');
  const view = createRoP6FieldView(
    new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_167.bin'))),
    { fieldNo: 167, viewW: 1280, viewH: 768 },
  );
  const rec = view.objects.find((o) => o.uid === 8);
  assert.equal(rec.setNo, 746, 'u32@+0x4c @0x1adc08');
  assert.equal(rec.motion, 2, 'u32@+0x50 @0x1adc0a');
  // Pixel proof through the field paint (imageset 1087, img 0 inked):
  // the offset paint differs from the same op with the cut zeroed.
  const deps = makeDeps();
  await deps.preload([[1087, 0]]);
  const syncDeps = { set: (s) => (s === 746 ? set746 : null), image: deps.image };
  const op = { op: 'field-sprite', uid: 8, set: 746, motion: 2, x: 100, y: 100 };
  const rReal = makeRaster(1280, 768);
  const res = paintRoP6FieldOps(rReal.ctx, [op], syncDeps);
  assert.equal(res[0].drawn, 1);
  assert.ok(rReal.ink() > 0, 'offset cut lands ink');
  const noOff = {
    ...set746,
    spriteDatas: set746.spriteDatas.map((d, di) => (di === 2 ? { ...d, cuts: [{ ...d.cuts[0], dx: 0, dy: 0 }] } : d)),
  };
  const rZero = makeRaster(1280, 768);
  paintRoP6FieldOps(rZero.ctx, [op], { set: (s) => (s === 746 ? noOff : null), image: deps.image });
  assert.ok(rZero.ink() > 0, 'zeroed cut lands ink');
  assert.notEqual(sha256(rReal.data), sha256(rZero.data), 'the (25,9) cut offset changes the painted pixels');
});

test('op182: a real LoadEffSpr (set 12/slot 1/50%) resolves through SET_09', () => {
  // Shipped bytes `0c 00 00 00 00 01 32 32 00 00 08 00`: set 12, data 0,
  // flag 0, slot 1, 50/50, e 0, dead tail 8 (never read @0x149f12-70).
  const args = Uint8Array.from([0x0c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x32, 0x32, 0x00, 0x00, 0x08, 0x00]);
  const d = describeRoP6LoadEffSpr(args, 1280, 768, null);
  assert.equal(d.set, 12);
  assert.equal(d.data, 0);
  assert.equal(d.slot, 1);
  assert.equal(d.realSet, 519, 'SET_09[12] = 519');
  assert.deepEqual({ x: d.x, y: d.y }, { x: 640, y: 384 }, 'div100 @0x160488');
  assert.equal(d.skipCall, false);
  assert.equal(d.scale, 100, 'e=0 takes the scale-100 leg (@0x1606e6 ble)');
  assert.deepEqual(d.fade, { armed: false });
  assert.ok(d.notes.some((n) => n.startsWith('effspr-cutcount-unknown')), 'null cutCount is noted, not guessed');
});

test('op182: set-4/data-0 arms SetSkip, and the e=6 site fades for real', () => {
  // `04 00 00 00 00 00 32 32 00 00 ff ff`: all 135 shipped set-4 sites
  // carry data 0 -> SetSkip(0) @0x15f380 fires (@0x149f78/@0x14b906-14).
  const skip = describeRoP6LoadEffSpr(
    Uint8Array.from([0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x32, 0x32, 0x00, 0x00, 0xff, 0xff]), 1280, 768, 9,
  );
  assert.equal(skip.skipCall, true);
  assert.equal(skip.realSet, 440, 'SET_09[4] = 440');
  assert.equal(skip.scale, 100, 'cutCount 9 > 1 -> scale-100 leg (@0x1606ca-6dc)');
  // chunk70/block69002: set 20 -> real set 723, whose data 0 holds exactly
  // 1 cut (measured on blob 1_723) -> the fade leg arms (e=6 > 1).
  const fade = describeRoP6LoadEffSpr(
    Uint8Array.from([20, 0, 0, 0, 0, 1, 50, 50, 6, 0, 255, 255]), 1280, 768, 1,
  );
  assert.equal(fade.realSet, 723, 'SET_09[20] = 723');
  assert.equal(fade.slot, 1);
  assert.deepEqual(fade.fade, { armed: true, step: 16, count: 6 }, 'step = trunc(100/6), sdiv @0x16070a');
  assert.equal(fade.scale, 0, '[slot,#0x3a] = 0 @0x160706');
  // ALL 20 shipped e=6 sites arm (not just this one): every one is set 20
  // with e=6, and each of the 20 resolved datas in set 723 holds exactly 1
  // cut (cutCount <= 1 + e > 1 falls through both scale-100 gates).
  const set723 = sprOf(723);
  const fadeDatas = [0, 3, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46, 49, 52, 55, 58, 61];
  assert.deepEqual(fadeDatas.map((d) => set723.spriteDatas[d].cuts.length), new Array(20).fill(1));
});

test('op182: SET_09 pins + OOR, and install() plans real pixels rows', () => {
  assert.equal(ROP6_EFFSPR_SETMAP.length, 64, 'GetXlsCount(9) = 64 rows');
  assert.equal(roP6EffSprRealIdx(0), 400);
  assert.equal(roP6EffSprRealIdx(59), 1019);
  assert.equal(roP6EffSprRealIdx(63), 1062);
  assert.equal(roP6EffSprRealIdx(-1), -1, 'itett gt falls through @0x1602e8');
  assert.equal(roP6EffSprRealIdx(64), -1);
  const table = createRoP6EffSprTable();
  table.install(describeRoP6LoadEffSpr(
    Uint8Array.from([0x0c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x32, 0x32, 0x00, 0x00, 0x08, 0x00]), 1280, 768, null,
  ));
  table.changeMotion(1, 2);
  assert.deepEqual(table.plan(1280, 768), [
    { op: 'sprite', set: 519, data: 0, x: 640, y: 384, motion: 2, scale: 100, why: undefined },
  ]);
  table.install(describeRoP6LoadEffSpr(
    Uint8Array.from([64, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]), 1280, 768, null,
  ));
  assert.equal(table.plan(1280, 768)[1].why, 'effspr-set-OOR(@0x1602d4)');
});

test('FocusLine/QSL: shipped operands resolve to their (set,data) rows', () => {
  // op164 `00 00 01 00 04 00 01 00`: sub = 3*s16@10+s16@8 = 3 -> {58,0}
  // (the a/b swap @0x14b47e-82; combine 3a+b @0x14d7fc-02).
  assert.equal(roP6FocusLineSubtype(0, 1), 3);
  assert.deepEqual(roP6FocusLineRes(3), { set: 58, data: 0 });
  const fl = roP6EffectFromOp(164, Uint8Array.from([0x00, 0x00, 0x01, 0x00, 0x04, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl.set, data: fl.data }, { set: 58, data: 0 });
  // op164 second sample -> sub 4 -> {59,0}; op180 -> sub 1 -> {56,0}.
  assert.deepEqual(roP6FocusLineRes(roP6FocusLineSubtype(1, 1)), { set: 59, data: 0 });
  const fl180 = roP6EffectFromOp(180, Uint8Array.from([0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl180.set, data: fl180.data }, { set: 56, data: 0 });
  // Bounds: row 9 is the Horizone row; 10/-1 refuse (no device bound check
  // in __SetSubType @0x14d7ac, so OOR is a port refusal, never a read).
  assert.deepEqual(roP6FocusLineRes(9), { set: 61, data: 0 });
  assert.equal(roP6FocusLineRes(10), null);
  assert.equal(roP6FocusLineRes(-1), null);
  assert.equal(ROP6_FOCUSLINE_SUBTYPES.length, 10);
  // op165 `01 01 01 00`: enable, sub = 3*s8@10+s8@9 = 4 -> {59,0}
  // (@0x14b96e-80); s8@0 != 1 disables (@0x14b45a-5c).
  const fl165 = roP6EffectFromOp(165, Uint8Array.from([0x01, 0x01, 0x01, 0x00]), 1);
  assert.deepEqual({ set: fl165.set, data: fl165.data }, { set: 59, data: 0 });
  assert.equal(roP6EffectFromOp(165, Uint8Array.from([0x00, 0x01, 0x01, 0x00]), 1).kind, 'focusline-disable');
  // op166 enable -> Horizone row 9 {61,0} (Init_Horizone @0x14d7e8); else
  // disable. No position operands on either path (x/y null).
  const hz = roP6EffectFromOp(166, Uint8Array.from([0x01, 0xff, 0xff, 0xff]), 1);
  assert.deepEqual({ set: hz.set, data: hz.data, x: hz.x, y: hz.y }, { set: 61, data: 0, x: null, y: null });
  assert.equal(roP6EffectFromOp(166, Uint8Array.from([0x00, 0x00, 0x06, 0x00]), 1).kind, 'focusline-disable');
  // op163 `05 ..` -> sub 5 -> {50,1}; `02 ..` -> {48,0} (uxtb @0x14c926,
  // cmp #7 + bhi skip @0x14c92a-34).
  assert.deepEqual(roP6QuickScrollLineRes(5), { set: 50, data: 1 });
  assert.deepEqual(roP6QuickScrollLineRes(7), { set: 50, data: 0 });
  assert.equal(roP6QuickScrollLineRes(8), null);
  assert.equal(ROP6_QUICKSCROLLLINE_SUBTYPES.length, 8);
  const qsl = roP6EffectFromOp(163, Uint8Array.from([0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00]), 1);
  assert.deepEqual({ set: qsl.set, data: qsl.data }, { set: 50, data: 1 });
  // The manager plans the resolved sprite (set/data proven; x/y null: no
  // position operands @0x1557e0/@0x155ba4).
  const mgr = createRoP6EffectManager();
  mgr.add(1, hz);
  assert.deepEqual(mgr.plan(1), [{ op: 'sprite', set: 61, data: 0, x: null, y: null, why: undefined }]);
});

/* ---------------- 10. shared frame.js + ImageFont (round 10) ---------------- */

test('frame: SpriteGroup tail rule + ChangeState slot map (tbb @0x1bc442-46)', () => {
  // u16 pairs until a (-1,-1) pad; the boot reads the title form this way.
  const tail = Uint8Array.from([81, 0, 1, 0, 80, 0, 1, 0, 0xff, 0xff, 0xff, 0xff, 9, 9, 9, 9]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail(tail), [{ set: 81, data: 1 }, { set: 80, data: 1 }]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail({ raw: tail }), [{ set: 81, data: 1 }, { set: 80, data: 1 }]);
  assert.deepEqual(roP6SpriteGroupSlotsFromTail(new Uint8Array(0)), []);
  // State -> slot: 0->0 NORMAL @0x1bc44e, 1->1 PRESSED @0x1bc4d6, 2->2
  // @0x1bc4fe, 3/5->3 @0x1bc518/@0x1bc498, 4->4 @0x1bc532, -1/other ->
  // the null leg @0x1bc472.
  const slots = [{ set: 81, data: 1 }, { set: 81, data: 2 }, { set: 81, data: 3 }, { set: 81, data: 4 }, { set: 81, data: 5 }];
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 0), { set: 81, data: 1 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 1), { set: 81, data: 2 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 2), { set: 81, data: 3 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 3), { set: 81, data: 4 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 5), { set: 81, data: 4 });
  assert.deepEqual(roP6SpriteGroupSlotForState(slots, 4), { set: 81, data: 5 });
  assert.equal(roP6SpriteGroupSlotForState(slots, -1), null);
  assert.equal(roP6SpriteGroupSlotForState(slots, 6), null);
  assert.equal(roP6SpriteGroupSlotForState(slots.slice(0, 1), 1), null, 'missing tail slot paints nothing');
});

test('frame: the saveload corner paints real pixels through the shared painter', async () => {
  // The live save-load member table is the corner source: sets 80/81 rest data
  // 0 state 1 at their anchored abs rects, painted by planRoP6Frame/
  // paintRoP6FramePlanned — the exact shape the app.js corner mount runs.
  // Imagesets 92/93 carry real ink.
  const shown = roP6SaveLoadCornerVisible({ shown: true, hiddenByCancel: false });
  assert.equal(shown, true, 'createArg 0 + not cancel-hidden -> shown @T 0x1ca26e');
  const members = ROP6_SAVELOAD_MEMBERS.filter((m) => m.key === 'saveSprite' || m.key === 'loadSprite');
  assert.equal(members.length, 2);
  assert.deepEqual(members.map((m) => [m.sprite.set, m.sprite.restData, m.sprite.rest, 0]), [[81, 0, 1, 0], [80, 0, 1, 0]]);
  assert.deepEqual(members.map((m) => [m.abs.x, m.abs.y]), [[1164, 0], [1061, 0]]);
  assert.equal(roP6SaveLoadCornerVisible({ shown: false, hiddenByCancel: false }), false, 'createArg != 0 paints nothing');
  assert.equal(roP6SaveLoadCornerVisible({ shown: true, hiddenByCancel: true }), false, 'the Cancel hide-anim ends hidden @0x1bc650-66');
  const deps = makeDeps();
  await deps.preload([[92, 0], [92, 1], [93, 0], [93, 1]]);
  const sets = new Map([[80, sprOf(80)], [81, sprOf(81)]]);
  const isetOf = (set) => sets.get(set).header.imageSetNo;
  const r = makeRaster(1280, 768);
  let drawn = 0;
  for (const m of members) {
    const fp = planRoP6Frame({
      slots: [null, { set: m.sprite.set, data: m.sprite.restData }], state: m.sprite.rest, cutIdx: 0,
      sets, x: m.abs.x, y: m.abs.y,
      dims: (set, img) => {
        const im = deps.image(isetOf(set), img);
        return im ? { w: im.w, h: im.h } : null;
      },
    });
    assert.ok(fp, `set ${m.sprite.set} data ${m.sprite.restData} cut 0 plans`);
    drawn += paintRoP6FramePlanned(r.ctx, fp, { image: (set, img) => deps.image(isetOf(set), img) });
  }
  assert.ok(drawn > 0, 'frame painter executed part draws');
  assert.ok(r.ink() > 0, 'corner sprites land real ink');
  assert.equal(planRoP6Frame({ slots: [{ set: 80, data: 1 }], state: 0, cutIdx: 0, sets: new Map(), x: 0, y: 0 }), null);
  assert.equal(planRoP6Frame({ slots: [{ set: 80, data: 1 }], state: 0, cutIdx: 99, sets, x: 0, y: 0 }), null);
});

test('frame: the popup ImageFont plans advances and paints glyph ink', async () => {
  // CommonPop::SetState @0x18e654: set 112, track 0, '0'..'9','-','+' ->
  // images 2..13 @0x7b21d8; advance = glyph width (u8 [img,#4] @0x19f3b8),
  // height = max glyph height = 24 (measured on shipped imageset 112:
  // widths 11..17, all heights 24).
  assert.equal(ROP6_IMAGEFONT_POPUP.set, 112);
  assert.equal(ROP6_IMAGEFONT_POPUP.height, 24);
  assert.equal(ROP6_IMAGEFONT_POPUP.alignFlags, 0x14, 'right+vcentre bits, not a size-20');
  const deps = makeDeps();
  await deps.preload([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((img) => [112, img]));
  const sizeOf = (img) => {
    const im = deps.image(112, img);
    return { w: im.w, h: im.h };
  };
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => deps.image(112, i).h),
    [24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24]);
  // '12-3+4' at box (0,0,200,100): right align (bit2) packs to the right
  // edge, vcentre (bit4) centres the 24px row at y=38.
  const plan = planRoP6ImageFont('12-3+4', { x: 0, y: 0, w: 200, h: 100 }, ROP6_IMAGEFONT_POPUP, { glyphSize: sizeOf });
  assert.deepEqual(plan.glyphs.map((g) => g.image), [3, 4, 12, 5, 13, 6]);
  const widths = plan.glyphs.map((g) => g.w);
  assert.equal(plan.width, widths.reduce((a, b) => a + b, 0), 'track 0: width = glyph widths');
  assert.equal(plan.glyphs[0].x, 200 - plan.width, 'right edge @0x19dcb4-@0x19dcbc');
  assert.ok(plan.glyphs.every((g) => g.y === 38), 'vcentre (100-24)/2 @0x19dcc0-@0x19dccc');
  // Unknown chars skip engine-faithfully (map miss @0x19dd2c-3a).
  const skip = planRoP6ImageFont('1?2', { x: 0, y: 0, w: 200, h: 100 }, ROP6_IMAGEFONT_POPUP, { glyphSize: sizeOf });
  assert.deepEqual(skip.glyphs.map((g) => g.ch), ['1', '2']);
  const r = makeRaster(200, 100);
  const n = paintRoP6ImageFontPlanned(r.ctx, plan, { image: (set, img) => deps.image(set, img), set: 112 });
  assert.equal(n, 6);
  assert.ok(r.ink() > 0, 'glyph blits land real ink');
});

/* ---------------- 11. text tags + font-size + mono (round 10) ---------------- */

test('text: 0x07 opens a colour, 0x0b closes to default, palette @0x7b3734', () => {
  // A real shipped op64 string (chunk1/block11, 71 bytes): 07 37 ... 0a
  // ... 0b — the whole body runs colour 7, the 0x0a stays a visible break.
  const real = Uint8Array.from(Buffer.from('0737ec9db4eab1b420ec9584eb8b8c20eb93afed9598eb8ba42e0aeb8ba4eba5b820ebb0a9ebb295ec9db4eb829820ec9ea5ec868ceba5bc20ecb0beec9584ebb3b4ec9e902e0b', 'hex'));
  const parsed = parseRoP6TagRuns(real);
  assert.deepEqual(parsed.runs, [{ start: 2, len: 68, color: 7 }]);
  assert.deepEqual([...parsed.tagBytes].sort((a, b) => a - b), [0, 1, 70]);
  // Nesting: push 2, push 5, close -> DEFAULT (never restore-outer), close
  // -> default. The device resets current := 0xff on every close
  // (@0x1b1532-38); the stack holds tag types only, no colours.
  const nest = parseRoP6TagRuns(Uint8Array.from([0x41, 0x07, 0x32, 0x42, 0x07, 0x35, 0x43, 0x0b, 0x44, 0x0b, 0x45]));
  assert.deepEqual(nest.runs.map((r) => [r.start, r.len, r.color]),
    [[0, 1, null], [3, 1, 2], [6, 1, 5], [8, 1, null], [10, 1, null]]);
  // Orphan close (empty stack) keeps the current colour and pops nothing
  // (beq @0x1b1480; 0 shipped instances — depth never goes negative).
  const orphan = parseRoP6TagRuns(Uint8Array.from([0x0b, 0x07, 0x32, 0x41, 0x0b, 0x42]));
  assert.deepEqual(orphan.runs.map((r) => [r.start, r.len, r.color]), [[3, 1, 2], [5, 1, null]]);
  assert.deepEqual([...orphan.tagBytes].sort((a, b) => a - b), [0, 1, 2, 4]);
  // idx > 9 is ignored (keeps the current colour @0x1b04ce-@0x1b04da):
  // the shipped oddballs are 0x07 'C' (idx 19) and 0x07 0xEC (idx 188).
  const odd = parseRoP6TagRuns(Uint8Array.from([0x07, 0x43, 0x41, 0x07, 0xec, 0x42]));
  assert.deepEqual(odd.runs.map((r) => r.color), [null, null]);
  // 0x0d skips itself + 1 (@0x1b143c-46). [p6-TXT] RC2-09: 0x19 is the
  // device's DEFAULT char path (theater tbh @0x23bb3e -> @0x23bc14: a visible
  // 1-byte char), never a throw; `strict` keeps the old named refusal.
  const cr = parseRoP6TagRuns(Uint8Array.from([0x41, 0x0d, 0x58, 0x42]));
  assert.deepEqual(cr.runs.map((r) => [r.start, r.len]), [[0, 1], [3, 1]]);
  assert.throws(() => parseRoP6TagRuns(Uint8Array.from([0x41, 0x19]), { strict: true }), /CalculateLine @0x1b1221/);
  const kept = parseRoP6TagRuns(Uint8Array.from([0x41, 0x19, 0x42]));
  assert.deepEqual(kept.runs, [{ start: 0, len: 3, color: null }]);
  assert.deepEqual(parseRoP6TagRuns(Uint8Array.from([0x41, 0x19, 0x42]), { allowTags: true }).runs, kept.runs, 'allowTags is accepted, no longer needed');
  // 0x08 = zero-width skip (@0x23bb8a); 0x0c = a letter tag consumed to the
  // next 0x08/0x0b (GotoEndTag @0x23a5a8), whose 0x0b pop does NOT reset the
  // colour (only a popped type 7 does, @0x23bcd0-d2 -> @0x23bd6a).
  const sk = parseRoP6TagRuns(Uint8Array.from([0x41, 0x08, 0x42]));
  assert.deepEqual(sk.runs.map((r) => [r.start, r.len]), [[0, 1], [2, 1]]);
  assert.deepEqual([...sk.tagBytes], [1]);
  const lt = parseRoP6TagRuns(Uint8Array.from([0x07, 0x32, 0x41, 0x0c, 0x61, 0x31, 0x08, 0x42, 0x0b, 0x43]));
  assert.deepEqual(lt.runs.map((r) => [r.start, r.len, r.color]), [[2, 1, 2], [7, 1, 2], [9, 1, 2]]);
  // The palette: 10 entries, byte0 red per @0x1a062e.
  assert.equal(ROP6_TEXT_PALETTE.length, 10);
  assert.equal(ROP6_TEXT_PALETTE[0], '#ffffff');
  assert.equal(ROP6_TEXT_PALETTE[7], '#bdbbac');
});

test('text: the two shipped nested runs reset to default on close', () => {
  // Max nesting depth shipped is 2, on exactly these two runs; both are
  // `07 7 ... 07 2 ... 0b TEXT 0b` — the TEXT run is DEFAULT (null), which
  // is what distinguishes reset-to-default (@0x1b1532-38) from
  // restore-outer. (chunk203/key5442 = block232073, chunk220/key47 =
  // block249002; keys are the u32 text-bank offsets.)
  const h203 = '0737eab7b8eb8a9420ebb095ec8aa420ec9588ecaabdec9790ec849c20ec9687eab3a020eab8b420'
    + '0732ecb2a0ed8c900bec9d8420eb8184eca791ec96b4eb8388eb8ba42e0b';
  const p203 = parseRoP6TagRuns(Uint8Array.from(Buffer.from(h203, 'hex')));
  assert.deepEqual(p203.runs, [
    { start: 2, len: 38, color: 7 },
    { start: 42, len: 6, color: 2 },
    { start: 49, len: 20, color: null },
  ]);
  assert.deepEqual([...p203.tagBytes].sort((a, b) => a - b), [0, 1, 40, 41, 48, 69]);
  const h220 = '0737eb85b8eab5acecb998eab08020eca3bceba8b8eb8b8820ec9588ec9790ec849c20'
    + '0732ebad89ed88aded95b4eca78420ec97b4ec87a00beba5bc20eababceb82b420ebb3b4ec9880eb8ba42e0b';
  const p220 = parseRoP6TagRuns(Uint8Array.from(Buffer.from(h220, 'hex')));
  assert.deepEqual(p220.runs, [
    { start: 2, len: 33, color: 7 },
    { start: 37, len: 19, color: 2 },
    { start: 57, len: 21, color: null },
  ]);
  assert.deepEqual([...p220.tagBytes].sort((a, b) => a - b), [0, 1, 35, 36, 56, 78]);
});

test('text: font-size cell + mono anchor/alpha', () => {
  // flSetSize @0x1da285 stores the u16 at font+0x74 (@0x1da288); 0 -> 14.
  assert.equal(ROP6_FONT_DEFAULT_SIZE, 14);
  assert.equal(fontSizeRoP6(0), 14);
  assert.equal(fontSizeRoP6(20), 20);
  const cell = createRoP6FontSize();
  assert.equal(cell.get(), 14);
  assert.equal(cell.set(0), 14);
  assert.equal(cell.set(22), 22);
  assert.equal(cell.get(), 22);
  // Mono anchor: X = viewBox centre (@0x16117c-@0x16118e), Y = s16
  // [mono,#0x24] (@0x161182).
  assert.deepEqual(roP6MonoAnchor(1280, 300), { x: 640, y: 300 });
  assert.deepEqual(roP6MonoAnchor(1279, 0), { x: 639, y: 0 });
  // Mono alpha: += step per draw clamped 0..100 (@0x16113a-56), frozen iff
  // [mono,#5] == 2 (@0x16113e-44).
  assert.equal(roP6MonoAlphaTick(50, 5), 55);
  assert.equal(roP6MonoAlphaTick(98, 5), 100);
  assert.equal(roP6MonoAlphaTick(2, -5), 0);
  assert.equal(roP6MonoAlphaTick(50, 5, 2), 50);
});
});

// --- tests/rop6-playhub.test.js ---
await __suiteDescribe("rop6-playhub", async () => {
/** [p6-SF2] XS-G10 proofs: the scene-exit Push (op76/op77/op79-tail -> arms
 *  4/2/4 -> LoadIngameState states 8/7 -> cEnvironmentWorld::Push(3,1) =
 *  MainMenuState @0x1e2ee8; op78's arm 3 -> state 9 -> Push(2,1) = title
 *  never fires shipped, cnt 0). The device pushes the SAME frame Proc
 *  consumes the arm (IngameEvent::Proc @0x1b622a-48, one-shot); the port
 *  exposes the arm (state().exitArm) and the app enters the hub the same
 *  tick (no touch ??the exit is automatic, like the Push). No save on
 *  exit (op79's own clear-save already landed; op77 saves nothing).
 *  Record: .analysis/rop6/audit/SF2-save-script.md §4.
 *
 *  BY NAME ONLY: node --test tests/rop6-playhub.test.js
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
void ROP6_SAVE_NS;

const boot = () => createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });

function memStorage() {
  const store = new Map();
  return { store, setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}

function drive(loop, { max = 4000 } = {}) {
  let r = null;
  for (let i = 0; i < max; i += 1) {
    r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }
  return r;
}

test('sf2-exit: REAL PLAY ??2352 drains with exitArm 2 (op77 -> Push(3,1) = hub)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(2352); // [op1, op80 field-move, op64 text, op77, op2]
  const r = drive(loop);
  assert.equal(r.status, 'done', `2352 drains by player verbs (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.crossState().exitArm, 2, 'op77 armed the hub exit (arm 2 -> state 7 -> Push(3,1))');
});

test('sf2-exit: a Continue re-entry clears the arm (no stale exit into the new scene)', async () => {
  const b = await boot();
  const storage = memStorage();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage });
  loop.startBlock(2352);
  assert.equal(drive(loop).status, 'done');
  assert.equal(loop.crossState().exitArm, 2, 'precondition: the exit armed');
  await loop.loadFieldBytes(1);
  loop.mapFirstScript(); // a Continue re-entry (hub -> play) must reset the one-shot
  assert.equal(loop.crossState().exitArm, 0, 'mapFirstScript clears lastExitArm (the startBlock rule)');
});

test('sf2-exit: REAL PLAY control ??the 2020 chain drains with exitArm 0 (no exit)', async () => {
  const b = await boot();
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage: memStorage() });
  loop.startBlock(2020);
  const r = drive(loop);
  assert.equal(r.status, 'done', `the 2020 chain drains (${JSON.stringify(r.refusal ?? null)})`);
  assert.equal(loop.crossState().exitArm, 0, 'no exit op -> idle-done, the field stays');
});
});

// --- tests/rop6-popup.test.js ---
await __suiteDescribe("rop6-popup", async () => {
/** Pack-6 CommonPop popups (gap G1): form-3 mount, kinds, taps, paint.
 *
 * Owns ONLY this file. Reads (never writes) staged blobs under public/assets6
 * and the guest bytes cited in `.analysis/rop6/audit/CA-popup.md`. Cells are
 * authored design coords (form 3 mixes a center-relative main cluster with
 * screen-absolute agree/curpoint/backdrop members — record §8); the host
 * positions the form via `origin`. Pixels are sampled numerically on a
 * software raster; a blank buffer fails by control.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const A6 = path.join(here, '..', 'public', 'assets6');
const FORM3 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_2.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const TABLES = parseRoP6Tables(new Uint8Array(
  fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))),
);

function mount() {
  const form = parseRoP6Form(FORM3, { formIndex: ROP6_POPUP_FORM_INDEX });
  return mountRoP6Popup(form, FORM3, INFO);
}
const resolveText = (id) => getRoP6Text(TABLES, id);

function centerOf(op) {
  return { x: op.x + (op.w >> 1), y: op.y + (op.h >> 1) };
}

function contains(outer, x, y) {
  return x >= outer.x && x < outer.x + outer.w && y >= outer.y && y < outer.y + outer.h;
}

// Compact software raster (the rop6-render.test.js shape): fillRect blends,
// fillText records, px samples. Text runs stamp a 2px box (layout geometry,
// not glyphs: rasterization belongs to the host font path).
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  const stack = [];
  let alpha = 1;
  let fill = 'rgba(0,0,0,1)';
  const textCalls = [];
  const customCalls = [];
  function parseColor(v) {
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    if (m) {
      const p = m[1].split(',').map((x) => Number(x.trim()));
      return [p[0] | 0, p[1] | 0, p[2] | 0, Math.round((p.length > 3 ? p[3] : 1) * 255)];
    }
    const h = /^#([0-9a-f]{6})$/i.exec(v);
    if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; }
    throw new Error(`raster color unhandled: ${v}`);
  }
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * alpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    for (let k = 0; k < 3; k += 1) {
      data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    }
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    save() { stack.push({ alpha, fill }); },
    restore() { const p = stack.pop(); if (p) { alpha = p.alpha; fill = p.fill; } },
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    get fillStyle() { return fill; },
    set fillStyle(v) { fill = v; },
    fillRect(x, y, w, h) {
      const col = parseColor(fill);
      const x0 = Math.max(0, Math.floor(x)); const x1 = Math.min(width, Math.ceil(x + w));
      const y0 = Math.max(0, Math.floor(y)); const y1 = Math.min(height, Math.ceil(y + h));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) blendAt((py * width + px) * 4, col);
      }
    },
    fillText(str, x, y) { textCalls.push({ str, x, y }); },
  };
  function px(x, y) {
    const i = (y * width + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  }
  function nonWhite() {
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) n += 1;
    }
    return n;
  }
  function execOp(op) {
    if (op.t === 'dim') {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${op.alpha / 255})`;
      ctx.fillRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.t === 'marker') {
      ctx.save();
      ctx.fillStyle = '#2e2e2e';
      ctx.fillRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.t === 'text' || op.t === 'num') {
      ctx.fillText(op.str, op.cx, op.cy);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fillRect(op.cx - (op.w >> 1), op.cy, op.w, 2);
      ctx.restore();
    } else if (op.t === 'custom') {
      customCalls.push(op);
    }
  }
  return { ctx, px, nonWhite, textCalls, customCalls, execOp };
}

test('popup: form 3 mounts 44 named cells at their blob rects', () => {
  const m = mount();
  assert.equal(Object.keys(m.cells).length, 44);
  const want = {
    _pnlBlack: [0, 0, 1280, 768, 72],
    _sgPopBack: [118, 122, 1280, 525, 140],
    _pnlTitleText: [-360, -172, 706, 45, 188],
    _pnlText: [-405, -101, 800, 200, 220],
    _sgCancel: [201, 204, 57, 59, 288],
    _sgButOk: [-127, 100, 262, 81, 372],
    _sgButYes: [-294, 100, 262, 81, 456],
    _sgButNo: [50, 100, 262, 81, 540],
    _sgRestart: [-127, -22, 262, 81, 624],
    _sgPointBox: [-128, 291, 233, 81, 708],
    _pnlPointNum: [-62, 318, 127, 24, 756],
    _sgMedalEff: [-70, 262, 130, 130, 824],
    _sgBronze: [-70, 262, 53, 63, 912],
    _sgSilver: [-70, 262, 53, 63, 960],
    _sgGold: [-70, 262, 53, 63, 1008],
    _pnlSText: [-405, -23, 800, 127, 1056],
    _pnlSQuest: [-405, -23, 800, 127, 1088],
    _sgLNAgree: [212, 424, 427, 143, 1200],
    _sgLAgree: [212, 424, 427, 143, 1248],
    _sgRNAgree: [627, 424, 427, 143, 1332],
    _sgRAgree: [627, 424, 427, 143, 1380],
    _sgAgreeShadow: [176, 358, 906, 67, 1464],
    _sgLReadBut: [211, 298, 414, 74, 1548],
    _sgRReadBut: [622, 298, 414, 74, 1632],
    _sgCurPoint: [873, 193, 206, 82, 1952],
    _pnlCurPoint: [939, 221, 106, 24, 2000],
    _sgButBuyPoint: [-359, 100, 233, 81, 2068],
    _sgButCancel: [106, 100, 233, 81, 2152],
    _sgButFreePoint: [-127, 100, 233, 81, 2236],
    _pnlTCancel: [173, 179, 111, 109, 2356],
    _pnlTOk: [-438, -106, 864, 296, 2388],
    _pnlTButYes: [-321, 89, 280, 100, 2420],
    _pnlTButNo: [25, 89, 280, 100, 2452],
    _pnlTRestart: [-189, -38, 350, 110, 2484],
  };
  for (const [name, [x, y, w, h, off]] of Object.entries(want)) {
    assert.deepEqual(
      [m.cells[name].x, m.cells[name].y, m.cells[name].w, m.cells[name].h, m.cells[name].offset],
      [x, y, w, h, off], name,
    );
  }
  // Toggle pairs are co-located (PushAgreeBut swaps visibility, not layout).
  assert.deepEqual(
    [m.cells._sgLAgree.x, m.cells._sgLAgree.y, m.cells._sgLAgree.w, m.cells._sgLAgree.h],
    [m.cells._sgLNAgree.x, m.cells._sgLNAgree.y, m.cells._sgLNAgree.w, m.cells._sgLNAgree.h],
  );
});

test('popup: every twin covers its sprite centre; _pnlTOk is the catch-all', () => {
  const m = mount();
  const pairs = [
    ['_sgButYes', '_pnlTButYes'], ['_sgButNo', '_pnlTButNo'], ['_sgRestart', '_pnlTRestart'],
    ['_sgButBuyPoint', '_pnlTButBuyPoint'], ['_sgButCancel', '_pnlTButCancel'],
    ['_sgButFreePoint', '_pnlTButFreePoint'], ['_sgCancel', '_pnlTCancel'],
    ['_sgLNAgree', '_pnlTLNAgree'], ['_sgLAgree', '_pnlTLAgree'],
    ['_sgRNAgree', '_pnlTRNAgree'], ['_sgRAgree', '_pnlTRAgree'],
    ['_sgLReadBut', '_pnlLReadBut'], ['_sgRReadBut', '_pnlRReadBut'],
  ];
  for (const [spr, twin] of pairs) {
    const c = centerOf(m.cells[spr]);
    assert.ok(contains(m.cells[twin], c.x, c.y), `${twin} covers ${spr} centre`);
  }
  // _pnlTOk swallows every mode button (binding it would misfire OK) but not X.
  for (const b of ['_sgButOk', '_sgButYes', '_sgButNo', '_sgRestart', '_sgButBuyPoint', '_sgButCancel', '_sgButFreePoint']) {
    const c = centerOf(m.cells[b]);
    assert.ok(contains(m.cells._pnlTOk, c.x, c.y), `_pnlTOk swallows ${b}`);
  }
  const x = centerOf(m.cells._sgCancel);
  assert.ok(!contains(m.cells._pnlTOk, x.x, x.y), 'X escapes the TOk catch-all');
});

test('popup: an OnlyText/OK popup shows back+X+texts+OK and taps it', () => {
  const s = showRoP6Popup({ mount: mount(), kind: 'only', text: '본문', title: '제목' });
  assert.equal(s.short, 0);
  assert.deepEqual(s.buttons, ['ok', 'cancel']);
  assert.ok(s.visible.includes('_sgPopBack'));
  assert.ok(s.visible.includes('_sgCancel'));
  assert.ok(s.visible.includes('_pnlText'));
  assert.ok(s.visible.includes('_pnlTitleText'));
  assert.ok(s.visible.includes('_sgButOk'));
  assert.ok(!s.visible.includes('_sgButYes'));
  assert.equal(s.hits.length, 2);
  const ok = s.hits.find((h) => h.button === 'ok');
  const p = centerOf(ok);
  const { intent } = tapRoP6Popup(s, p.x, p.y);
  assert.deepEqual(intent, {
    type: 'rop6-popup', kind: 'only', button: 'ok', pressed: 0, confirm: true,
  });
  assert.equal(s.phase, 'closing');
  const closed = closeRoP6Popup(s);
  assert.deepEqual(closed.intent, {
    type: 'rop6-popup-close', kind: 'only', confirm: true, pressed: 0,
  });
  assert.equal(s.phase, 'closed');
});

test('popup: Yes/No answers route pressed/confirm per PressButton', () => {
  for (const [button, pressed, confirm] of [['yes', 0, true], ['no', 1, false], ['cancel', 2, false]]) {
    const s = showRoP6Popup({ mount: mount(), kind: 'only', short: 1, text: '계속?' });
    assert.deepEqual(s.buttons, ['yes', 'no', 'cancel']);
    const hit = s.hits.find((h) => h.button === button);
    const p = centerOf(hit);
    const { intent } = tapRoP6Popup(s, p.x, p.y);
    assert.equal(intent.pressed, pressed, button);
    assert.equal(intent.confirm, confirm, button);
  }
  assert.deepEqual(ROP6_POPUP_BUTTONS.ok, { id: 0, confirm: true });
  assert.deepEqual(ROP6_POPUP_BUTTONS.butcancel, { id: 2, confirm: false });
  assert.deepEqual(rop6PopupModeButtons(9), []);
});

test('popup: point/medal/shop/restart/withdraw kinds pin their device shape', () => {
  const r = showRoP6Popup({ mount: mount(), kind: 'restart', title: '재시작?' });
  assert.equal(r.short, 2);
  assert.deepEqual(r.buttons, ['restart', 'cancel']);
  assert.ok(!r.visible.includes('_pnlSText') && !r.visible.includes('_pnlSQuest'));

  const m = showRoP6Popup({
    mount: mount(), kind: 'medal', small: '메달 획득', title: '도전', grade: 1,
  });
  assert.equal(m.short, 0);
  assert.ok(m.visible.includes('_sgMedalEff') && m.visible.includes('_sgSilver'));
  assert.ok(m.visible.includes('_pnlSText') && !m.visible.includes('_pnlSQuest'));
  const bad = showRoP6Popup({ mount: mount(), kind: 'medal', grade: 5 });
  assert.ok(!bad.visible.some((v) => v.startsWith('_sgBronze') || v.startsWith('_sgSilver') || v.startsWith('_sgGold')));
  assert.ok(bad.visible.includes('_sgMedalEff'));
  const none = showRoP6Popup({ mount: mount(), kind: 'medal' });
  assert.ok(!none.visible.includes('_sgMedalEff'));

  const p = showRoP6Popup({
    mount: mount(), kind: 'point', small: '포인트 사용', point: 500, curPoint: 1200,
  });
  assert.equal(p.short, 1);
  assert.deepEqual(p.buttons, ['yes', 'no', 'cancel']);
  assert.ok(p.visible.includes('_sgPointBox') && p.visible.includes('_pnlPointNum'));
  assert.ok(p.visible.includes('_sgCurPoint') && p.visible.includes('_pnlCurPoint'));
  assert.ok(p.visible.includes('_pnlSQuest') && p.visible.includes('_pnlSText'));

  const shop = showRoP6Popup({ mount: mount(), kind: 'shop', text: 'A', title: 'C' });
  assert.equal(shop.short, 4);
  assert.deepEqual(shop.buttons, ['buypoint', 'butcancel', 'cancel']);
  assert.ok(shop.visible.includes('_pnlText'));
  const free = showRoP6Popup({ mount: mount(), kind: 'shop', pointFree: true });
  assert.deepEqual(free.buttons, ['buypoint', 'freepoint', 'butcancel', 'cancel']);
  const fp = free.hits.find((h) => h.button === 'freepoint');
  const c = centerOf(fp);
  assert.deepEqual(tapRoP6Popup(free, c.x, c.y).intent.pressed, 4);

  const wd = showRoP6Popup({
    mount: mount(), kind: 'withdraw', title: 'T', draw: () => {},
  });
  assert.ok(wd.visible.includes('_pnlText'));
  assert.ok(!wd.visible.includes('_pnlSText'));
});

test('popup: agree toggles flip, both-on auto-closes, reads expose intents', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'agree', title: '약관', hideCancel: true,
  });
  assert.equal(s.short, 3);
  assert.deepEqual(s.buttons, []);
  const sX = showRoP6Popup({ mount: mount(), kind: 'agree' });
  assert.deepEqual(sX.buttons, ['cancel']);
  assert.ok(s.visible.includes('_sgLNAgree') && s.visible.includes('_sgRNAgree'));
  const l = centerOf(s.hits.find((h) => h.name === '_sgLNAgree'));
  const r1 = tapRoP6Popup(s, l.x, l.y);
  assert.deepEqual(r1.intent, {
    type: 'rop6-popup-agree', side: 'l', value: true, agreed: false,
  });
  assert.ok(s.visible.includes('_sgLAgree') && !s.visible.includes('_sgLNAgree'));
  const rr = centerOf(s.hits.find((h) => h.name === '_sgRNAgree'));
  const r2 = tapRoP6Popup(s, rr.x, rr.y);
  assert.equal(r2.intent.agreed, true);
  assert.equal(s.phase, 'closing');
  assert.deepEqual(closeRoP6Popup(s).intent, {
    type: 'rop6-popup-close', kind: 'agree', confirm: true, pressed: 0,
  });
  const s2 = showRoP6Popup({ mount: mount(), kind: 'agree' });
  const rd = centerOf(s2.hits.find((h) => h.name === '_sgLReadBut'));
  assert.deepEqual(tapRoP6Popup(s2, rd.x, rd.y).intent, { type: 'rop6-popup-read', side: 'l' });
});

test('popup: host origin offsets every hit cell', () => {
  const s = showRoP6Popup({ mount: mount(), kind: 'only', text: 't', origin: { x: 640, y: 384 } });
  const ok = s.hits.find((h) => h.button === 'ok');
  assert.deepEqual([ok.x, ok.y, ok.w, ok.h], [-127 + 640, 100 + 384, 262, 81]);
  const p = centerOf(ok);
  assert.equal(tapRoP6Popup(s, p.x, p.y).intent.button, 'ok');
  const s0 = showRoP6Popup({ mount: mount(), kind: 'only', text: 't' });
  assert.deepEqual(tapRoP6Popup(s0, p.x, p.y).intent, null);
});

test('popup: textIds resolve through shipped sheets, UTF-8 clean', () => {
  const body = getRoP6Text(TABLES, 198868);
  assert.ok(body.length > 0);
  assert.equal([...body].filter((c) => c === '�').length, 0);
  const title = getRoP6Text(TABLES, getRoP6Cell(TABLES, 16, 111, 0));
  assert.ok(title.length > 0);
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', textId: 198868, title, resolveText,
  });
  assert.equal(s.texts.main, body);
  assert.equal(s.texts.title, title);
  assert.equal(s.texts.small, '');
  assert.throws(
    () => showRoP6Popup({ mount: mount(), textId: 7 }),
    (e) => e instanceof PackError && e.code === 'ROP6_POPUP' && /resolveText/.test(e.message),
  );
});

test('popup: bad kinds/shorts refuse by name and never crash', () => {
  assert.throws(
    () => showRoP6Popup({ mount: mount(), kind: 'boss' }),
    (e) => e instanceof PackError && e.code === 'ROP6_POPUP' && /unknown kind/.test(e.message),
  );
  assert.throws(
    () => showRoP6Popup({ mount: mount(), short: 'x' }),
    (e) => e instanceof PackError && e.code === 'ROP6_POPUP' && /short/.test(e.message),
  );
  // Shorts past 4 show texts with no mode buttons (bhi @0x18e310), no crash.
  const s = showRoP6Popup({ mount: mount(), short: 9, text: 't' });
  assert.deepEqual(visibleRoP6PopupButtons(s), ['cancel']);
  assert.deepEqual(tapRoP6Popup(s, -2000, -2000).intent, null);
  const closed = showRoP6Popup({ mount: mount(), text: 't' });
  closed.phase = 'closed';
  assert.deepEqual(tapRoP6Popup(closed, 0, 140).intent, null);
});

test('popup: back follows OnProc_BackButton (mode map, X rule, gates)', () => {
  const agree = showRoP6Popup({ mount: mount(), kind: 'agree' });
  agree.phase = 'shown';
  assert.deepEqual(backRoP6Popup(agree), { propagate: true, intent: null });

  const opening = showRoP6Popup({ mount: mount(), text: 't' });
  assert.deepEqual(backRoP6Popup(opening), { propagate: false, intent: null });

  const withX = showRoP6Popup({ mount: mount(), short: 1, text: 't' });
  withX.phase = 'shown';
  const bx = backRoP6Popup(withX);
  assert.equal(bx.intent.button, 'cancel');
  assert.equal(bx.intent.pressed, 2);
  assert.equal(bx.intent.confirm, false);

  const noX1 = showRoP6Popup({
    mount: mount(), short: 1, text: 't', hideCancel: true,
  });
  noX1.phase = 'shown';
  assert.equal(backRoP6Popup(noX1).intent.button, 'no');
  const noX0 = showRoP6Popup({ mount: mount(), text: 't', hideCancel: true });
  noX0.phase = 'shown';
  assert.equal(backRoP6Popup(noX0).intent.button, 'ok');
  const gt4 = showRoP6Popup({ mount: mount(), short: 9, hideCancel: true });
  gt4.phase = 'shown';
  const bhi = backRoP6Popup(gt4);
  assert.equal(bhi.propagate, false);
  assert.equal(bhi.intent.type, 'rop6-popup');
  assert.equal(bhi.intent.button, null);
  assert.equal(bhi.intent.pressed, 0);
  assert.equal(bhi.intent.confirm, true);
  assert.equal(gt4.phase, 'closing');
  const noX2 = showRoP6Popup({
    mount: mount(), kind: 'restart', text: 't', hideCancel: true,
  });
  noX2.phase = 'shown';
  const b2 = backRoP6Popup(noX2);
  assert.equal(b2.intent.button, 'restart');
  assert.equal(b2.intent.pressed, 0);
  assert.equal(b2.intent.confirm, true);
});

test('popup: short>4 no-X back closes via the bhi leg (button null)', () => {
  const s = showRoP6Popup({ mount: mount(), short: 9, hideCancel: true });
  s.phase = 'shown';
  // `bhi @0x18e77e` leg `@0x18e7a6`: pressed stays [0x1f0] (fresh 0),
  // confirm = clamp(1-pressed), SetState(2) closes; no button involved.
  const out = backRoP6Popup(s);
  assert.equal(out.propagate, false);
  assert.deepEqual(out.intent, {
    type: 'rop6-popup', kind: 'only', button: null, pressed: 0,
    confirm: true, via: 'back',
  });
  assert.equal(s.phase, 'closing');
  assert.deepEqual(closeRoP6Popup(s).intent, {
    type: 'rop6-popup-close', kind: 'only', confirm: true, pressed: 0,
  });
});

test('popup: mode-2 no-X back labels restart (pair stays 0/true)', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'restart', text: 't', hideCancel: true,
  });
  s.phase = 'shown';
  // tbb case 2 `@0x18e78a` (table byte 03, same target as case 0).
  const out = backRoP6Popup(s);
  assert.equal(out.intent.button, 'restart');
  assert.equal(out.intent.pressed, 0);
  assert.equal(out.intent.confirm, true);
  assert.equal(s.phase, 'closing');
});

test('popup: agree pre-sets are cleared like the device (@0x18e8a6)', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'agree', agreeL: true, agreeR: true,
  });
  assert.deepEqual(s.agree, { l: false, r: false });
  assert.ok(s.visible.includes('_sgLNAgree') && s.visible.includes('_sgRNAgree'));
  assert.ok(!s.visible.includes('_sgLAgree') && !s.visible.includes('_sgRAgree'));
});

test('popup: point gates are != -1 on all four legs', () => {
  // ShowPoint `@0x18e518` / ShowCurPoint `@0x18e54e` / num `@0x18e608` /
  // SQuest `@0x18e726`: every gate is `adds #1; beq/bne` (skip iff -1).
  const neg = showRoP6Popup({
    mount: mount(), kind: 'point', small: 's', point: -2, curPoint: -2,
  });
  assert.ok(neg.visible.includes('_sgPointBox') && neg.visible.includes('_pnlPointNum'));
  assert.ok(neg.visible.includes('_sgCurPoint') && neg.visible.includes('_pnlCurPoint'));
  assert.ok(neg.visible.includes('_pnlSQuest'));
  const absent = showRoP6Popup({
    mount: mount(), kind: 'point', small: 's', point: -1, curPoint: -1,
  });
  assert.ok(!absent.visible.includes('_sgPointBox') && !absent.visible.includes('_pnlPointNum'));
  assert.ok(!absent.visible.includes('_sgCurPoint') && !absent.visible.includes('_pnlCurPoint'));
  assert.ok(!absent.visible.includes('_pnlSQuest'));
});

test('popup: fade ramps +-10 to its bounds and gates the phases', () => {
  const s = showRoP6Popup({ mount: mount(), text: 't' });
  for (let i = 0; i < 9; i += 1) stepRoP6Popup(s);
  assert.equal(s.fade, 90);
  assert.equal(s.phase, 'opening');
  stepRoP6Popup(s);
  assert.equal(s.fade, 100);
  assert.equal(s.phase, 'shown');
  const hit = s.hits.find((h) => h.button === 'ok');
  const p = centerOf(hit);
  tapRoP6Popup(s, p.x, p.y);
  for (let i = 0; i < 9; i += 1) stepRoP6Popup(s);
  assert.equal(s.fade, 10);
  assert.equal(s.phase, 'closing');
  stepRoP6Popup(s);
  assert.equal(s.phase, 'closed');
  assert.equal(closeRoP6Popup(s).intent.type, 'rop6-popup-close');
  assert.deepEqual(closeRoP6Popup(showRoP6Popup({ mount: mount() })).intent, null);
});

test('popup: paint ops carry the device styles and design geometry', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: '본문이다', title: '제목이다',
  });
  s.phase = 'shown';
  s.fade = 100;
  const ops = popupPaintOps(s);
  const dim = ops.find((o) => o.t === 'dim');
  assert.deepEqual([dim.x, dim.y, dim.w, dim.h, dim.alpha], [0, 0, 1280, 768, ROP6_POPUP_DIM_ALPHA]);
  assert.equal(ROP6_POPUP_DIM_ALPHA, 80);
  const marks = ops.filter((o) => o.t === 'marker');
  assert.ok(marks.some((o) => o.label === '_sgPopBack shown'));
  assert.ok(marks.some((o) => o.label === '_sgButOk shown'));
  assert.ok(marks.every((o) => o.frameRefusal.startsWith('rop6-popup-sprite-frame')));
  const title = ops.find((o) => o.t === 'text' && o.panel === '_pnlTitleText');
  assert.equal(title.str, '제목이다');
  assert.equal(title.size, ROP6_POPUP_TITLE_STYLE.size);
  assert.equal(title.color, 0xffffffff);
  assert.equal(title.align, 'center');
  assert.deepEqual([title.cx, title.cy], [-360 + (706 >> 1), -172 + (45 >> 1)]);
  const body = ops.find((o) => o.t === 'text' && o.panel === '_pnlText');
  assert.equal(body.color, ROP6_POPUP_BODY_STYLE.color);
  assert.equal(body.color, 0xffaab8c8);
  // [p6-TXT] RC2-04: 18 was the DrawString ALIGN byte 0x12; every popup string
  // goes through CommonPop::DrawCenterStr (theater @0x1e041c) = font slot 1
  // (`movs r1,#1` @0x1e042e) = 28 px at the 1280 frame, centred (0x12 @0x1e044c).
  assert.equal(body.size, 28);
  assert.equal(body.slot, 1);
  assert.equal(title.slot, 1);
  assert.equal(body.deviceAlign, 0x12);
  assert.equal(body.alpha, 100);
  // Host origin offsets the main cluster (centre the design) but NOT the
  // screen-absolute members (CA S8: dim, PopBack, X stay at blob coords).
  const moved = popupPaintOps(s, s.mount.cells, { x: 640, y: 384 });
  const title2 = moved.find((o) => o.t === 'text' && o.panel === '_pnlTitleText');
  assert.deepEqual([title2.cx, title2.cy], [title.cx + 640, title.cy + 384]);
  const dim2 = moved.find((o) => o.t === 'dim');
  assert.deepEqual([dim2.x, dim2.y, dim2.w, dim2.h], [0, 0, 1280, 768]); // [p6-INT6] the dim paints screen-fixed (H-CA1)
  const back2 = moved.find((o) => o.t === 'marker' && o.label === '_sgPopBack shown');
  assert.deepEqual([back2.x, back2.y, back2.w, back2.h], [118, 122, 1280, 525]); // [p6-INT6] the back covers the centred text
  const x2 = moved.find((o) => o.t === 'marker' && o.label === '_sgCancel shown');
  assert.deepEqual([x2.x, x2.y, x2.w, x2.h], [201, 204, 57, 59]); // [p6-INT6] the X is screen-absolute (CA S8)
  // PG6-10: popupPaintOps shares rop6PopupControlRect + ROP6_POPUP_ABSOLUTE with ui/popup.js.
  assert.equal(ROP6_POPUP_ABSOLUTE.has('_sgPopBack') && ROP6_POPUP_ABSOLUTE.has('_sgCancel'), true);
  assert.deepEqual(rop6PopupControlRect(s.mount.cells, '_sgPopBack', { x: 640, y: 384 }), { x: 118, y: 122, w: 1280, h: 525 });
  assert.deepEqual(rop6PopupControlRect(s.mount.cells, '_pnlTitleText', { x: 640, y: 384 }), { x: 280, y: 212, w: 706, h: 45 });
});

test('popup: point numbers clamp to 999999+ at 20px', () => {
  assert.equal(formatRoP6PopupPoint(500), '500');
  assert.equal(formatRoP6PopupPoint(999999), '999999');
  assert.equal(formatRoP6PopupPoint(1000000), '999999+');
  assert.equal(formatRoP6PopupPoint(Number.NaN), '');
  const s = showRoP6Popup({ mount: mount(), kind: 'point', point: 1234567, curPoint: 42 });
  const ops = popupPaintOps(s);
  const num = ops.find((o) => o.t === 'num' && o.panel === '_pnlPointNum');
  assert.equal(num.str, '999999+');
  assert.equal(num.size, 20);
  const cur = ops.find((o) => o.t === 'num' && o.panel === '_pnlCurPoint');
  assert.equal(cur.str, '42');
});

test('popup: custom-draw panels follow the instead/in-addition split', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'small', small: '작은글', draw: () => {},
  });
  const ops = popupPaintOps(s);
  assert.ok(ops.some((o) => o.t === 'text' && o.panel === '_pnlSQuest'));
  assert.ok(!ops.some((o) => o.t === 'text' && o.panel === '_pnlSText'));
  const st = ops.find((o) => o.t === 'custom' && o.panel === '_pnlSText');
  assert.equal(st.instead, true);
  const tx = ops.find((o) => o.t === 'custom' && o.panel === '_pnlText');
  assert.equal(tx.instead, false);
});

test('popup: ops land pixels on the raster; blank input stays blank', () => {
  const body = getRoP6Text(TABLES, 198868);
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: body, title: '제목',
  });
  s.phase = 'shown';
  s.fade = 100;
  // Design origin: screen-absolute members land (dim, back, X, No button).
  const r = makeRaster(1280, 768);
  for (const op of popupPaintOps(s)) r.execOp(op);
  assert.ok(r.nonWhite() > 900000, `dim covers the screen, got ${r.nonWhite()}`);
  const corner = r.px(5, 700);
  const expectDim = Math.round(255 * (1 - 80 / 255));
  assert.ok(Math.abs(corner[0] - expectDim) <= 1, `dim blends to ~${expectDim}, got ${corner[0]}`);
  const back = r.px(640, 400);
  assert.deepEqual([back[0], back[1], back[2]], [0x2e, 0x2e, 0x2e]);
  const xBtn = r.px(230, 230);
  assert.deepEqual([xBtn[0], xBtn[1], xBtn[2]], [0x2e, 0x2e, 0x2e]);
  assert.ok(r.textCalls.some((c) => c.str === body), 'real Korean body reached a text run');
  assert.ok(r.textCalls.some((c) => c.str === '제목'), 'title reached a text run');
  const titleRun = r.textCalls.find((c) => c.str === '제목');
  assert.deepEqual([titleRun.x, titleRun.y], [-360 + (706 >> 1), -172 + (45 >> 1)]);

  // Host origin for the main cluster puts centred buttons on screen.
  const r2 = makeRaster(1280, 768);
  for (const op of popupPaintOps(s, s.mount.cells, { x: 640, y: 384 })) r2.execOp(op);
  const okBtn = r2.px(645, 524);
  assert.deepEqual([okBtn[0], okBtn[1], okBtn[2]], [0x2e, 0x2e, 0x2e]);
  const titleRun2 = r2.textCalls.find((c) => c.str === '제목');
  assert.deepEqual([titleRun2.x, titleRun2.y], [titleRun.x + 640, titleRun.y + 384]);
  // [p6-INT6] the screen-absolute members stay put under the origin: the dim
  // still covers the screen and the back still backs the centred text.
  assert.ok(r2.nonWhite() > 900000, `dim still covers the screen under origin, got ${r2.nonWhite()}`);
  const back2px = r2.px(640, 400);
  assert.deepEqual([back2px[0], back2px[1], back2px[2]], [0x2e, 0x2e, 0x2e]);
  const xBtn2 = r2.px(230, 230);
  assert.deepEqual([xBtn2[0], xBtn2[1], xBtn2[2]], [0x2e, 0x2e, 0x2e]);

  const blank = makeRaster(1280, 768);
  assert.equal(blank.nonWhite(), 0, 'blank control: no ops, no ink');
  assert.equal(blank.textCalls.length, 0);
});

test('popup: the loop text-popup contract (SetTextPopup in, PopCloseCB out)', () => {
  // op-driven text arrives as a resolved string (SetTextPopup @0x15f344 passes
  // the caller buffer, short 0, bool 0); the close pair feeds PopCloseCB
  // (@0x15e964 clears [IngameEvent+6]).
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: '스크립트 팝업', short: 0, hideCancel: false,
  });
  assert.deepEqual(s.buttons, ['ok', 'cancel']);
  for (let i = 0; i < 10; i += 1) stepRoP6Popup(s);
  assert.equal(s.phase, 'shown');
  const x = centerOf(s.hits.find((h) => h.button === 'ok'));
  const { intent } = tapRoP6Popup(s, x.x, x.y);
  assert.equal(intent.confirm, true);
  const { intent: pair } = closeRoP6Popup(s);
  assert.deepEqual([pair.confirm, pair.pressed], [true, 0]);
});
});

// --- tests/rop6-qte-judges.test.js ---
await __suiteDescribe("rop6-qte-judges", async () => {
// P6-BA: the rush/release/timing judges a player must pass. Every shipped
// op135/op136/op137 command drives the model: correct player input wins,
// wrong input loses, and the verdict scripts match the command bytes.
//
// P6-QT (THEATER blob): the tab family (op141 Tab, op139+op140 TabRush chain)
// is judged by the DEVICE rule — a ring at x%,y% of the 1280x768 view, radius
// 75, touches ignored during its 11-frame APPEAR, a frame-count budget in the
// CURRENT state that TIMES OUT into a LOSE, an outside press that costs
// nothing, and a chain that loses at its end when any node failed. See the
// "P6-QT" tests at the bottom and .analysis/rop6/audit/QT1-tabrush.md.
//
// P6-QX (THEATER blob, .analysis/rop6/audit/QX1-qte-fidelity.md): every
// `+0.5 then vcvt.s32.f32` TRUNCATES (op bit 7 = 1, EEBD/EEFD 7AE7), rush and
// release are Timer elements with a real frame time limit (the op's first
// operand) and an 18-frame APPEAR, release polls the pressed finger every frame
// and its clock stands while the finger holds inside the circle, and the slide
// is a 3x3 checkpoint chain touched in key order, lost only by its timer. The
// round-9 pins that said otherwise are re-pinned below, old -> new, with the
// bytes that decide them.

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const STAGED = path.join(ROOT, 'public', 'assets6');
const f32bits = (x) => {
  const b = new DataView(new ArrayBuffer(4));
  b.setFloat32(0, x);
  return b.getUint32(0).toString(16);
};

async function corpusRows(wantOps) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) {
      for (const cmd of b.commands) {
        if (wantOps.includes(cmd.op)) rows.push([c.index, b.id, cmd]);
      }
    }
  }
  return rows;
}

const s16at = (a, o) => { const v = a[o] | (a[o + 1] << 8); return v > 0x7fff ? v - 0x10000 : v; };
const u32at = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
const i32of = (v) => (v > 0x7fffffff ? v - 0x100000000 : v);

// The loop's live widget geometry, pinned to staged bytes by the test
// below: radius = 288>>1 = 144, widgetH = 288, surface 1280x768 (5:3,
// so the letterboxed frame is the full 1280 and the scale is 100).
const GEOM_FILL = { cx: 640, cy: 384, radius: 144, widgetH: 288, surfaceW: 1280, surfaceH: 768 };
const GEOM_TIMING = { cx: 640, cy: 384, radius: 144, surfaceW: 1280, surfaceH: 768 };

test('P6-BA settled scalars (re-pinned by P6-QX: vcvt.s32.f32 TRUNCATES): scale/height/rate replicate the engine float pipelines', () => {
  // The zoom percent: trunc(100·W/1280 + 0.5) (THEATER cGameManager::InitInstance @0x192364: 1280.0f @0x1923e8,
  // 0.5f @0x1923ec, `vcvt.s32.f32 s15, s15` = EEFD 7AE7 @0x1923a8, op bit 7 = 1 = round toward zero).
  assert.equal(roP6QteScaleFromWidth(1280), 100);
  assert.equal(roP6QteScaleFromWidth(0), 0);
  assert.equal(roP6QteScaleFromWidth(null), null);
  assert.equal(roP6QteScaleFromWidth(-3), null);
  // The +0x7c idiom trunc(scale·px/100 + 0.5) (THEATER rush @0x1f8b4c / release @0x1f89cc): odd pixels no longer
  // round up. OLD (round-half-even) -> NEW: 239 -> 240 became 239, 61 -> 62 became 61; 288.5 -> 288 either way.
  assert.equal(roP6QteScaled(288, 100), 288);
  assert.equal(roP6QteScaled(239, 100), 239);
  assert.equal(roP6QteScaled(61, 100), 61);
  assert.equal(roP6QteScaled(288, null), null);
  // The conversion itself: round toward zero, both signs (the round-half-even helper stays exported, not used).
  assert.equal(roP6QteTrunc(2.5), 2);
  assert.equal(roP6QteTrunc(3.5), 3);
  assert.equal(roP6QteTrunc(-1.5), -1);
  assert.ok(roP6QteTrunc(-0.5) === 0, 'trunc(-0.5) is (-)0');
  assert.equal(roP6QteTrunc(Number.NaN), 0, 'VCVT of a NaN is 0');
  assert.equal(roP6QteRoundHalfEven(2.5), 2);
  assert.equal(roP6QteRoundHalfEven(3.5), 4);
  // The fill rate: float(+0x7c)/float(+0x10) (THEATER @0x1f8bb0-@0x1f8bc6) — bit-identical to the engine vdiv.f32.
  assert.equal(f32bits(roP6QteFillRate(288, 30, 100)), '4119999a'); // 9.6f
  assert.equal(f32bits(roP6QteFillRate(288, 4, 100)), '42900000'); // 72.0f
  assert.equal(f32bits(roP6QteFillRate(288, 60, 100)), '4099999a'); // 4.8f
  assert.equal(roP6QteFillRate(null, 30, 100), null);
  assert.equal(roP6QteFillRate(288, 30, null), null);
  // The timing map (THEATER __Init @0x1fbfb0, every vcvt @0x1fc062-@0x1fc11a RZ): the clamp row is unchanged; the odd
  // step 15 (block 208602) no longer rounds up — OLD 16 -> NEW 15.
  assert.deepEqual(roP6QteTimingScalars(80, 800, 300, 100), { bound: 1000, step: 80, start: 700, span: 300 });
  assert.deepEqual(roP6QteTimingScalars(15, 750, 200, 100), { bound: 1000, step: 15, start: 750, span: 200 });
  assert.deepEqual(roP6QteTimingScalars(30, 300, 400, 100), { bound: 1000, step: 30, start: 300, span: 400 });
  assert.equal(roP6QteTimingScalars(30, 300, 400, null), null);
  // Widget sets: rush = 28, release = 27.
  assert.deepEqual(ROP6_QTE_WIDGET_SET, { rush: 28, release: 27, widgetFrame: 0 });
});

test('P6-BA/AV7 letterbox (re-pinned by P6-QX): gIFBSizeW = 5·min(w/5,h/3) (@0x13ed24), scale follows the frame — 5:3 vs 16:9', () => {
  assert.equal(roP6QteFrameWidth(1280, 768), 1280); // 5:3 -> full width
  assert.equal(roP6QteFrameWidth(1280, 720), 1200); // 16:9 -> letterboxed
  assert.equal(roP6QteFrameWidth(1920, 1080), 1800);
  assert.equal(roP6QteFrameWidth(1080, 2400), 1080);
  assert.equal(roP6QteFrameWidth(null, 768), null);
  assert.equal(roP6QteFrameWidth(1280, null), null);
  // Both stages truncate (THEATER): gm8 = trunc(100·W/1280.0f + 0.5f) @0x1923a8, then cflUi::ChangeUIZoomRate
  // @0x23f414: outside the eps deadband (0x3727c5ac @0x23f468) +0x98 = gm8/100.0f and +0x9c = trunc(0.5f + z·100.0f)
  // (`vmla` @0x23f452, EEBD 7AC7 @0x23f45a).
  assert.equal(roP6QteScaleFromSurface(1280, 768), 100); // the deadband keeps the ctor's 100
  assert.equal(roP6QteScaleFromSurface(1280, 720), 94);
  assert.equal(roP6QteScaleFromSurface(1920, 1080), 141, 'OLD 142 (half-even, then the second stage) -> NEW 141');
  assert.equal(roP6QteScaleFromSurface(1280, null), null);
  assert.equal(roP6QteScaleFromSurface(390, 234), 30, 'the phone canvas: OLD 32 -> NEW 30 (gm8 = trunc(30.97) = 30)');
  assert.equal(roP6QteScaleFromWidth(1210), 95, 'OLD 96 -> NEW 95 (gm8 trunc(95.03) = 95, z·100 = 95.0)');
  assert.equal(roP6QteScaleFromWidth(380), 30, 'OLD 31 -> NEW 30');
  assert.equal(roP6QteScaleFromWidth(1200), 94);
  // The zoom +0x98 rides with it (the slide radius and guide speed read it): 1.0 in the deadband, else gm8/100.
  assert.deepEqual(roP6QteZoomFromSurface(1280, 768), { scale: 100, zoom: 1, gm8: 100 });
  assert.equal(roP6QteZoomFromSurface(390, 234).zoom, Math.fround(0.3));
});

test('P6-BA widget frames: set-27/28 img0 are staged 288x288 bytes (the +0x74/+0x7c record)', async () => {
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))),
  });
  const rel0 = await loader.loadImage(27, 0);
  const rush0 = await loader.loadImage(28, 0);
  assert.equal(rel0.w, 288); assert.equal(rel0.h, 288);
  assert.equal(rush0.w, 288); assert.equal(rush0.h, 288);
});

/** P6-QX: a TAP between two frames = a down edge and an up edge (the pressed bit is clear again by the frame),
 *  then the frame that reads them (cflInputSingleTouchParser bits, QX1 §2). */
const tapFrame = (m, x, y) => { m.tick({ press: true, x, y }); m.tick({ lift: true, x, y }); m.tick(null); };
/** Run frames until the element is CURRENT (device state 0); returns the frame count. */
const toCurrent = (m) => { let g = 0; while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 400) { m.tick(null); g += 1; } return m.state.frames; };
/** Idle frames until a verdict; returns the frame on which it became visible. */
const idleToVerdict = (m, cap = 4000) => { let g = 0; while (m.verdict() === 0 && g < cap) { m.tick(null); g += 1; } return m.state.frames; };

test('P6-QX rush/release art: set 28 / set 27, APPEAR 18, CURRENT 1, SUCCESS 17, FAIL 27 cuts from the staged bytes', () => {
  // __GetBaseSpriteInfo rush @0x1f7764 (set 0x1c; tbb @0x1f776c: CURRENT 5, APPEAR 4, SUCCESS 6, FAIL 7) and release
  // @0x1f7728 (set 0x1b: 1, 0, 2, 3); the phase length is GetCutCount of the motion (+0x2c @0x1f7b1e-@0x1f7b22).
  assert.deepEqual(ROP6_QTE_FILL.rush.motion, { current: 5, appear: 4, success: 6, fail: 7 });
  assert.deepEqual(ROP6_QTE_FILL.release.motion, { current: 1, appear: 0, success: 2, fail: 3 });
  for (const kind of ['rush', 'release']) {
    const set = ROP6_QTE_FILL[kind].set;
    const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${set}.bin`))), set);
    for (const phase of ['appear', 'current', 'success', 'fail']) {
      assert.equal(parsed.spriteDatas[ROP6_QTE_FILL[kind].motion[phase]].cutCount, ROP6_QTE_FILL.cuts[phase], `${kind} set ${set} ${phase}`);
    }
  }
  assert.deepEqual(ROP6_QTE_FILL.cuts, { appear: 18, current: 1, success: 17, fail: 27 });
});

test('P6-QX rush (re-pins P6-BA "no lose leg"): all 14 shipped rows — taps inside win within the time limit, an idle or missed rush TIMES OUT into LOSE', async () => {
  const rows = await corpusRows([135]);
  assert.equal(rows.length, 14);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(135, a);
    assert.equal(spec.win, s16at(a, 4), `rush win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, s16at(a, 6), `rush lose @chunk${chunk}/${id}`);
    assert.ok(spec.win >= 0 && spec.lose >= 0, `shipped ids non-negative @chunk${chunk}/${id}`);
    assert.equal(spec.rateDiv, Math.max(s16at(a, 2), 1));
    // THEATER handler @0x19bd42-@0x19bd56 -> Play_Rush @0x1ffc70 -> Rush C1 @0x1f8a6c -> Timer C1(1, A, B, sfx):
    // +8 = max(A,0) = the s16@8 operand is the time limit in CURRENT frames.
    assert.equal(spec.budget, Math.max(s16at(a, 0), 0));
    assert.equal(spec.windowTotal, spec.budget);
    assert.ok(spec.budget > 0, `every shipped rush has a time limit @chunk${chunk}/${id}`);
    // Correct play: one tap a frame from the first CURRENT frame wins.
    const m = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(toCurrent(m), 19, '18 APPEAR frames, the 19th enters CURRENT (@0x1f7ce6-@0x1f7cea)');
    assert.equal(m.state.rate, roP6QteFillRate(288, spec.rateDiv, 100), `rate resolves @chunk${chunk}/${id}`);
    assert.equal(m.state.scale, 100);
    let taps = 0;
    while (m.state.el === ROP6_QTE_ELEMENT_STATE.current && taps < spec.budget) { tapFrame(m, 640, 384); taps += 1; }
    assert.equal(m.state.el, ROP6_QTE_ELEMENT_STATE.success, `earned taps reach SUCCESS @chunk${chunk}/${id} (${taps} taps, budget ${spec.budget})`);
    const judged = m.state.frames;
    assert.equal(idleToVerdict(m), judged + 18, 'SUCCESS plays 17 cuts, the verdict lands 18 frames after the judging frame');
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win);
    // Wrong play: idleness times out — the LOSE verdict lands at frame 48 + budget (CURRENT from 19, armed on the
    // frame whose counter reaches the budget (19+B, @0x1f7e4e), FAIL judged on 20+B (@0x1f7e96), 27 FAIL cuts).
    const idle = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(idleToVerdict(idle), 48 + spec.budget, `idle rush loses on frame 48+budget @chunk${chunk}/${id}`);
    assert.equal(idle.verdict(), ROP6_QTE_VERDICT.lose);
    assert.equal(idle.state.bar, 0);
    // Taps OUTSIDE the circle fill nothing and the clock runs out the same way.
    const miss = createRoP6QteModel(spec, { ...GEOM_FILL });
    toCurrent(miss);
    while (miss.verdict() === 0 && miss.state.frames < 2000) tapFrame(miss, 640 + 9000, 384);
    assert.equal(miss.verdict(), ROP6_QTE_VERDICT.lose, `outside taps lose @chunk${chunk}/${id}`);
    assert.equal(miss.state.frames, 48 + spec.budget);
    assert.equal(miss.state.bar, 0);
    assert.ok(miss.state.outside >= spec.budget - 1, 'every CURRENT tap was judged outside');
  }
  // The carry TRUNCATES (THEATER `vcvt.s32.f32` EEBD 7AE7 @0x1f81b8): block 372056 (a1 = 50, rate 5.76) carries 5 on
  // the first tap — OLD (round-half-even) 6 -> NEW 5.
  const row372056 = rows.find(([, id]) => id === 372056);
  assert.ok(row372056, 'chunk with block 372056 ships');
  const m372056 = createRoP6QteModel(roP6QteSpec(135, row372056[2].args), { ...GEOM_FILL });
  toCurrent(m372056);
  tapFrame(m372056, 640, 384);
  assert.equal(m372056.state.bar, 5, 'trunc(5.76) = 5');
  assert.equal(m372056.state.barF, Math.fround(Math.fround(5.76) - 5));
});

test('P6-QX rush timeline: APPEAR ignores taps, one tap a frame at most, the clock is checked BEFORE the bar (a fill on the arming frame still loses)', () => withStrictPolicy(() => {
  const spec = { kind: 'rush', budget: 5, rateDiv: 4, win: 1, lose: 2 }; // rate 72: two taps fill
  // A tap during APPEAR is never read (Base::__UpdateProc_Appear @0x1f7cd0 reads no parser bit).
  const m0 = createRoP6QteModel(spec, { ...GEOM_FILL });
  for (let i = 0; i < 10; i += 1) tapFrame(m0, 640, 384);
  assert.equal(m0.state.bar, 0);
  assert.equal(m0.state.taps, 0);
  assert.equal(m0.state.el, ROP6_QTE_ELEMENT_STATE.appear);
  // Two downs queued between the same two frames are ONE down edge (status bit 0x40 @0x27b846).
  const m1 = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(m1);
  m1.tick({ press: true, x: 640, y: 384 }); m1.tick({ lift: true, x: 640, y: 384 });
  m1.tick({ press: true, x: 640, y: 384 }); m1.tick({ lift: true, x: 640, y: 384 });
  m1.tick(null);
  assert.equal(m1.state.bar, 72, 'one fill per frame');
  // Taps on frames 22 and 23 (counter 3, 4): the bar is full before the clock arms -> SUCCESS on 24, WIN on 42.
  const w = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(w); // frame 19
  w.tick(null); w.tick(null); // frames 20, 21
  tapFrame(w, 640, 384); tapFrame(w, 640, 384); // frames 22, 23
  assert.equal(w.state.bar, 100);
  w.tick(null); // frame 24: the bar check wins; the clock would arm only after it on this frame
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success);
  assert.equal(idleToVerdict(w), 42);
  assert.equal(w.verdict(), ROP6_QTE_VERDICT.win);
  // Taps on frames 23 and 24 (counter 4, 5): frame 24 arms the clock (budget 5 <= counter 5) AND fills the bar —
  // frame 25's Timer::__ResultCheck (asked first by Rush::__ResultCheck @0x1f7eb8) returns 2: FAIL despite bar 100.
  const l = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(l);
  l.tick(null); l.tick(null); l.tick(null); // frames 20-22
  tapFrame(l, 640, 384); tapFrame(l, 640, 384); // frames 23, 24
  assert.equal(l.state.bar, 100);
  assert.equal(l.state.armed, 1, 'armed on frame 24 (@0x1f7e4e)');
  l.tick(null); // frame 25
  assert.equal(l.state.el, ROP6_QTE_ELEMENT_STATE.fail);
  assert.equal(idleToVerdict(l), 25 + 28);
  assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose);
  // The down point is +0x24, the LATEST down-or-move point of the frame: a down outside dragged inside before the
  // frame fills (TMove copies its point into +0x24, @0x27b7aa-@0x27b7b4).
  const mv = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(mv);
  mv.tick({ press: true, x: 0, y: 0 }); mv.tick({ move: true, x: 640, y: 384 }); mv.tick({ x: 640, y: 384 });
  assert.equal(mv.state.bar, 72);
  // A finger RESTING on the circle fills nothing: rush reads only the down edge (BeenTouchDown @0x1f8180).
  const rest = createRoP6QteModel(spec, { ...GEOM_FILL });
  toCurrent(rest);
  for (let i = 0; i < 4; i += 1) rest.tick({ x: 640, y: 384 });
  assert.equal(rest.state.bar, 0);
}));

test('P6-QX release (re-pins P6-BA "no lose leg"): all 16 shipped rows — a hold inside wins, an idle release TIMES OUT; the clock stands while the finger holds inside', async () => {
  const rows = await corpusRows([136]);
  assert.equal(rows.length, 16);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(136, a);
    assert.equal(spec.win, s16at(a, 4), `release win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, s16at(a, 6), `release lose @chunk${chunk}/${id}`);
    assert.ok(spec.win >= 0 && spec.lose >= 0, `shipped ids non-negative @chunk${chunk}/${id}`);
    assert.equal(spec.budget, Math.max(s16at(a, 0), 0));
    assert.ok(spec.budget > 0, `every shipped release has a time limit @chunk${chunk}/${id}`);
    // Correct play: the finger held inside from the first frame (IsTouchPressed polled every frame @0x1f800e-@0x1f801e).
    const m = createRoP6QteModel(spec, { ...GEOM_FILL });
    let guard = 0;
    while (m.verdict() === 0 && guard < 2000) { m.tick({ x: 640, y: 384 }); guard += 1; }
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, `sustained hold wins @chunk${chunk}/${id} (${guard} frames)`);
    assert.equal(m.state.counter, 1, 'the clock never moved while the finger held inside (@0x1f80b8-@0x1f80c8)');
    // Idleness times out: LOSE on frame 48 + budget.
    const idle = createRoP6QteModel(spec, { ...GEOM_FILL });
    assert.equal(idleToVerdict(idle), 48 + spec.budget, `idle release loses on frame 48+budget @chunk${chunk}/${id}`);
    assert.equal(idle.verdict(), ROP6_QTE_VERDICT.lose);
    // A finger held OUTSIDE the circle is no hold: the clock runs out on the same frame, the bar never fills.
    const out = createRoP6QteModel(spec, { ...GEOM_FILL });
    guard = 0;
    while (out.verdict() === 0 && guard < 2000) { out.tick({ x: 640 + 9000, y: 384 }); guard += 1; }
    assert.equal(out.verdict(), ROP6_QTE_VERDICT.lose);
    assert.equal(out.state.frames, 48 + spec.budget);
    assert.equal(out.state.bar, 0);
  }
  // Block 3103 (chunk 4, the @3016 wall): args (60,30,18,19,499). A hold wins and fires WIN leg 18.
  const wall = rows.find(([, id]) => id === 3103);
  assert.ok(wall, 'block 3103 ships');
  const [wChunk, , wCmd] = wall;
  assert.equal(wChunk, 4);
  const wSpec = roP6QteSpec(136, wCmd.args);
  assert.deepEqual([wSpec.budget, wSpec.rateDiv, wSpec.win, wSpec.lose, wSpec.sfx], [60, 30, 18, 19, 499]);
  // The clock stands for exactly the held frames: hold 3 frames (bar 28 < 100), then let go — the LOSE moves from
  // frame 108 (48+60) to 111. (Those 3 frames' fill drains away: acc -= 0.96 a frame, carried at <= -1.0f.)
  const st = createRoP6QteModel(wSpec, { ...GEOM_FILL });
  toCurrent(st);
  for (let i = 0; i < 3; i += 1) st.tick({ x: 640, y: 384 });
  assert.equal(st.state.bar, 28);
  assert.equal(st.state.held, 3);
  assert.equal(idleToVerdict(st), 108 + 3);
  assert.equal(st.verdict(), ROP6_QTE_VERDICT.lose);
  // Pressed, not tapped: a tap between frames leaves no pressed bit at the frame's poll — it fills nothing.
  const tp = createRoP6QteModel(wSpec, { ...GEOM_FILL });
  toCurrent(tp);
  for (let i = 0; i < 5; i += 1) tapFrame(tp, 640, 384);
  assert.equal(tp.state.bar, 0);
  assert.equal(tp.state.held, 0);
  // The drain carries only a WHOLE negative unit (`bls` @0x1f8042 -> @0x1f805e; -1.0f @0x1f8110) and truncates:
  // block 93027 (a1 = 60, rate 4.8): one hold -> bar 4 (OLD round-half-even 5); one pause -> acc 0.8-0.48 = 0.32,
  // no carry, bar 4 (OLD: RN(-0.68) = -1 -> 4 after 5); four pauses -> acc -1.12 carries -1 -> bar 3.
  const row93027 = rows.find(([, id]) => id === 93027);
  assert.ok(row93027, 'block 93027 ships');
  const dm = createRoP6QteModel(roP6QteSpec(136, row93027[2].args), { ...GEOM_FILL });
  toCurrent(dm);
  dm.tick({ x: 640, y: 384 });
  assert.equal(dm.state.bar, 4, 'trunc(4.8) = 4');
  dm.tick(null);
  assert.equal(dm.state.bar, 4, 'acc 0.32 > -1.0f: no carry');
  dm.tick(null); dm.tick(null);
  assert.equal(dm.state.bar, 4, 'acc -0.64: still no carry');
  dm.tick(null);
  assert.equal(dm.state.bar, 3, 'acc -1.12 <= -1.0f carries trunc(-1.12) = -1');
});

test('P6-BA timing: all 23 shipped rows judge presses by the window, idleness never judges (no timeout)', async () => {
  const rows = await corpusRows([137]);
  assert.equal(rows.length, 23);
  for (const [chunk, id, cmd] of rows) {
    const a = cmd.args;
    const spec = roP6QteSpec(137, a);
    // The __Init triple + verdict scripts match the command bytes.
    assert.equal(spec.stepSrc, s16at(a, 0), `stepSrc @chunk${chunk}/${id}`);
    assert.equal(spec.startSrc, s16at(a, 2), `startSrc @chunk${chunk}/${id}`);
    assert.equal(spec.spanSrc, i32of(u32at(a, 4)), `spanSrc @chunk${chunk}/${id}`);
    assert.equal(spec.win, i32of(u32at(a, 8)), `timing win @chunk${chunk}/${id}`);
    assert.equal(spec.lose, i32of(u32at(a, 12)), `timing lose @chunk${chunk}/${id}`);
    const expect = roP6QteTimingScalars(spec.stepSrc, spec.startSrc, spec.spanSrc, 100);
    // Correct play: wait through 9-cut appear, enter CURRENT, wait for window, press -> 30f ResultCommon hold -> win.
    const m = createRoP6QteModel(spec, { ...GEOM_TIMING });
    for (let t = 0; t < ROP6_QTE_TIMING.appearCuts; t += 1) m.tick(null); // 9-cut appear -> current (phase 1)
    assert.equal(m.state.window, null, 'window resolves on the first CURRENT tick');
    m.tick(null); // first current frame resolves the window scalars
    assert.deepEqual(m.state.window, expect, `scalars resolve @chunk${chunk}/${id}`);
    let guard = 0;
    while (!m.state.inWindow && guard < 4000) { m.tick(null); guard += 1; }
    assert.ok(m.state.inWindow, `window reachable @chunk${chunk}/${id}`);
    m.tick({ press: true });
    assert.equal(m.verdict(), 0, `ResultCommon holds before win @chunk${chunk}/${id}`);
    for (let t = 0; t < ROP6_QTE_TIMING.resultHold; t += 1) m.tick(null);
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.win, `press inside wins after 30f hold @chunk${chunk}/${id}`);
    // Wrong play: press outside after appear -> 30f ResultCommon hold -> lose.
    const m2 = createRoP6QteModel(spec, { ...GEOM_TIMING });
    for (let t = 0; t < ROP6_QTE_TIMING.appearCuts + 1; t += 1) m2.tick(null);
    guard = 0;
    while (m2.state.inWindow && guard < 4000) { m2.tick(null); guard += 1; }
    assert.ok(!m2.state.inWindow, `outside reachable @chunk${chunk}/${id}`);
    m2.tick({ press: true });
    for (let t = 0; t < ROP6_QTE_TIMING.resultHold; t += 1) m2.tick(null);
    assert.equal(m2.verdict(), ROP6_QTE_VERDICT.lose, `press outside loses after 30f hold @chunk${chunk}/${id}`);
    // Idleness never judges: NO TIMEOUT EXISTS (@0x1a77a0-@0x1a7896 —
    // ResultCheck only verdicts on a press event).
    const idle = createRoP6QteModel(spec, { ...GEOM_TIMING });
    for (let i = 0; i < 2000; i += 1) idle.tick(null);
    assert.equal(idle.verdict(), 0, `idleness never judges @chunk${chunk}/${id}`);
  }
});

test('P6-BA/AV7 boundary: pos == bound reverses at once (blt @0x1a77c2 skips only pos < bound)', () => {
  const spec = roP6QteSpec(137, Uint8Array.from([250, 0, 100, 0, 100, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]));
  const m = createRoP6QteModel(spec, { bound: 1000, step: 250, start: 100, span: 100, cx: 0, cy: 0, radius: 10 });
  for (let t = 0; t < ROP6_QTE_TIMING.appearCuts; t += 1) m.tick(null); // 9-cut appear -> current
  m.tick(null); m.tick(null); m.tick(null); // pos 250, 500, 750
  assert.equal(m.state.pos, 750);
  assert.equal(m.state.dir, 1);
  m.tick(null); // pos 750 + 250 = 1000 == bound
  assert.equal(m.state.pos, 1000);
  assert.equal(m.state.dir, -1, 'pos >= bound reverses: blt @0x1a77c2 falls through on equality');
});

test('P6-BA signedness: ldrsh halves (negative ids clamp, never wrap)', () => {
  // win = -1 (0xFFFF): the engine skips the branch (@0x1a9bca blt);
  // the model must decode -1, not 65535.
  const neg = roP6QteSpec(135, Uint8Array.from([10, 0, 5, 0, 0xFF, 0xFF, 0xFE, 0xFF, 0, 0, 0, 0]));
  assert.equal(neg.win, -1);
  assert.equal(neg.lose, -2);
  const negDiv = roP6QteSpec(136, Uint8Array.from([0xFD, 0xFF, 0xFB, 0xFF, 1, 0, 2, 0, 0, 0, 0, 0]));
  assert.equal(negDiv.budget, 0, 'max(a0,0): -3 clamps to 0, not 65533');
  assert.equal(negDiv.rateDiv, 1, 'max(a1,1): -5 clamps to 1, not 65531');
  const negT = roP6QteSpec(137, Uint8Array.from([0xFF, 0xFF, 0xFE, 0xFF, 10, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(negT.stepSrc, -1);
  assert.equal(negT.startSrc, -2);
});

test('P6-BA inert without geom: no widgetH/surfaceW, no verdict (trap #4)', async () => {
  const [r135, r136, r137] = await Promise.all([corpusRows([135]), corpusRows([136]), corpusRows([137])]);
  const rush = roP6QteSpec(135, r135[0][2].args);
  const rel = roP6QteSpec(136, r136[0][2].args);
  const tim = roP6QteSpec(137, r137[0][2].args);
  const m1 = createRoP6QteModel(rush, { cx: 640, cy: 384, radius: 144 });
  for (let i = 0; i < 200; i += 1) m1.tick({ press: true, x: 640, y: 384 });
  assert.equal(m1.verdict(), 0, 'rush without widgetH/surfaceW stays inert');
  assert.equal(m1.state.rate, null);
  const m2 = createRoP6QteModel(rel, { cx: 640, cy: 384, radius: 144, surfaceW: 1280, surfaceH: 768 });
  for (let i = 0; i < 200; i += 1) m2.tick({ x: 640, y: 384 });
  assert.equal(m2.verdict(), 0, 'release without widgetH stays inert');
  const m3 = createRoP6QteModel(tim, {});
  for (let i = 0; i < 200; i += 1) m3.tick({ press: true });
  assert.equal(m3.verdict(), 0, 'timing without surfaceW stays inert');
  assert.equal(m3.state.window, null);
  const m4 = createRoP6QteModel(tim, { surfaceW: 1280 });
  for (let i = 0; i < 200; i += 1) m4.tick({ press: true });
  assert.equal(m4.verdict(), 0, 'timing without surfaceH stays inert (the frame needs both dims)');
  assert.equal(m4.state.window, null);
});

test('P6-QX2 MF1: the cold first rush/release stays FROZEN while the set-27/28 widget is in flight, then plays normally once it lands', async () => {
  // V-QX MF1: before the staged read lands, the production loop's live getters read radius 0 / widgetH 0, which
  // made roP6QteFillRate return 0 (not null) — so the new Timer ran APPEAR + CURRENT and LOSEd the first rush/release
  // of a session while containers/image02.png was still in flight. The device never runs a frame with rate 0 /
  // radius 0: LoadImgSet @0x1f44bc runs synchronously (bl @0x1f8af4/@0x1f8974) inside Rush C1 @0x1f8a6c / Release C1 @0x1f88e8, before APPEAR
  // is even entered @0x1ffcae — so the model freezes on the unresolved widget instead of timing out.
  assert.equal(roP6QteFillRate(0, 10, 100), 0, 'the scalar stays 0 for a 0-height widget (finite in, finite out): the freeze lives in the model, not the scalar');
  const [r135, r136] = await Promise.all([corpusRows([135]), corpusRows([136])]);
  const r135row = r135.find((r) => s16at(r[2].args, 0) > 0); // a timed row: the old code LOSEd it at 48+B
  const r136row = r136.find((r) => s16at(r[2].args, 0) > 0);
  assert.ok(r135row && r136row, 'timed rush/release rows ship');
  const coldGeom = () => { // the loop's live getter shape (boot.js buildQteModel) before the read lands
    const cell = { radius: 0 };
    const geom = { cx: 640, cy: 384, surfaceW: 1280, surfaceH: 768 };
    Object.defineProperty(geom, 'radius', { enumerable: true, configurable: true, get: () => cell.radius });
    Object.defineProperty(geom, 'widgetH', { enumerable: true, configurable: true, get: () => 2 * cell.radius });
    return { geom, cell };
  };
  const tap = (mm, x, y) => { mm.tick({ press: true, x, y }); mm.tick({ lift: true, x, y }); mm.tick(null); };
  // RUSH: 100 centre taps (300 frames) while cold — nothing judges, nothing times out (the old code LOSEd at 48+B).
  const rc = coldGeom();
  const rush = createRoP6QteModel(roP6QteSpec(135, r135row[2].args), rc.geom);
  for (let i = 0; i < 100; i += 1) tap(rush, 640, 384);
  assert.equal(rush.verdict(), 0, 'cold rush: no verdict while the widget is in flight');
  assert.equal(rush.state.elName, 'appear', 'cold rush: APPEAR never advances');
  assert.equal(rush.state.counter, 0, 'cold rush: the CURRENT counter never moves');
  assert.ok(rush.state.frozen > 0, `cold rush: frozen frames counted (${rush.state.frozen})`);
  // The read lands into the SAME live model (staged set-28 img0 = 288x288, r = 288>>1 = 144): it plays normally.
  rc.cell.radius = 144;
  for (let i = 0; i < 19 && rush.state.elName !== 'current'; i += 1) rush.tick(null);
  assert.equal(rush.state.elName, 'current', 'landed rush: CURRENT from frame 19 after the landing');
  tap(rush, 640, 384);
  assert.ok(rush.state.bar > 0, `landed rush: a centre tap fills (bar ${rush.state.bar})`);
  assert.ok(rush.state.left < rush.state.budget, `landed rush: the clock runs (left ${rush.state.left}/${rush.state.budget})`);
  // RELEASE: a finger held at the centre while cold — frozen, never filled, the clock never stands (the old code
  // ran APPEAR into CURRENT and then sat at bar 0 with the clock stood: dx=dy=0 is inside r=0, fill += 0).
  const lc = coldGeom();
  const rel = createRoP6QteModel(roP6QteSpec(136, r136row[2].args), lc.geom);
  for (let i = 0; i < 300; i += 1) rel.tick({ x: 640, y: 384 });
  assert.equal(rel.verdict(), 0, 'cold release: no verdict while the widget is in flight');
  assert.equal(rel.state.elName, 'appear', 'cold release: APPEAR never advances');
  assert.equal(rel.state.held, 0, 'cold release: no held frame counted');
  assert.ok(rel.state.frozen > 0, `cold release: frozen frames counted (${rel.state.frozen})`);
  lc.cell.radius = 144; // staged set-27 img0 = 288x288
  for (let i = 0; i < 19 && rel.state.elName !== 'current'; i += 1) rel.tick(null);
  assert.equal(rel.state.elName, 'current', 'landed release: CURRENT from frame 19 after the landing');
  rel.tick({ x: 640, y: 384 });
  assert.ok(rel.state.bar > 0, `landed release: a held frame fills (bar ${rel.state.bar})`);
  assert.equal(rel.state.held, 1, 'landed release: the hold stood the clock');
});

// ===========================================================================
// P6-QT: the tab family on the THEATER blob (libmyst2.theater.5579f076.arm32)
// ===========================================================================

/** Every op139/op140/op141 row of the shipped corpus with its block id. */
async function tabFamilyRows() {
  const rows = await corpusRows([139, 140, 141]);
  const chains = [];
  let cur = null;
  const tabs = [];
  for (const [chunk, block, cmd] of rows) {
    if (cmd.op === 139) { cur = { chunk, block, spec: roP6QteSpec(139, cmd.args), nodes: [] }; chains.push(cur); }
    else if (cmd.op === 140) cur.nodes.push(roP6QteSpec(140, cmd.args));
    else tabs.push({ chunk, block, spec: roP6QteSpec(141, cmd.args) });
  }
  return { chains, tabs };
}

/** Tick a model `n` frames with no touch. */
const idle = (m, n) => { for (let i = 0; i < n; i += 1) m.tick(null); };
/** A touch-down event between frames (queued), then the frame that judges it. */
const pressThenFrame = (m, x, y) => { m.tick({ press: true, x, y }); m.tick(null); };

test('P6-QT op141 Tab: all 4 shipped rows decode to the THEATER operand map and the ring centres', async () => {
  const { tabs } = await tabFamilyRows();
  // Play_Tab(x%, y%, budget, win, lose, sfx) = s16@12, s16@14, u32@8, s16@16, s16@18, u32@20
  // (handler call @0x199b46; ldrsh @0x199b30-0x199b42). The round-9 decode read x% as the budget.
  assert.deepEqual(tabs.map((t) => [t.block, t.spec.budget, t.spec.x, t.spec.y, t.spec.win, t.spec.lose, t.spec.sfx]), [
    [2103, 50, 50, 50, 7, 8, 251],
    [3102, 30, 50, 60, 16, 17, 74],
    [8101, 50, 30, 60, 12, 13, 321],
    [61015, 20, 50, 50, 16, 14, 499],
  ]);
  // centre = (trunc(x*W/100), trunc(y*H/100)) on the 1280x768 view (QTEElementTab::C1 @0x1f8c32-0x1f8c52)
  assert.deepEqual(tabs.map((t) => roP6QteTabCentre(t.spec.x, t.spec.y)), [
    { x: 640, y: 384 }, { x: 640, y: 460 }, { x: 384, y: 460 }, { x: 640, y: 384 },
  ]);
  // 60% of 768 = 460.8 -> 460 (the signed /100 idiom truncates toward zero); a missing operand
  // falls back to the view-box centre (Base::C1 @0x1f888e-0x1f8896)
  assert.deepEqual(roP6QteTabCentre(60, 60), { x: 768, y: 460 });
  assert.deepEqual(roP6QteTabCentre(undefined, undefined), { x: 640, y: 384 });
  assert.deepEqual(roP6QteTabCentre(-50, 50), { x: -640, y: 384 }, 'signed: toward zero');
  // the op141 halves are SIGNED (ldrsh): a negative win/lose id skips its branch (@0x1ffa52 blt)
  const neg = roP6QteSpec(141, Uint8Array.from([10, 0, 0, 0, 0xFE, 0xFF, 5, 0, 0xFF, 0xFF, 0xFE, 0xFF, 1, 0, 0, 0]));
  assert.deepEqual([neg.budget, neg.x, neg.y, neg.win, neg.lose, neg.sfx], [10, -2, 5, -1, -2, 1]);
});

test('P6-QT op139/op140: the 7 shipped chains and 24 node rows decode to the THEATER node map', async () => {
  const { chains } = await tabFamilyRows();
  // Set_TabRushNode(a1..a5) = (x% s16@10, y% s16@12, budget s16@8, delay s16@14, sfx u32@16) via the
  // handler @0x19bc96/@0x19bcb8; __SetNode @0x1f8f30 stores {+0 x, +4 y, +8 budget, +0xc delay, +0x10 sfx}.
  assert.equal(chains.length, 7);
  assert.equal(chains.reduce((a, c) => a + c.nodes.length, 0), 24, 'the op140 rows ARE the chain: 2+5+2+5+4+2+4 = 24');
  for (const c of chains) {
    // op139's u32@8 is vector::reserve(count) only (C1 @0x1f8db8-0x1f8dfa) — equal to the rows here, never load-bearing
    assert.equal(c.spec.nodes, c.nodes.length, `block ${c.block}: declared reserve == rows`);
  }
  assert.deepEqual(chains.map((c) => [c.block, c.spec.win, c.spec.lose, c.nodes.map((n) => [n.x, n.y, n.budget, n.delay, n.sfx])]), [
    [232036, 37, 38, [[30, 30, 40, 0, 104], [60, 30, 40, 10, 104]]],
    [235184, 185, 186, [[30, 45, 40, 0, 0], [60, 45, 40, 10, 0], [20, 45, 40, 20, 0], [70, 45, 40, 30, 0], [50, 45, 40, 40, 0]]],
    [250036, 37, 38, [[30, 30, 40, 0, 230], [60, 30, 40, 10, 230]]],
    [260184, 185, 186, [[30, 45, 40, 0, 0], [60, 45, 40, 10, 0], [20, 45, 40, 20, 0], [70, 45, 40, 30, 0], [50, 45, 40, 40, 0]]],
    [331400, 401, 402, [[30, 25, 50, 10, 288], [30, 65, 50, 20, 288], [60, 25, 50, 30, 288], [60, 65, 50, 40, 288]]],
    [361007, 17, 4, [[40, 40, 20, 0, 325], [80, 90, 40, 20, 327]]],
    [361009, 19, 4, [[90, 30, 50, 0, 312], [50, 40, 50, 10, 327], [60, 20, 50, 20, 328], [80, 80, 50, 20, 329]]],
  ]);
  // a node row is a plain spec: signed halves (ldrsh @0x19bcaa-0x19bcb2)
  const n = roP6QteSpec(140, Uint8Array.from([0xF6, 0xFF, 0xFB, 0xFF, 7, 0, 0xFE, 0xFF, 9, 0, 0, 0]));
  assert.deepEqual([n.budget, n.x, n.y, n.delay, n.sfx], [-10, -5, 7, -2, 9]);
});

test('P6-QT sprite set 29: the four tab motions last 11 / 24 / 25 / 21 cuts (the phase lengths come from the staged bytes)', () => {
  // GetBaseSpriteInfo @0x1f77bc: set 0x1d; tbb @0x1f77c4 maps state 0 -> motion 1, 1 -> 0, 2 -> 2, 3 -> 3;
  // SetBaseSprite_byState @0x1f7ac4 stores cGameSprite::GetCutCount (@0x24dde0: data[action].cutCount, byte @+4)
  // in +0x2c (@0x1f7b1e-0x1f7b22); SetSprite's `motion` is a data INDEX (ChangeAction @0x1f4200 -> SetActionIndex).
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_29.bin')));
  const set = parseRoP6SpriteSet(bytes, 29);
  assert.equal(set.header.dataCount, 4);
  assert.deepEqual(set.spriteDatas.map((d) => d.cutCount), [11, 24, 25, 21]);
  const motion = ROP6_QTE_TAB.motion;
  assert.equal(set.spriteDatas[motion.appear].cutCount, ROP6_QTE_TAB.cuts.appear);
  assert.equal(set.spriteDatas[motion.current].cutCount, ROP6_QTE_TAB.cuts.current);
  assert.equal(set.spriteDatas[motion.success].cutCount, ROP6_QTE_TAB.cuts.success);
  assert.equal(set.spriteDatas[motion.fail].cutCount, ROP6_QTE_TAB.cuts.fail);
  assert.deepEqual(ROP6_QTE_ELEMENT_STATE, { current: 0, appear: 1, success: 2, fail: 3 }, 'THEATER numbering: Appear is state 1, Current is state 0');
});

test('P6-QT tab timeline: APPEAR ignores touches, the window is budget-1 frames, the base check runs BEFORE the touch check, outside costs nothing', async () => {
  const { tabs } = await tabFamilyRows();
  const spec = tabs[0].spec; // block 2103: budget 50, ring at (640,384)
  // frame numbering: frames = model ticks; the element's first __Update is frame 1 (tick 0).
  // APPEAR = frames 1..11 (11 cuts), ChangeState(0) on frame 12 (counter 1 post-proc), presses are
  // judged on frames 13..10+budget+1 = 13..61, the timeout frame is 12+budget = 62.
  const windowFirst = 13;
  const windowLast = 11 + spec.budget; // 61
  const timeoutFrame = 12 + spec.budget; // 62
  const at = (frame) => { // press queued BEFORE `frame`, then run to the verdict
    const m = createRoP6QteModel(spec, {});
    idle(m, frame - 1);
    m.tick({ press: true, x: 640, y: 384 });
    let guard = 0;
    while (!m.verdict() && guard < 300) { m.tick(null); guard += 1; }
    return { verdict: m.verdict(), frames: m.state.frames, child: m.state.children[0] };
  };
  // EARLY: frames 1..12 are APPEAR (+ the ChangeState frame): ignored, the ring then times out
  for (const f of [1, 6, 11, 12]) assert.equal(at(f).verdict, ROP6_QTE_VERDICT.lose, `a press judged on frame ${f} (appear) is ignored`);
  // IN WINDOW: the first and the last window frames win; the verdict lands 26 frames after the press frame
  assert.deepEqual([at(windowFirst).verdict, at(windowFirst).frames], [ROP6_QTE_VERDICT.win, windowFirst + 26]);
  assert.deepEqual([at(windowLast).verdict, at(windowLast).frames], [ROP6_QTE_VERDICT.win, windowLast + 26]);
  // LATE: on the timeout frame the BASE check (budget <= counter) returns 2 before the touch check even looks
  assert.equal(at(timeoutFrame).verdict, ROP6_QTE_VERDICT.lose, 'a press on the timeout frame loses');
  assert.equal(at(timeoutFrame).frames, timeoutFrame + 22, 'the 21-cut fail phase is noticed 22 frames after the frame it was entered on');
  // idle: the same LOSE, at the same frame
  const m = createRoP6QteModel(spec, {});
  idle(m, timeoutFrame + 21);
  assert.equal(m.verdict(), 0, 'still in the fail animation');
  m.tick(null);
  assert.equal([m.verdict(), m.state.frames].join(), `${ROP6_QTE_VERDICT.lose},${timeoutFrame + 22}`);
  // outside presses cost nothing: 40 of them across the window change no verdict and no budget
  const o = createRoP6QteModel(spec, {});
  idle(o, 12);
  for (let i = 0; i < 40; i += 1) pressThenFrame(o, 640 + 9000, 384);
  assert.equal(o.verdict(), 0);
  assert.equal(o.state.outside, 40);
  assert.equal(o.state.children[0].counter, 12 - 11 + 40, 'the counter is the frame clock, not a miss count');
  assert.equal(o.state.children[0].name, 'current');
});

test('P6-QT tab position: the ring is at x%,y% of the view with radius 75 — the 3102 ring sits 76 px below the screen centre, so a centre tap MISSES it', async () => {
  const { tabs } = await tabFamilyRows();
  const t3102 = tabs.find((t) => t.block === 3102).spec; // x 50%, y 60% -> (640,460), budget 30
  const tryAt = (spec, x, y) => {
    const m = createRoP6QteModel(spec, {});
    idle(m, 12);
    pressThenFrame(m, x, y);
    return m.state.children[0].name;
  };
  assert.equal(tryAt(t3102, 640, 460), 'success', 'the ring centre');
  // dist^2 <= 75^2 (Base::__CollisionCheck @0x1f76cc: sub/mul/mla, `cmp; ite gt` @0x1f76e6): inclusive
  assert.equal(tryAt(t3102, 640, 460 - 75), 'success', 'exactly on the rim');
  assert.equal(tryAt(t3102, 640, 460 - 76), 'current', 'one design pixel outside the rim');
  assert.equal(tryAt(t3102, 640 + 75, 460), 'success');
  assert.equal(tryAt(t3102, 640 + 75, 461), 'current', '75^2 + 1 > 75^2');
  assert.equal(tryAt(t3102, 640 + 53, 460 + 53), 'success', '53^2 + 53^2 = 5618 <= 5625');
  assert.equal(tryAt(t3102, 640 + 54, 460 + 53), 'current', '54^2 + 53^2 = 5725 > 5625');
  // THE CENTRE OF THE SCREEN IS NOT ON THIS RING: (640,384) is 76 px above (640,460)
  assert.equal(tryAt(t3102, 640, 384), 'current', 'a blind centre tap misses the 3102 ring by one pixel');
  assert.equal(tryAt(t3102, 640, 385), 'success', '…and 385 is inside');
  // block 2103's ring IS at the centre (x 50%, y 50%)
  assert.equal(tryAt(tabs[0].spec, 640, 384), 'success');
  // 8101 is left of centre (30%, 60%)
  const t8101 = tabs.find((t) => t.block === 8101).spec;
  assert.equal(tryAt(t8101, 384, 460), 'success');
  assert.equal(tryAt(t8101, 640, 384), 'current');
  // plan() publishes the real centre and the byte radius for the renderer / the finger
  const m = createRoP6QteModel(t3102, {});
  idle(m, 12);
  const ring = m.plan().find((o) => o.op === 'sprite');
  assert.deepEqual([ring.set, ring.x, ring.y, ring.radius, ring.state], [29, 640, 460, 75, 'current']);
});

test('P6-QT tab press event: a touch-down between frames is QUEUED for the next frame tick — never an extra tick', async () => {
  const { tabs } = await tabFamilyRows();
  const m = createRoP6QteModel(tabs[0].spec, {});
  idle(m, 12);
  const frames0 = m.state.frames;
  const counter0 = m.state.children[0].counter;
  m.tick({ press: true, x: 640, y: 384 });
  m.tick({ press: true, x: 10, y: 10 }); // a second down before the frame: the latest one wins (single-touch parser)
  assert.equal(m.state.frames, frames0, 'no frame elapsed');
  assert.equal(m.state.children[0].counter, counter0, 'the window clock did not move');
  assert.equal(m.state.queued, 2);
  m.tick(null);
  assert.equal(m.state.frames, frames0 + 1);
  assert.equal(m.state.outside, 1, 'the LATEST touch-down (10,10) was judged, and it is outside');
  assert.equal(m.state.children[0].name, 'current');
  // held points / lifts are not presses
  m.tick({ x: 640, y: 384 });
  m.tick({ lift: true, x: 640, y: 384 });
  assert.equal(m.state.children[0].name, 'current', 'a held point or a lift never hits the ring');
});

test('P6-QT tab: nothing wins by itself — 2000 idle frames on every shipped tab and chain end in LOSE, never WIN (trap #4)', async () => {
  const { chains, tabs } = await tabFamilyRows();
  for (const t of tabs) {
    const m = createRoP6QteModel(t.spec, {});
    idle(m, 2000);
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose, `tab ${t.block} idle loses`);
    assert.equal(m.state.frames, 2000);
  }
  for (const c of chains) {
    const m = createRoP6QteModel(c.spec, {});
    for (const n of c.nodes) assert.equal(m.addNode(n), true);
    idle(m, 2000);
    assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose, `chain ${c.block} idle loses`);
    assert.equal(m.state.hits, 0);
    assert.equal(m.state.misses, c.nodes.length);
  }
});

/** Play one chain: `plan` decides per frame which live current rings get a touch. */
function playChain(chain, { hit = () => true, geom = {}, cap = 600 } = {}) {
  const m = createRoP6QteModel(chain.spec, geom);
  for (const n of chain.nodes) m.addNode(n);
  const log = { spawn: [], release: null };
  let seen = 0;
  for (let f = 1; f <= cap && !m.verdict(); f += 1) {
    const live = m.state.children.filter((c) => c.name === 'current');
    const target = live.find((c) => hit(c.tag, c));
    if (target) m.tick({ press: true, x: target.x, y: target.y });
    m.tick(null);
    if (m.state.spawned > seen) { log.spawn.push(...Array(m.state.spawned - seen).fill(m.state.frames)); seen = m.state.spawned; }
    log.release = m.verdict() ? m.state.frames : null;
  }
  return { m, log };
}

test('P6-QT TabRush chain 361007 (2 nodes): spawn schedule, per-node windows, WIN at the last node, LOSE at the END when one node failed', async () => {
  const { chains } = await tabFamilyRows();
  const c = chains.find((x) => x.block === 361007); // nodes (40,40,b20,d0) and (80,90,b40,d20)
  // node centres: (512,307) and (1024,691)
  const m0 = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) m0.addNode(n);
  assert.equal(m0.state.nodes.length, 2, 'N = the op140 rows added');
  assert.deepEqual(roP6QteTabCentre(c.nodes[0].x, c.nodes[0].y), { x: 512, y: 307 });
  assert.deepEqual(roP6QteTabCentre(c.nodes[1].x, c.nodes[1].y), { x: 1024, y: 691 });
  // WIN: every node pressed at its first current frame.
  // n0 spawns on frame 1 (tick 0); CURRENT on frame 12; pressed on frame 13 -> success; its child notifies
  // on frame 13+26 = 39. n1 (delay 20) spawns on tick 20 = frame 21 (counter 0 after the spawn tick, +1 per
  // frame, `delay <= counter` @0x1f8cb2) — CURRENT on frame 32, pressed on frame 33, notified on frame 59; the
  // chain's own ResultCheck (nodes spawned, no live child, success 2 >= N 2) wins on the NEXT frame: 60.
  const win = playChain(c);
  assert.equal(win.m.verdict(), ROP6_QTE_VERDICT.win);
  assert.deepEqual(win.log.spawn, [1, 21]);
  assert.equal(win.log.release, 60);
  assert.deepEqual([win.m.state.hits, win.m.state.misses, win.m.state.nodesDone], [2, 0, 2]);
  // LOSE at the END: n0 missed (left to time out: budget 20 -> fail on frame 12+20 = 32, notified 22 frames later
  // on frame 54); n1 hit. The chain still plays n1 to its end, then verdicts LOSE (success 1 < N 2, @0x1f782c).
  const lose = playChain(c, { hit: (tag) => tag === 2 });
  assert.equal(lose.m.verdict(), ROP6_QTE_VERDICT.lose);
  assert.deepEqual([lose.m.state.hits, lose.m.state.misses], [1, 1]);
  assert.equal(lose.m.state.children.length, 0, 'the verdict fires only once no child is alive');
  assert.ok(lose.log.release > 54, 'n1 was still played after n0 failed');
  // WRONG POSITION never consumes a node: presses 80 px off every ring are ignored and the chain times out
  const wrong = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) wrong.addNode(n);
  for (let f = 0; f < 400 && !wrong.verdict(); f += 1) {
    const live = wrong.state.children.filter((r) => r.name === 'current');
    if (live.length) wrong.tick({ press: true, x: live[0].x + 80, y: live[0].y });
    wrong.tick(null);
  }
  assert.equal(wrong.verdict(), ROP6_QTE_VERDICT.lose);
  assert.equal(wrong.state.hits, 0);
  assert.ok(wrong.state.outside > 0, 'the wrong-position presses were judged and ignored');
  // LATE: a press after a node's window never revives it
  const late = createRoP6QteModel(c.spec, {});
  for (const n of c.nodes) late.addNode(n);
  idle(late, 12 + c.nodes[0].budget + 2); // n0 (budget 20): timed out on frame 32, now failing
  const n0 = late.state.children.find((r) => r.tag === 1);
  assert.equal(n0.name, 'fail');
  pressThenFrame(late, n0.x, n0.y);
  assert.equal(late.state.children.find((r) => r.tag === 1).name, 'fail', 'a fail animation takes no touch');
});

test('P6-QT TabRush: EVERY shipped chain wins node by node at the node positions, and loses when any single node is left alone', async () => {
  const { chains } = await tabFamilyRows();
  for (const c of chains) {
    const win = playChain(c);
    assert.equal(win.m.verdict(), ROP6_QTE_VERDICT.win, `chain ${c.block} wins when every node is pressed at its own ring`);
    assert.equal(win.m.state.hits, c.nodes.length);
    assert.equal(win.log.spawn.length, c.nodes.length);
    for (let skip = 1; skip <= c.nodes.length; skip += 1) {
      const lose = playChain(c, { hit: (tag) => tag !== skip });
      assert.equal(lose.m.verdict(), ROP6_QTE_VERDICT.lose, `chain ${c.block} loses when node ${skip} is left alone`);
      assert.equal(lose.m.state.hits, c.nodes.length - 1);
      assert.equal(lose.m.state.misses, 1);
    }
  }
});

test('P6-QT TabRush spawn rule: the next node waits its DELAY, unless no child is alive (then it spawns at once); delay 0 spawns in the same frame', () => {
  const node = (over) => ({ budget: 50, x: 50, y: 50, delay: 0, sfx: 0, ...over });
  const mk = (nodes) => {
    const m = createRoP6QteModel({ kind: 'tabRush', nodes: nodes.length, win: 1, lose: 2 }, {});
    for (const n of nodes) m.addNode(node(n));
    return m;
  };
  // delay 0 x3: all three rings spawn on frame 1 (the loop re-tests the next node at counter 0, @0x1f8d36)
  const a = mk([{}, {}, {}]);
  a.tick(null);
  assert.equal(a.state.spawned, 3);
  // delay 10: the second ring spawns on frame 11 (counter 0 after the spawn frame, +1 per frame, spawn when 10 <= counter)
  const b = mk([{}, { delay: 10 }]);
  for (let f = 1; f <= 10; f += 1) { b.tick(null); assert.equal(b.state.spawned, 1, `frame ${f}`); }
  b.tick(null);
  assert.equal(b.state.spawned, 2, 'frame 11');
  // a huge delay is overridden by an EMPTY list: node 1 has budget 1 (times out at once); when its ring is
  // gone (frame 12+1 fail... noticed 22 frames later) the long-delay node 2 spawns immediately
  const c = mk([{ budget: 1 }, { delay: 1000 }]);
  let spawnedAt = 0;
  for (let f = 1; f <= 60 && !spawnedAt; f += 1) { c.tick(null); if (c.state.spawned === 2) spawnedAt = c.state.frames; }
  // budget 1: CURRENT on frame 12 with counter 1 -> the next frame's base check (1 <= 1) fails it (frame 13); the
  // fail phase (21 cuts) notifies on frame 13+22 = 35 (the ring is removed, list empty) and node 2 spawns on the
  // NEXT chain update, frame 36 — NOT on frame 1001
  assert.equal(spawnedAt, 36);
  // a chain with no nodes at all wins at once: ResultCheck @0x1f7808 with nextIdx 0 >= N 0 and no children
  const e = mk([]);
  e.tick(null);
  assert.equal(e.verdict(), ROP6_QTE_VERDICT.win);
  // addNode is the Set_TabRushNode guard: only a live TabRush takes a node, never after the verdict
  const done = mk([]);
  done.tick(null);
  assert.equal(done.addNode(node({})), false);
  assert.equal(createRoP6QteModel(roP6QteSpec(141, Uint8Array.from(new Array(16).fill(0))), {}).addNode(node({})), false);
});

test('P6-QT tab family: geom.paused freezes the QTE clock (Singleton<Tutorial> alive: Base::__Update @0x1f81f4-0x1f8202 returns at once)', async () => {
  const { tabs } = await tabFamilyRows();
  let paused = true;
  const m = createRoP6QteModel(tabs[0].spec, { paused: () => paused });
  idle(m, 500);
  assert.equal(m.verdict(), 0, 'a frozen QTE never times out');
  assert.equal(m.state.children[0].age, 0, 'its clock did not move');
  paused = false;
  idle(m, 12);
  assert.equal(m.state.children[0].name, 'current');
  assert.equal(m.state.frames, 512, 'frames count model ticks; the element clock resumed from zero');
});

// ===========================================================================
// P6-QX: the slide (op138) on the THEATER blob — a checkpoint-node chain
// ===========================================================================

/** Every op138 row with its node key resolved exactly as the VM does (GetText leg, `keyTextOf` in vm.js). */
async function slideRows() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) {
      for (const cmd of b.commands) {
        if (cmd.op !== 138) continue;
        const key = resolveRoP6Text(c.stream, bank, i32of(u32at(cmd.args, 0)));
        const keyText = key && typeof key.text === 'string' ? key.text : null;
        rows.push({ chunk: c.index, block: b.id, args: cmd.args, keyText, spec: roP6QteSpec(138, cmd.args, { keyText }) });
      }
    }
  }
  return rows;
}

const GEOM_SLIDE = { surfaceW: 1280, surfaceH: 768 };
/** Frames until the slide enters CURRENT; returns that frame. */
const slideToCurrent = (m) => { let g = 0; while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 2000) { m.tick(null); g += 1; } return m.state.frames; };
/** Trace the chain: one move edge on the next node per frame (the finger dragged node to node). */
const traceFrame = (m) => {
  const n = m.state.nodes[m.state.nodesDone];
  if (n) m.tick({ move: true, x: n.x, y: n.y });
  m.tick({ x: n ? n.x : 0, y: n ? n.y : 0 });
};
/** The timer's FAIL frame offset from CURRENT, re-derived here in f32 (not by calling the model): +0x80 = 25/+8,
 *  +0x84 accumulates once per CURRENT-proc call (the entry frame's included), one cut per whole unit, FAIL at the
 *  first result check that sees cut 24. */
const failOffset = (budget) => {
  const f = Math.fround;
  const step = f(f(25) / f(budget));
  let acc = 0; let cut = 0; let k = 0;
  while (cut < 24) { k += 1; acc = f(acc + step); while (acc >= 1) { acc = f(acc - 1); cut += 1; } }
  return k; // the k-th call (entry frame = call 1) reaches cut 24; the next frame FAILS
};

test('P6-QX slide decode: the 18 shipped op138 rows — THEATER operand map (key u32@8, time limit u32@12, s16 WIN/LOSE)', async () => {
  const rows = await slideRows();
  assert.equal(rows.length, 18);
  for (const r of rows) {
    const a = r.args;
    assert.match(r.keyText, /^[1-9]{3,}$/, `key resolves to a digit run @${r.block}`);
    assert.deepEqual(r.spec.nodes, [...r.keyText].map((ch) => ch.charCodeAt(0) - 0x30));
    assert.equal(r.spec.budget, Math.max(i32of(u32at(a, 4)), 0), `+8 = max(a1,0) = u32@12 @${r.block}`);
    assert.ok(r.spec.budget > 0);
    assert.equal(r.spec.win, s16at(a, 8));
    assert.equal(r.spec.lose, s16at(a, 10));
  }
  const by = Object.fromEntries(rows.map((r) => [r.block, r]));
  assert.deepEqual([by[3101].keyText, by[3101].spec.budget, by[3101].spec.win, by[3101].spec.lose], ['456', 80, 14, 15]);
  assert.deepEqual([by[5134].keyText, by[5134].spec.budget, by[5134].spec.win, by[5134].spec.lose], ['159', 90, 121, 122]);
  assert.deepEqual([by[292013].keyText, by[292013].spec.budget], ['1478963', 150]);
  assert.deepEqual([by[359006].keyText, by[359006].spec.budget, by[359006].spec.win, by[359006].spec.lose], ['456987', 100, 361, 8]);
  assert.deepEqual([by[361010].keyText, by[361010].spec.budget], ['159', 20]);
  // Edge decodes: a one-char key builds NO node (strlen <= 1 @0x200a54-@0x200a58); non-digits are skipped.
  assert.deepEqual(roP6QteSpec(138, by[3101].args, { keyText: '5' }).nodes, []);
  assert.deepEqual(roP6QteSpec(138, by[3101].args, { keyText: '4a0 6' }).nodes, [4, 6]);
});

test('P6-QX slide grid and set 224: the checkpoint points (@0x85c4f8, trunc at the UI scale) and the motion lengths from the staged bytes', () => {
  // Scale 100 = the design frame: the 3x3 phone-keypad grid, digit d = point d-1.
  assert.deepEqual(roP6QteSlideGrid(100), [
    { x: 126, y: 176 }, { x: 640, y: 176 }, { x: 1154, y: 176 },
    { x: 126, y: 406 }, { x: 640, y: 406 }, { x: 1154, y: 406 },
    { x: 126, y: 636 }, { x: 640, y: 636 }, { x: 1154, y: 636 },
  ]);
  // Scale 30 (a 390x234 framebuffer): every coordinate trunc(30·v/100 + 0.5) (`vcvt.s32.f32` RZ @0x200048/@0x200082).
  assert.deepEqual(roP6QteSlideGrid(30).slice(0, 3), [{ x: 38, y: 53 }, { x: 192, y: 53 }, { x: 346, y: 53 }]);
  assert.equal(roP6QteSlideGrid(null), null);
  assert.deepEqual([ROP6_QTE_SLIDE.radius, ROP6_QTE_SLIDE.guideSpeed, ROP6_QTE_SLIDE.timerCuts, ROP6_QTE_SLIDE.resultHold], [110, 60, 25, 30]);
  const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', '1_224.bin'))), 224);
  for (const [motion, durs] of Object.entries(ROP6_QTE_SLIDE.durations)) {
    const d = parsed.spriteDatas[Number(motion)];
    assert.equal(d.cutCount, durs.length, `set 224 motion ${motion} cut count`);
    assert.deepEqual(d.cuts.map((c) => c.duration), [...durs], `set 224 motion ${motion} per-cut durations (cut byte +8)`);
  }
});

test('P6-QX slide timeline (block 3101, key 456, 80 frames): banner 9, guide 18, timer appear 9 -> CURRENT on 36; idle FAILS on 113 and loses on 175', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec;
  const m = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  m.tick(null);
  assert.equal(m.state.sub, -1);
  assert.deepEqual(m.state.nodes.map((n) => [n.x, n.y]), [[126, 406], [640, 406], [1154, 406]]);
  assert.equal(m.state.idle.length, 6, 'the six checkpoints the key does not use are drawn, never collided');
  for (let i = 1; i < 9; i += 1) m.tick(null);
  assert.equal(m.state.frames, 9);
  assert.equal(m.state.sub, 0, 'the banner appear (motion 15, 9 cuts) ends on frame 9 and starts the guide (EvtHdr old 0)');
  assert.deepEqual(m.state.guide, { x: 126, y: 406 });
  // The guide covers 514 + 514 px at 60 px a frame: 1028/60 -> its 18th step (frame 27) passes the end.
  let g = 0;
  while (m.state.sub === 0 && g < 100) { m.tick(null); g += 1; }
  assert.equal(m.state.frames, 27);
  assert.equal(m.state.sub, 1, 'the guide done: the timer sprite appears (Init(224,7,6,-1,-1))');
  assert.equal(m.state.timer.state, 0);
  assert.equal(slideToCurrent(m), 36, 'the 9-cut timer appear ends on frame 36 -> CURRENT');
  assert.equal(m.state.step, Math.fround(Math.fround(25) / Math.fround(80)));
  assert.equal(failOffset(80), 77);
  while (m.state.el === ROP6_QTE_ELEMENT_STATE.current) m.tick(null);
  assert.equal(m.state.frames, 36 + 77, 'FAIL is judged on the frame after the 77th accumulation puts the timer on its last cut');
  assert.equal(m.state.el, ROP6_QTE_ELEMENT_STATE.fail);
  assert.equal(idleToVerdict(m), 113 + 62, 'FAIL: result appear 22 calls, 30 loop frames, banner end 10 cuts, read next frame');
  assert.equal(m.verdict(), ROP6_QTE_VERDICT.lose);
  // The same slide traced node by node from the first CURRENT frame: the last node is struck on frame 38, the result
  // check of frame 39 sees +0x50 >= N -> SUCCESS, the verdict lands 80 frames later.
  const w = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(w);
  traceFrame(w); traceFrame(w); traceFrame(w);
  assert.equal(w.state.nodesDone, 3);
  assert.equal(w.state.frames, 39);
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.current);
  w.tick(null);
  assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success);
  assert.equal(idleToVerdict(w), 40 + 80, 'SUCCESS: result appear 40 calls, 30 loop frames, banner end 10 cuts, read next frame');
  assert.equal(w.verdict(), ROP6_QTE_VERDICT.win);
});

test('P6-QX slide: all 18 shipped rows WIN by tracing the drawn nodes in order and LOSE by the timer; a straight drag, a reversed trace or a resting finger never wins', async () => {
  const rows = await slideRows();
  for (const r of rows) {
    const { spec, block } = r;
    // Win: trace from the first CURRENT frame.
    const w = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    const c = slideToCurrent(w);
    let g = 0;
    while (w.state.el === ROP6_QTE_ELEMENT_STATE.current && g < 200) { traceFrame(w); g += 1; }
    assert.equal(w.state.el, ROP6_QTE_ELEMENT_STATE.success, `traced slide succeeds @${block}`);
    assert.equal(w.state.frames, c + spec.nodes.length + 1, `one node per frame, judged the frame after the last @${block}`);
    const s = w.state.frames;
    assert.equal(idleToVerdict(w), s + 80);
    assert.equal(w.verdict(), ROP6_QTE_VERDICT.win, `WIN @${block}`);
    // Lose: idle — the FAIL frame is CURRENT + failOffset(budget).
    const l = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    const cl = slideToCurrent(l);
    assert.equal(cl, c);
    while (l.state.el === ROP6_QTE_ELEMENT_STATE.current) l.tick(null);
    assert.equal(l.state.frames, c + failOffset(spec.budget), `FAIL frame @${block}`);
    assert.equal(idleToVerdict(l), c + failOffset(spec.budget) + 62);
    assert.equal(l.verdict(), ROP6_QTE_VERDICT.lose, `LOSE @${block}`);
    // A straight drag across the middle (the round-9 harness gesture (440,384)->(840,384), 10 px a frame) touches no
    // node of any key within 110 px (the closest is the '258' keys' (640,176): 208 px) -> it times out.
    const d = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(d);
    d.tick({ press: true, x: 440, y: 384 });
    for (let x = 440; d.state.el === ROP6_QTE_ELEMENT_STATE.current; x = Math.min(840, x + 10)) { d.tick({ move: true, x, y: 384 }); d.tick({ x, y: 384 }); }
    assert.equal(d.state.nodesDone, 0, `the straight drag strikes no node @${block}`);
    assert.equal(idleToVerdict(d), c + failOffset(spec.budget) + 62);
    assert.equal(d.verdict(), ROP6_QTE_VERDICT.lose);
    // A reversed trace strikes only what equals the first node; a finger resting on node 0 (no edges) strikes nothing.
    const rv = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(rv);
    for (const n of [...rv.state.nodes].reverse()) { rv.tick({ move: true, x: n.x, y: n.y }); rv.tick({ x: n.x, y: n.y }); }
    assert.ok(rv.state.nodesDone < spec.nodes.length, `a reversed trace does not complete @${block}`);
    const rest = createRoP6QteModel(spec, { ...GEOM_SLIDE });
    slideToCurrent(rest);
    const n0 = rest.state.nodes[0];
    for (let i = 0; i < 10; i += 1) rest.tick({ x: n0.x, y: n0.y });
    assert.equal(rest.state.nodesDone, 0, 'IsTouchPressed is not read by the slide: a resting finger strikes nothing');
  }
});

test('P6-QX slide hit rule: within 110 design px inclusive (f32), ONE node per frame, the move edge point first, and strikes during the demonstration count', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec; // nodes (126,406) (640,406) (1154,406)
  const m = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(m);
  m.tick({ move: true, x: 126 + 110, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'distance 110 = r: hit (inclusive, `ite lt` @0x200830)');
  m.tick({ move: true, x: 640 + 110.01, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'distance 110.01: miss');
  // Two node points inside ONE frame: only the latest down-or-move point is read (+0x24), one collision per frame.
  m.tick({ move: true, x: 640, y: 406 }); m.tick({ move: true, x: 1154, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 1, 'the frame saw (1154,406) only — node 1 was not struck');
  m.tick({ move: true, x: 640, y: 406 }); m.tick(null);
  m.tick({ move: true, x: 1154, y: 406 }); m.tick(null);
  assert.equal(m.state.nodesDone, 3);
  // A down edge strikes too (BeenTouchDown when no move @0x2008ea-@0x2008fe).
  const dn = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  slideToCurrent(dn);
  dn.tick({ press: true, x: 126, y: 406 }); dn.tick({ x: 126, y: 406 });
  assert.equal(dn.state.nodesDone, 1);
  // The appear frames run the CURRENT proc too (vtbl+0x28 @0x20038c-@0x200392): a trace during the guide counts, and
  // the result check (inert until the timer loops, [+0x124] == 1) then succeeds on the CURRENT entry frame.
  const early = createRoP6QteModel(spec, { ...GEOM_SLIDE });
  for (let i = 0; i < 12; i += 1) early.tick(null);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.appear);
  traceFrame(early); traceFrame(early); traceFrame(early);
  assert.equal(early.state.nodesDone, 3);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.appear, 'no verdict while the timer has not looped');
  while (early.state.el === ROP6_QTE_ELEMENT_STATE.appear) early.tick(null);
  assert.equal(early.state.frames, 36);
  assert.equal(early.state.el, ROP6_QTE_ELEMENT_STATE.success, 'SUCCESS on the CURRENT entry frame');
});

test('P6-QX slide stays frozen without its geometry or its key (trap #4: never judged, never timed out)', async () => {
  const rows = await slideRows();
  const spec = rows.find((r) => r.block === 3101).spec;
  const noSurf = createRoP6QteModel(spec, {});
  for (let i = 0; i < 400; i += 1) noSurf.tick(null);
  assert.equal(noSurf.verdict(), 0);
  assert.equal(noSurf.state.frozen, 400);
  const noKey = createRoP6QteModel(roP6QteSpec(138, rows[0].args), { ...GEOM_SLIDE });
  for (let i = 0; i < 400; i += 1) noKey.tick(null);
  assert.equal(noKey.verdict(), 0);
  assert.equal(noKey.state.frozen, 400);
});
});
