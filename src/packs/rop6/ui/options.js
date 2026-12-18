// RoP6 (grey-city 2) Option screen (gap G7): form 22 OptionMenu — BGM / effect /
// voice volumes, game options (vibration, push, screen), and exit to main menu.
//
// NATIVE GROUND (main binary libmyst2.original.4a6c17d3.arm32, THUMB):
// - Form 22 blob public/assets6/blobs/gameui.png/1_21.bin (196 controls, 133
//   registered); member binds are blob-ordered (+0xa4 = m_pnlBGSpriteArea,
//   proven by the first bind's string at 0x7ab3ac via literal @0x127fa0).
// - Tabs 0..3 = game/sound/network/account: tab structs at this+0x2c8+0x30*i
//   carry titles from SET_07 [+0xb4/+0xbc/+0xb8/+0xc0] (@0x17c44c/@0x17c4ac/
//   @0x17c50c/@0x17c56c); touch panels m_pnlTouch_TabBtn0..3 get [+0x30] =
//   0/1/2/3 (@0x17c24e/@0x17c2e0/@0x17c368/@0x17c3f2, fp=3 @0x17c1aa; the
//   @0x17c230/2ca/352/3da twins store the same values on the button els).
//   OnTouchEvt_TabBtn @0x17af99 requires CheckAreaTouchTypeState == 3 (tap
//   release: bl @0x17afe0, cmp #3 @0x17afe4) and plays option_menu_tab_btn
//   via PlayUISoundFx @0x13e0d8 (@0x17b00c; name bytes @0x7b1c9c).
// - Game rows at this+0x3a0+0x2c*i, sound rows at this+0x424+0x2c*i (mla + add
//   @0x17a6b0-6b4 / @0x17a912+@0x17a91e): +0x14 title string, +0x18/+0x1c/+0x20
//   the label vector (begin/end/cap), +0x24 value, +0x28 snapshot. Steps =
//   (end-begin)/4 (asr #2 @0x17a722 / @0x17aa06).
// - Sound L @0x17a8ed: value-1, wrap to (max-min)/4-1 when < 0; R @0x17a9d2:
//   value+1, wrap to 0 (stale r3 == [0x56f] == 0, itt hs @0x17a9f6-9fe) when
//   >= (max-min)/4. Volume = value*10 then sxtb: L x10 @0x17a934-938, sxtb
//   @0x17a93e (NO uxtb on this leg); R uxtb @0x17aa02, x10 @0x17aa04-08, uxtb
//   @0x17aa0a, sxtb @0x17aa10. Labels: 11 per row — SET_07[+0xf4] "OFF" for 0
//   (@0x17cbfc) then sprintf(buf, "%d", 1..10) (@0x17cc5c-68 via sprintf PLT
//   @0x10e1e8; format = "%d" @0x7b1ce8, direct pc-relative sl @0x17c9a8/
//   @0x17c9b0 — no other sl write reaches @0x17cc62). Seed =
//   clamp(trunc(s8(vol)/10), 0, 10) (@0x17cd02-0x17cdba, /10 via 0x66666667
//   smull @0x17cd1e row 0 / @0x17cd5e row 1).
// - Game L @0x17a689 / R @0x17a7bd: same cycle over 2 labels. Row 0 writes
//   (value==1)?1:0 to GS+0x329da vib (@0x17a6fc-706, plain boolean — the
//   rsbs/adc idiom with NO remap after it); row 1 the same to GS+0x329db push
//   (@0x17a716-72c) plus StartNetwork(3, push) @0x17a7a6 (NetCB_PushOnOff
//   @0x179085 is a 2-byte stub: the send has no local effect); row 2 calls
//   cGameManager::GetInstance @0x13eef4 then ChangeScreenRate @0x13f5a4 (arms
//   cGameManager+0xc=1/+0xd=10; the frame loop @0x13f3c2-0x13f3ea counts down
//   and toggles fullview via SetFullView(fullview^1) @0x13f3e2). Row values
//   seed from the bytes raw (ldrb vib @0x17c822, push @0x17c8ea, fullview
//   @0x17c9b6).
// - Row titles (OnConstruct stores): game 진동/게임알림/화면표시
//   (SET_07 +0xc4/+0xd0/+0xdc → +0x3b4/+0x3e0/+0x40c); sound 배경음크기/
//   효과음크기/음성크기 (+0xe8/+0xec/+0xf0 → +0x438/+0x464/+0x490). Game
//   labels: [없음, 있음] / [수신거부, 수신] / ["5:3 …", 화면맞춤]
//   (+0xc8/+0xcc, +0xd4/+0xd8, +0xe0/+0xe4 — vector pushes @0x17c7a6/0x17c7f4
//   etc.). Seeds write value AND snapshot.
// - Game List3 (blob List3_* @2380..2968) is DEAD: its touch panels ARE
//   membered (+0x160/+0x164 via base lookups bl @0x127b02/@0x127b34 — the old
//   "no member" leg was wrong) but the derived OnConstruct never loads those
//   members (complete immediate-offset census; zero computed member access),
//   so no SetEventHandler and no [+0x30] store reach them (35 exact #0x94
//   loads + 32 exact #0x30 stores in derived OnConstruct @0x17c190+4756 —
//   AV39 C1; the 8 tab [+0x30]=0/1/2/3 index stores are not handler slots —
//   none List3) — a List3 tap dispatches to nothing, and the L/R row guard
//   (cmp r5,#2 / bhi @0x17a90c-0x17a90e) is unreachable.
//   Base member lookups = 133 = regCount (the old "110" was a miscount).
// - __SaveOptionData @0x17a3b0: compares the 6 row values to snapshots; any
//   difference → GameUtilSave::Save(3,-1,-1) (b.w @0x17a402). Exactly 2
//   callers (xref): PopupCB_ExitToMainMenu @0x17a412 and __Disappear @0x17a44c.
//   L/R presses NEVER save (they only write GS bytes + apply to the engine).
// - MainMenuBtn @0x179661 (76 B): gates + confirm popup (text SET_07[+0x120])
//   via ShowPopup_OnlyText @0x18f980; YES → PopupCB_ExitToMainMenu @0x17a40d:
//   save + cUiEngineController->CloseUI @0x1b3558 (vtbl+0x14 @0x17a41c-22 via
//   gp_uiEngineInstance @0x93cf8c; form teardown, subsumed by the port's
//   close) + Pop(1,-1) @0x1476f4 + Push(3,1,0) @0x1476d0 (the main menu).
// - CancelBtn @0x17a581 (sole handler + one stub @0x10ff7d): cbnz [0x2bc] →
//   return @0x17a586, so INERT in-game ([0x2bc]!=0) and __Disappear standalone
//   (@0x17a59a, save-if-dirty). OnSpriteEnd_CloseCheck @0x17a5d4 shares the
//   polarity (cbnz @0x17a5da). BackButton @0x17a5ac → __Disappear in BOTH
//   modes (the in-game close path without exiting).
// - DefaultBtn @0x17a605: tab 0 → confirm SET_07[+0x118] → PopupCB_DefaultInGame
//   @0x1795e5 (SetOptDefVal(0): vib=1 + SetFullView(1), re-seed game values);
//   tab 1 → confirm [+0x11c] → PopupCB_DefaultSound @0x1796ad (SetOptDefVal(1):
//   volumes 50/60/100 via the trio, re-seed sound values); tabs 2/3 → no-op.
// - Visibility (__ShowCommonUI @0x17b020; in-game = [0x2bc]!=0, proven by
//   CreateEbb storing r0 there @0x17b91e/@0x17b950): __Init @0x17a364 shows
//   Cancel iff [0x2bc]==0 (@0x17a396-3a4) and hides it + xls-gates MainMenuBtn
//   iff !=0 (@0x17a372-392). Game/sound tabs standalone → Center + Cancel
//   (Default/MainMenu/Collabo hidden @0x17b03c-98); in-game → DefaultBtn(left)
//   +MainMenuBtn (@0x17b0e6 leg), Cancel hidden+inert. Network/account tabs →
//   the hide leg (@0x17b09c: r2==0 tails @0x17b1fa/@0x17b708): everything
//   hidden except Cancel (never in any Show list — visible standalone).
//   [P6-C26] THEATER: the in-game leg needs [0x56c]==0 too. OptionMenu::Create
//   stores its 2nd arg in [0x56c] on both legs (strb @T 0x1ccf20 / @T 0x1ccf5c),
//   and the embedded Option gets InGameMenu Create's [0x1bc] (Create(1,[0x1bc])
//   @T 0x1ca3de-e8). __ShowCommonUI @T 0x1cc624 reads [0x2bc] @T 0x1cc62e and
//   [0x56c] @T 0x1cc638-3e: an in-game menu with [0x56c]!=0 takes the
//   standalone-shaped leg @T 0x1cc640-9e (DefaultBtn_Center shown + CS; left
//   DefaultBtn, MainMenuBtn, their twins and Collabo hidden) — `createArg`.
//   OptionMenu::__Init (@T 0x1cb954, O @0x17a364) has NO caller in either
//   build (no branch, GOT, vtable or data reference; .dynsym only), so its
//   MainMenuBtn xls gate never runs — nor its Cancel Show: no other OptionMenu
//   code shows or hides m_sgCancelBtn [0x278] (@6988, authored visible;
//   __Appear/__Disappear only CS it), so the in-game Cancel hide below is an
//   open residual (inert either way: cbnz [0x2bc] @T 0x1cbb72-76).
// - Server shells (refused, never crash): CS → GetFAQUrl @0x14f388 + WebView
//   @0x194318 (@0x179785); Withdraw → DrapOutMenu::Create @0x18ddfc
//   (@0x179294); Account Set/inputs → NetCB_SetAccount @0x179628 lane;
//   CollaboBtn → [0x560] server URL (@0x17929d). Logout has NO handler symbol
//   and NO touch panel in the blob → dead with the row. HelpBtn (@6820,
//   member +0x270): __ShowCommonUI never shows/hides it (only __Appear/
//   __Disappear ChangeState(0)), so its sprite rides the game/sound
//   bottom bar between DefaultBtn_Center and MainMenuBtn; its image is a
//   genuine 1x1 (set 92 data 22, image 10) under a 1x1 touch @7700.

import { PackError } from '../../../platform/primitives/errors.js';
import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';

const fail = (kind, msg, info = {}) => {
  throw new PackError('ROP6_OPTION', `${kind}: ${msg}`, { pack: 'rop6', kind, detail: info, info, props: info });
};

export const ROP6_OPTION_FORM_ID = 22;

/** The 9-byte Opt payload order (SaveOption @0x152f1d writes, LoadOption
 *  @0x153011 reads; bytes 0..3 load-normalized to (b==1)?1:0, fullview p3 via
 *  rsbs/adc @0x153088-96 + SetFullView @0x1530a8). */
export const ROP6_OPTION_BYTE_INDEX = Object.freeze({
  vib: 0, push: 1, rateGate: 2, fullview: 3, bgm: 4, eff: 5, voice: 6, span0: 7, span1: 8,
});

/** Native GameSwitch addresses of the 9 payload bytes (movw #0x29dx + movt
 *  #3 = 0x000329dx — see the audio.js ROP6_OPTION_VOLUME_ADDR note). */
export const ROP6_OPTION_BYTE_ADDR = Object.freeze({
  vib: 0x329da, push: 0x329db, rateGate: 0x329dd, fullview: 0x329dc,
  bgm: 0x329de, eff: 0x329df, voice: 0x329e0, span: 0x329d8,
});

/** Tabs: index, struct title cell, touch rect. Titles live IN the tab structs
 *  (struct+0x1c @0x17c456/@0x17c4b6/@0x17c516/@0x17c576); rects are the
 *  m_pnlTouch_TabBtn0..3 blob rects (@7508/@7540/@7572/@7604 in 1_21.bin). */
export const ROP6_OPTION_TABS = Object.freeze([
  Object.freeze({ index: 0, key: 'game', titleCell: 0xb4, rect: Object.freeze({ x: 194, y: 0, w: 192, h: 87 }), blob: 7508 }),
  Object.freeze({ index: 1, key: 'sound', titleCell: 0xbc, rect: Object.freeze({ x: 386, y: 0, w: 192, h: 87 }), blob: 7540 }),
  Object.freeze({ index: 2, key: 'network', titleCell: 0xb8, rect: Object.freeze({ x: 578, y: 0, w: 192, h: 87 }), blob: 7572 }),
  Object.freeze({ index: 3, key: 'account', titleCell: 0xc0, rect: Object.freeze({ x: 771, y: 0, w: 192, h: 87 }), blob: 7604 }),
]);

/** Tab title text areas (m_pnlTabBtnN_TextArea @408/@660/@912/@1164). */
export const ROP6_OPTION_TAB_TEXT = Object.freeze([
  Object.freeze({ x: 214, y: 23, w: 155, h: 35, blob: 408 }),
  Object.freeze({ x: 407, y: 23, w: 155, h: 35, blob: 660 }),
  Object.freeze({ x: 599, y: 23, w: 155, h: 35, blob: 912 }),
  Object.freeze({ x: 791, y: 23, w: 155, h: 35, blob: 1164 }),
]);

const gameRow = ({ row, titleCell, labelCells, title, center, centerBg, touchL, touchR, blobs }) => Object.freeze({
  row, titleCell, labelCells: Object.freeze(labelCells), count: 2,
  title: Object.freeze(title), center: Object.freeze(center), centerBg: Object.freeze(centerBg),
  touchL: Object.freeze(touchL), touchR: Object.freeze(touchR), blobs: Object.freeze(blobs),
});

/** Game rows: touch panels (283x74 @2744..2904), titles (@1432/@1748/@2064),
 *  center texts (@1632/@1948/@2264), center art (@1584/@1900/@2216). */
export const ROP6_OPTION_GAME_ROWS = Object.freeze([
  gameRow({
    row: 0, titleCell: 0xc4, labelCells: [0xc8, 0xcc],
    title: { x: 204, y: 252, w: 249, h: 45 }, center: { x: 573, y: 253, w: 434, h: 45 }, centerBg: { x: 555, y: 236, w: 472, h: 80 },
    touchL: { x: 481, y: 238, w: 283, h: 74 }, touchR: { x: 817, y: 238, w: 283, h: 74 },
    blobs: { title: 1432, center: 1632, touchL: 2744, touchR: 2776 },
  }),
  gameRow({
    row: 1, titleCell: 0xd0, labelCells: [0xd4, 0xd8],
    title: { x: 204, y: 349, w: 249, h: 45 }, center: { x: 573, y: 350, w: 434, h: 45 }, centerBg: { x: 555, y: 333, w: 472, h: 80 },
    touchL: { x: 481, y: 335, w: 283, h: 74 }, touchR: { x: 817, y: 335, w: 283, h: 74 },
    blobs: { title: 1748, center: 1948, touchL: 2808, touchR: 2840 },
  }),
  gameRow({
    row: 2, titleCell: 0xdc, labelCells: [0xe0, 0xe4],
    title: { x: 204, y: 447, w: 249, h: 45 }, center: { x: 573, y: 448, w: 434, h: 45 }, centerBg: { x: 555, y: 431, w: 472, h: 80 },
    touchL: { x: 481, y: 433, w: 283, h: 74 }, touchR: { x: 817, y: 433, w: 283, h: 74 },
    blobs: { title: 2064, center: 2264, touchL: 2872, touchR: 2904 },
  }),
]);

const soundRow = ({ row, titleCell, title, center, centerBg, touchL, touchR, blobs }) => Object.freeze({
  row, titleCell, count: 11,
  title: Object.freeze(title), center: Object.freeze(center), centerBg: Object.freeze(centerBg),
  touchL: Object.freeze(touchL), touchR: Object.freeze(touchR), blobs: Object.freeze(blobs),
});

/** Sound rows: touch panels (@4836..4996), titles (@3844/@4160/@4476),
 *  center texts (@4044/@4360/@4676), center art (@3996/@4312/@4628). */
export const ROP6_OPTION_SOUND_ROWS = Object.freeze([
  soundRow({
    row: 0, titleCell: 0xe8,
    title: { x: 204, y: 251, w: 249, h: 45 }, center: { x: 573, y: 252, w: 434, h: 45 }, centerBg: { x: 555, y: 235, w: 472, h: 80 },
    touchL: { x: 481, y: 238, w: 283, h: 74 }, touchR: { x: 817, y: 238, w: 283, h: 74 },
    blobs: { title: 3844, center: 4044, touchL: 4836, touchR: 4868 },
  }),
  soundRow({
    row: 1, titleCell: 0xec,
    title: { x: 204, y: 348, w: 249, h: 45 }, center: { x: 573, y: 349, w: 434, h: 45 }, centerBg: { x: 555, y: 332, w: 472, h: 80 },
    touchL: { x: 481, y: 335, w: 283, h: 74 }, touchR: { x: 817, y: 335, w: 283, h: 74 },
    blobs: { title: 4160, center: 4360, touchL: 4900, touchR: 4932 },
  }),
  soundRow({
    row: 2, titleCell: 0xf0,
    title: { x: 204, y: 446, w: 249, h: 45 }, center: { x: 573, y: 447, w: 434, h: 45 }, centerBg: { x: 555, y: 430, w: 472, h: 80 },
    touchL: { x: 481, y: 433, w: 283, h: 74 }, touchR: { x: 817, y: 433, w: 283, h: 74 },
    blobs: { title: 4476, center: 4676, touchL: 4964, touchR: 4996 },
  }),
]);

/** Account title panels (m_pnlAccount_{ID,Mail,PW,PWRe}_Title @5092/@5324/@5604/
 *  @5884): each carries [+0x30] = field index (@0x17cde6/@0x17ce40/@0x17ce82/
 *  @0x17cec2) and draws accountTitle[i] via OnDraw_AccountOption_Title @0x17adb5
 *  (rows this+0x4a8+0x2c*i, title at row+0x14 @0x17ae0c). The CenterText echoes
 *  (@0x17ae25) draw runtime input strings — the port paints titles only. */
export const ROP6_OPTION_ACCOUNT_TITLES = Object.freeze([
  Object.freeze({ x: 190, y: 119, w: 301, h: 45, blob: 5092 }),
  Object.freeze({ x: 190, y: 198, w: 301, h: 45, blob: 5324 }),
  Object.freeze({ x: 190, y: 277, w: 301, h: 45, blob: 5604 }),
  Object.freeze({ x: 190, y: 358, w: 301, h: 45, blob: 5884 }),
]);

/** Bottom-bar + misc touch rects (blob offsets in 1_21.bin). */
export const ROP6_OPTION_BUTTONS = Object.freeze({
  defaultBtn: Object.freeze({ x: 406, y: 655, w: 281, h: 88, blob: 7636 }),
  defaultCenter: Object.freeze({ x: 552, y: 655, w: 281, h: 88, blob: 7668 }),
  mainMenu: Object.freeze({ x: 711, y: 655, w: 281, h: 88, blob: 7732 }),
  cancel: Object.freeze({ x: -3, y: 0, w: 135, h: 106, blob: 7764 }),
  collabo: Object.freeze({ x: 0, y: 0, w: 243, h: 118, blob: 7796 }),
  cs: Object.freeze({ x: 536, y: 274, w: 309, h: 98, blob: 3604 }),
  withdraw: Object.freeze({ x: 536, y: 372, w: 309, h: 97, blob: 3636 }),
  userIdCopy: Object.freeze({ x: 970, y: 488, w: 136, h: 84, blob: 3668 }),
  accountIdCopy: Object.freeze({ x: 498, y: 106, w: 601, h: 72, blob: 6456 }),
  accountMail: Object.freeze({ x: 498, y: 182, w: 601, h: 77, blob: 6488 }),
  accountPw: Object.freeze({ x: 498, y: 262, w: 601, h: 76, blob: 6520 }),
  accountPwRe: Object.freeze({ x: 498, y: 342, w: 601, h: 74, blob: 6552 }),
  accountSet: Object.freeze({ x: 526, y: 436, w: 336, h: 88, blob: 6584 }),
});

/** SET_07 cell offsets for every string the screen shows (see the romanized
 *  map in CE-options.md; resolved at runtime via getRoP6Text). */
export const ROP6_OPTION_STRING_CELLS = Object.freeze({
  volumeDefault: Object.freeze([0x18, 0x1c, 0x20]),
  accountTitle: Object.freeze([0xf8, 0xfc, 0x100, 0x104]),
  soundZero: 0xf4,
  defaultGame: 0x118,
  defaultSound: 0x11c,
  exit: 0x120,
});

/** Per-L/R-press sample: PlayUISoundFxForOption @0x13e188 looks the row name
 *  up via GetUISndData @0x192390 (SET_03 rows 60/62/64, s16@+4 = sound id),
 *  stops FX slot 2, mixes with the row's NEW option volume, and plays. */
export const ROP6_OPTION_SAMPLES = Object.freeze([
  Object.freeze({ bus: 0, row: 0, name: 'option_menu_sound_bgm_sample', set03: 60, id: 446, file: 's446.mp3', nameAddr: 0x7b1c40 }),
  Object.freeze({ bus: 1, row: 1, name: 'option_menu_sound_se_sample', set03: 62, id: 450, file: 's450.mp3', nameAddr: 0x7b1c60 }),
  Object.freeze({ bus: 2, row: 2, name: 'option_menu_sound_voice_sample', set03: 64, id: 6240, file: 'rc049515411.mp3', nameAddr: 0x7b1c7c }),
]);

export const ROP6_OPTION_TAB_SOUND = 'option_menu_tab_btn'; // @0x7b1c9c via PlayUISoundFx @0x13e0d8

/** Refused by name (each returns an option-refused intent, never throws).
 *  [P6-C26] the two bottom-bar visibility entries are retired: the [0x56c]
 *  leg is modelled (`createArg`, see the header) and OptionMenu::__Init,
 *  the cited xls gate, has no caller. */
export const ROP6_OPTION_REFUSALS = Object.freeze([
  Object.freeze({ name: 'option-push-report', cite: 'game row 1 StartNetwork(3) @0x17a7a6; NetCB_PushOnOff @0x179085 is a 2-byte stub — offline no-op is behavior-identical' }),
  Object.freeze({ name: 'option-cs-webview', cite: 'GetFAQUrl @0x14f388 + WebView @0x194318 (@0x179785) — server URL' }),
  Object.freeze({ name: 'option-withdraw-form', cite: 'DrapOutMenu::Create @0x18ddfc (@0x179294) — out-of-scope form' }),
  Object.freeze({ name: 'option-account-server', cite: 'account Set/inputs → NetCB_SetAccount @0x179628 lane' }),
  Object.freeze({ name: 'option-collabo-url', cite: '[0x560] server URL (@0x17929d)' }),
]);

const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Seed rule for the three sound rows: clamp(trunc(s8(vol)/10), 0, 10)
 *  (@0x17cd02-0x17cdba; s8 via ldrsb @0x17cd08, /10 via smull @0x17cd54). */
export function rop6OptionSeedSoundValue(vol) {
  const s = (vol << 24) >> 24;
  const q = Math.trunc(s / 10);
  if (q <= 0) return 0; // blt in ARM has no -0: trunc(-0.x) == 0 seeds 0
  if (q > 10) return 10;
  return q;
}

/** L/R cycle: step then wrap (sound L @0x17a8ed / R @0x17a9d2, game L
 *  @0x17a689 / R @0x17a7bd). No clamping — only the wrap. */
export function rop6OptionCycleValue(value, count, dir) {
  if (dir === 'L') {
    const v = value - 1;
    return v < 0 ? count - 1 : v;
  }
  const v = value + 1;
  return v >= count ? 0 : v;
}

/** Sound volume from a row value: (value*10) truncated to u8 then signed
 *  (uxtb/sxtb @0x17a91e-2e). Values 0..10 give 0..100 step 10. */
export function rop6OptionSoundVolume(value) {
  return (((value * 10) & 0xff) << 24) >> 24;
}

const needStrings = (strings) => {
  for (const k of ['tab', 'gameTitle', 'gameLabels', 'soundTitle', 'soundZero', 'accountTitle', 'defaultGame', 'defaultSound', 'exit']) {
    if (strings[k] === undefined) fail('no-strings', `option strings.${k} is required (SET_07 via getRoP6Text)`);
  }
  return strings;
};

const ROP6_OPTION_CENTER_BG_BLOBS = Object.freeze({
  game: Object.freeze([1584, 1900, 2216]),
  sound: Object.freeze([3996, 4312, 4628]),
});

const adjRect = (adj, blob, fallback) => {
  const r = adj.get(blob);
  return r ? Object.freeze({ x: r.x, y: r.y, w: r.w, h: r.h }) : fallback;
};

const adjustOptionRows = (rows, bgBlobs, adj) => Object.freeze(rows.map((r, i) => Object.freeze({
  ...r,
  title: adjRect(adj, r.blobs.title, r.title),
  center: adjRect(adj, r.blobs.center, r.center),
  centerBg: adjRect(adj, bgBlobs[i], r.centerBg),
  touchL: adjRect(adj, r.blobs.touchL, r.touchL),
  touchR: adjRect(adj, r.blobs.touchR, r.touchR),
})));

const staticOptionLayout = () => ({
  tabs: ROP6_OPTION_TABS,
  tabText: ROP6_OPTION_TAB_TEXT,
  gameRows: ROP6_OPTION_GAME_ROWS,
  soundRows: ROP6_OPTION_SOUND_ROWS,
  accountTitles: ROP6_OPTION_ACCOUNT_TITLES,
  buttons: ROP6_OPTION_BUTTONS,
  form: null,
  elements: null,
  adjusted: false,
});

/**
 * Derive Form 22 anchored rects via `rop6AdjustFormTree` / `rop6CloneFormAdjusted`
 * whenever `formBytes` (`1_21.bin`) is supplied. Returns the canonical layout
 * tables matching `ROP6_OPTION_*` plus adjusted `form` and optional `elements`.
 */
export function rop6OptionFormLayout({ form = null, formBytes, infoBytes = null } = {}) {
  if (!formBytes || typeof formBytes.length !== 'number') {
    fail('bad-form-bytes', 'rop6OptionFormLayout needs Form 22 bytes (1_21.bin)');
  }
  const rawForm = form || parseRoP6Form(formBytes, { formIndex: ROP6_OPTION_FORM_ID - 1 });
  const adj = rop6AdjustFormTree(rawForm, formBytes);
  const adjustedForm = rop6CloneFormAdjusted(rawForm, adj);
  const buttons = {};
  for (const [k, b] of Object.entries(ROP6_OPTION_BUTTONS)) {
    buttons[k] = Object.freeze({ ...adjRect(adj, b.blob, b), blob: b.blob });
  }
  return {
    tabs: Object.freeze(ROP6_OPTION_TABS.map((t) => Object.freeze({ ...t, rect: adjRect(adj, t.blob, t.rect) }))),
    tabText: Object.freeze(ROP6_OPTION_TAB_TEXT.map((t) => Object.freeze({ ...adjRect(adj, t.blob, t), blob: t.blob }))),
    gameRows: adjustOptionRows(ROP6_OPTION_GAME_ROWS, ROP6_OPTION_CENTER_BG_BLOBS.game, adj),
    soundRows: adjustOptionRows(ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_CENTER_BG_BLOBS.sound, adj),
    accountTitles: Object.freeze(ROP6_OPTION_ACCOUNT_TITLES.map((t) => Object.freeze({ ...adjRect(adj, t.blob, t), blob: t.blob }))),
    buttons: Object.freeze(buttons),
    form: adjustedForm,
    elements: infoBytes ? rop6UiFormElements(formBytes, infoBytes, adjustedForm) : null,
    adjusted: true,
  };
}

const optionRowTouches = (list, rows, tabKey) => {
  for (const r of rows) {
    list.push({ kind: 'row', tab: tabKey, row: r.row, dir: 'L', rect: r.touchL, blob: r.blobs.touchL });
    list.push({ kind: 'row', tab: tabKey, row: r.row, dir: 'R', rect: r.touchR, blob: r.blobs.touchR });
  }
};

const optionVisibleTouches = (layout, { tab, inGame, ingameBar, centerDefault, canExitToMain, fullviewOn }) => {
  const list = [];
  for (let i = 0; i < 4; i += 1) list.push({ kind: 'tab', tab: i, rect: layout.tabs[i].rect, blob: layout.tabs[i].blob });
  const B = layout.buttons;
  if (tab === 0 || tab === 1) {
    // List2 (game row 2, 화면표시) hides with the server flag (see the
    // __Appear gate in createRoP6OptionScreen): no title/centre/arrows.
    const rows = tab === 0 ? (fullviewOn === false ? layout.gameRows.slice(0, 2) : layout.gameRows) : layout.soundRows;
    optionRowTouches(list, rows, tab === 0 ? 'game' : 'sound');
    if (ingameBar) {
      list.push({ kind: 'default', rect: B.defaultBtn, blob: 7636 });
      if (centerDefault) list.push({ kind: 'default', rect: B.defaultCenter, blob: 7668 });
      if (canExitToMain) list.push({ kind: 'mainmenu', rect: B.mainMenu, blob: 7732 });
    } else {
      list.push({ kind: 'default', rect: B.defaultCenter, blob: 7668 });
    }
  } else if (tab === 2) {
    list.push({ kind: 'refused', name: 'option-cs-webview', rect: B.cs, blob: 3604 });
    list.push({ kind: 'refused', name: 'option-withdraw-form', rect: B.withdraw, blob: 3636 });
    list.push({ kind: 'copy', field: 'network-userid', rect: B.userIdCopy, blob: 3668 });
  } else if (tab === 3) {
    list.push({ kind: 'copy', field: 'account-id', rect: B.accountIdCopy, blob: 6456 });
    list.push({ kind: 'refused', name: 'option-account-server', rect: B.accountMail, blob: 6488 });
    list.push({ kind: 'refused', name: 'option-account-server', rect: B.accountPw, blob: 6520 });
    list.push({ kind: 'refused', name: 'option-account-server', rect: B.accountPwRe, blob: 6552 });
    list.push({ kind: 'refused', name: 'option-account-server', rect: B.accountSet, blob: 6584 });
  }
  if (!inGame) list.push({ kind: 'cancel', rect: B.cancel, blob: 7764 });
  return list;
};

const applyOptionGameRow = (bytes, row, v, I) => {
  if (row === 0) {
    bytes[I.vib] = v === 1 ? 1 : 0; // (value==1)?1:0 @0x17a6fc-706
    return [{ type: 'option-vib', enabled: bytes[I.vib] === 1 }];
  }
  if (row === 1) {
    bytes[I.push] = v === 1 ? 1 : 0; // @0x17a716-72c
    return [
      { type: 'option-push', enabled: bytes[I.push] === 1 },
      { type: 'option-push-report', enabled: bytes[I.push] === 1 },
    ];
  }
  bytes[I.fullview] = v === 1 ? 1 : 0;
  return [{ type: 'option-screen-rate' }];
};

const applyOptionSoundRow = (bytes, row, v, volumesNow, I) => {
  const vol = rop6OptionSoundVolume(v); // value*10, sxtb @0x17a91e-2e
  const slot = [I.bgm, I.eff, I.voice][row];
  bytes[slot] = vol & 0xff; // strb unclamped @0x153100/@0x153144/@0x15319a
  const s = ROP6_OPTION_SAMPLES[row];
  return [
    { type: 'option-volumes', ...volumesNow() },
    { type: 'option-sample', bus: s.bus, row, name: s.name, id: s.id, file: s.file },
  ];
};

// Default legs (PopupCB_DefaultInGame @0x1795e5 / PopupCB_DefaultSound
// @0x1796ad): SetOptDefVal re-seeds the rows, values + snapshot inputs here.
const applyOptionDefaultGame = (bytes, values, I) => {
  bytes[I.vib] = 1;
  bytes[I.fullview] = 1;
  values.game[0] = bytes[I.vib];
  values.game[1] = bytes[I.push];
  values.game[2] = bytes[I.fullview];
  return [{ type: 'option-default-applied', tab: 0, vib: 1, fullview: 1 }, { type: 'option-fullview', fullview: 1 }];
};

const applyOptionDefaultSound = (bytes, values, I, volumesNow) => {
  bytes[I.bgm] = 50;
  bytes[I.eff] = 60;
  bytes[I.voice] = 100;
  values.sound[0] = rop6OptionSeedSoundValue(50);
  values.sound[1] = rop6OptionSeedSoundValue(60);
  values.sound[2] = rop6OptionSeedSoundValue(100);
  return [{ type: 'option-default-applied', tab: 1, ...volumesNow() }, { type: 'option-volumes', ...volumesNow() }];
};

/**
 * The Option screen state machine.
 *
 * @param {object} args
 * @param {'ingame'|'standalone'} args.mode — [0x2bc] (Create r0 @0x17b91e/
 *   @0x17b950: in-game shows MainMenuBtn per the @0x17b0e6 ShowCommonUI leg
 *   and hides Cancel per __Init @0x17a372; standalone shows Cancel @0x17a396).
 * @param {Uint8Array|number[]} args.option9 — the 9-byte Opt payload in
 *   ROP6_OPTION_BYTE_INDEX order (copied; bytes 2/7/8 preserved verbatim).
 * @param {object} args.strings — resolved labels: tab[4], gameTitle[3],
 *   gameLabels[3][2], soundTitle[3], soundZero, accountTitle[4],
 *   defaultGame, defaultSound, exit.
 * @param {number|boolean} [args.createArg=0] — OptionMenu [0x56c], the
 *   InGameMenu Create arg (strb @T 0x1ccf20). In-game, non-zero takes the
 *   standalone-shaped __ShowCommonUI leg (@T 0x1cc638-3e -> @T 0x1cc640):
 *   game/sound tabs show only DefaultBtn_Center — no left DefaultBtn, no
 *   MainMenuBtn. `snapshot().createArg` carries it to the paint lane.
 * @param {boolean} [args.centerDefault=false] — legacy QA override for the
 *   in-game [0x56c]==0 leg (adds the centre default); no device path sets it.
 * @param {boolean} [args.canExitToMain=true] — legacy QA override for the
 *   in-game [0x56c]==0 leg (drops MainMenuBtn); no device path clears it.
 * @param {boolean} [args.fullviewAllowed] — `OptionMenu::__Appear` List2
 *   gate: with `[ServerData+0x2e5] == 0` the five cached List2 controls
 *   get `Show(0)` (@0x17bc54 `ldrb.w [r1,#0x2e5]`; cmp/beq @0x17bc58-5a ->
 *   hide leg @0x17bd94: members +0x404/+0x400/+0x408/+0x3f8/+0x3fc), so
 *   game row 2 (화면표시) draws/taps nothing. `serverFullview` is an
 *   alias. When neither is given the gate follows `loggedIn` (no server
 *   session -> `result_switch` never armed +0x2e5, core/net.js T4), which
 *   keeps legacy callers (logged-in default) on the shown row.
 * @param {boolean} [args.serverFullview] — alias of `fullviewAllowed`.
 * @param {object} [args.form=null] — optional parsed Form 22.
 * @param {Uint8Array} [args.formBytes=null] — optional Form 22 bytes (`1_21.bin`)
 *   to derive runtime rects via `rop6AdjustFormTree` / `rop6CloneFormAdjusted`.
 * @param {Uint8Array} [args.infoBytes=null] — optional `0.bin` for `elements`.
 */
export function createRoP6OptionScreen({
  mode = 'ingame', option9, strings, centerDefault = false, canExitToMain = true, createArg = 0,
  form = null, formBytes = null, infoBytes = null, loggedIn = true,
  fullviewAllowed = undefined, serverFullview = undefined,
} = {}) {
  if (mode !== 'ingame' && mode !== 'standalone') fail('bad-mode', `mode ${mode}`);
  if (!option9 || option9.length !== 9) fail('bad-option9', 'option9 must be 9 bytes in ROP6_OPTION_BYTE_INDEX order');
  const str = needStrings(strings || {});
  const layout = formBytes ? rop6OptionFormLayout({ form, formBytes, infoBytes }) : staticOptionLayout();
  const bytes = Uint8Array.from(option9);
  const I = ROP6_OPTION_BYTE_INDEX;
  const values = {
    game: [bytes[I.vib], bytes[I.push], bytes[I.fullview]],
    sound: [rop6OptionSeedSoundValue(bytes[I.bgm]), rop6OptionSeedSoundValue(bytes[I.eff]), rop6OptionSeedSoundValue(bytes[I.voice])],
  };
  const snap = { game: [...values.game], sound: [...values.sound] };
  const st = { tab: 0, popup: null };
  const inGame = mode === 'ingame';
  const arg56c = createArg ? 1 : 0;
  const ingameBar = inGame && arg56c === 0;
  const accountAllowed = loggedIn !== false;
  // __Appear List2 gate ([ServerData+0x2e5], @0x17bc54-5a): explicit
  // fullviewAllowed/serverFullview wins; otherwise the offline session
  // (loggedIn === false, result_switch never armed) hides List2.
  const fullviewPick = fullviewAllowed !== undefined ? fullviewAllowed
    : serverFullview !== undefined ? serverFullview : null;
  const fullviewOn = fullviewPick === null ? accountAllowed : Boolean(fullviewPick);

  const valueLabel = (tabKey, row) => {
    const v = values[tabKey][row];
    if (tabKey === 'game') {
      const labels = str.gameLabels[row];
      return v >= 0 && v < labels.length ? labels[v] : null;
    }
    if (v < 0 || v > 10) return null;
    return v === 0 ? str.soundZero : String(v);
  };

  const dirty = () => (
    values.game.some((v, i) => v !== snap.game[i])
    || values.sound.some((v, i) => v !== snap.sound[i])
  );

  const visible = () => optionVisibleTouches(layout, { tab: st.tab, inGame, ingameBar, centerDefault, canExitToMain, fullviewOn });
  const volumesNow = () => ({ bgm: (bytes[I.bgm] << 24) >> 24, eff: (bytes[I.eff] << 24) >> 24, voice: (bytes[I.voice] << 24) >> 24 });

  const pressRow = (tabKey, row, dir) => {
    const rows = tabKey === 'game' ? layout.gameRows : layout.soundRows;
    const v = rop6OptionCycleValue(values[tabKey][row], rows[row].count, dir);
    values[tabKey][row] = v;
    const base = { type: 'option-row', tab: tabKey, row, dir, value: v, label: valueLabel(tabKey, row) };
    const extra = tabKey === 'game' ? applyOptionGameRow(bytes, row, v, I) : applyOptionSoundRow(bytes, row, v, volumesNow, I);
    return [base, ...extra];
  };

  const handleHit = (hit) => {
    if (hit.kind === 'tab') {
      if (hit.tab === st.tab) return [];
      if (hit.tab === 3 && !accountAllowed) return [];
      st.tab = hit.tab;
      return [{ type: 'option-tab', tab: hit.tab, key: layout.tabs[hit.tab].key, sound: ROP6_OPTION_TAB_SOUND }];
    }
    if (hit.kind === 'row') return pressRow(hit.tab, hit.row, hit.dir);
    if (hit.kind === 'default') {
      if (st.tab !== 0 && st.tab !== 1) return [];
      const kind = st.tab === 0 ? 'default-game' : 'default-sound';
      const text = st.tab === 0 ? str.defaultGame : str.defaultSound;
      st.popup = { kind, text };
      return [{ type: 'option-popup-open', kind, text }];
    }
    if (hit.kind === 'mainmenu') {
      st.popup = { kind: 'exit-main', text: str.exit };
      return [{ type: 'option-popup-open', kind: 'exit-main', text: str.exit }];
    }
    if (hit.kind === 'cancel') return [{ type: 'option-close', dirty: dirty() }];
    if (hit.kind === 'copy') return [{ type: 'option-copy', field: hit.field }];
    return [{ type: 'option-refused', name: hit.name, blob: hit.blob ?? null }];
  };

  return {
    mode,
    createArg: arg56c,
    layout,
    get tab() { return st.tab; },
    get popup() { return st.popup ? { ...st.popup } : null; },
    dirty,
    bytes: () => Uint8Array.from(bytes),
    visible,
    snapshot() {
      return {
        tab: st.tab,
        mode,
        createArg: arg56c,
        // Account-tab visibility (the tap gate above): the paint lane hides
        // the account tab button + title while logged out, matching the
        // oracle frame where no account login was seeded.
        loggedIn: accountAllowed,
        // List2 (game row 2) visibility from the __Appear server-flag gate
        // (@0x17bc54): the paint lane hides the row's title/centre/arrows.
        fullviewAllowed: fullviewOn,
        serverFullview: fullviewOn,
        // Anchored rects (rop6OptionFormLayout when formBytes were given,
        // static authored tables otherwise): the paint lane reads text
        // anchors from here so centred/right anchors land on the runtime
        // panel edges, not the pre-anchor authored offsets.
        layout,
        game: layout.gameRows.map((r) => ({ row: r.row, value: values.game[r.row], label: valueLabel('game', r.row) })),
        sound: layout.soundRows.map((r) => ({ row: r.row, value: values.sound[r.row], label: valueLabel('sound', r.row) })),
      };
    },
    tap(x, y) {
      if (st.popup) return [];
      const px = Math.trunc(x);
      const py = Math.trunc(y);
      const vis = visible();
      let hit = null;
      for (let i = vis.length - 1; i >= 0; i -= 1) {
        if (inRect(vis[i].rect, px, py)) { hit = vis[i]; break; }
      }
      return hit ? handleHit(hit) : [];
    },
    answerPopup(yes) {
      if (!st.popup) fail('no-popup', 'answerPopup with no popup open');
      const { kind } = st.popup;
      st.popup = null;
      if (!yes) return [{ type: 'option-popup-dismissed', kind }];
      if (kind === 'exit-main') return [{ type: 'option-exit-main', dirty: dirty() }];
      if (kind === 'default-game') return applyOptionDefaultGame(bytes, values, I);
      return applyOptionDefaultSound(bytes, values, I, volumesNow);
    },
    back() {
      return st.popup ? [] : [{ type: 'option-close', dirty: dirty() }];
    },
  };
}
