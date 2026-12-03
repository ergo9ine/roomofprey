/** GAME-PACK 4 (RoP4) title & boot flow — pure shell state machine.
 *
 * Reversal: `.analysis/rop4/spec-scene/titleflow.md` (all addresses below are
 * `libroomofprey4.arm32` file offsets). This module is a NEW, dependency-free
 * state machine over shell frames and title-level menu entries: it takes
 * decoded content in (content.json catalogs, df1882_0 UI scenes, save
 * presence/banks) and emits navigator transitions. It imports NO VM
 * (`vm-rop4.js`/`state4.js` untouched by design — registry wiring deferred).
 *
 * Navigator model (closed catalogue):
 * - `GameImpl::ChangeFrame(frame, sub) @0x97bc8` writes `[_cVar+5] := frame`,
 *   `[_cVar+6] := sub`; `framemgr_proc @0x987a0` dispatches `(frame-1)`:
 *   1 = `BaseFrame::ChangeFrame @0x49a38` (REPLACE with `CreateFrame(sub)`),
 *   2 = `BaseFrame::CallFrame @0x4a728` (PUSH modal), 3 = `ReturnFrame @0x4a138`
 *   (POP, sub ignored), 4 = `TopState @0x49f98` (POP-TO-ROOT, sub ignored),
 *   5 = `SetSecondState @0x49aac` (SIBLING-REPLACE with `CreateFrame(sub)`).
 * - `CreateFrame(sub) @0x97f88` builds frames 0..30 (table `@0x97fb4`).
 *
 * Boot chain: `dynamic_ctor @0x98b50` → (1,1) TitleFrame → splash →
 * (1,0) MenuFrame → entry 0 → (1,10) GameStart → button → (2,11/12) NewLoad
 * → slot → (1,2) GameFrame → scene 0 entry (buy-gate → 48/163).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. No image handling anywhere.
 */
import { getActiveRoP4PatchPolicy } from './patches/policy.js';

/** Frame id → screen. Ctor addresses re-read from the CreateFrame stubs. */
export const ROP4_FRAME_CLASSES = Object.freeze({
  0: { cls: 'MenuFrame', ctor: '0xac710', uiScene: '12_MAIN' },
  1: { cls: 'TitleFrame', ctor: '0xce40c', uiScene: '25_TITLE' },
  2: { cls: 'GameFrame', ctor: '0x9784c', uiScene: '0_COMMON' },
  3: { cls: 'Inventory', ctor: '0xa39b4', uiScene: '3_INVENTORY' },
  4: { cls: 'CharMenu', ctor: '0x50fdc', uiScene: '4_COLLEC_PRO01' },
  5: { cls: 'ProfileBase', ctor: '0xc4874', uiScene: '5_COLLEC_PRO02' },
  6: { cls: 'CollectDetail', ctor: '0x54e88', uiScene: '6_COLLEC_DTAIL' },
  7: { cls: 'Keyword', ctor: '0xa6f70', uiScene: '7_COLLEC_KEY' },
  8: { cls: 'ColEnd', ctor: '0xd511c', uiScene: '8_COLLEC_END', note: 'ending gallery' },
  9: { cls: 'Mission', ctor: '0x53288', uiScene: '9_COLLEC_MISS' },
  10: { cls: 'GameStart', ctor: '0x9ac98', uiScene: '13_GAMESTART' },
  11: { cls: 'NewLoad', ctor: '0xbaf10', uiScene: '14_NEW_LOAD', note: 'new-mode ([NL+0xa2]=0xb)' },
  12: { cls: 'NewLoad', ctor: '0xbaf10', uiScene: '14_NEW_LOAD', note: 'load-mode ([NL+0xa2]=0xc)' },
  13: { cls: 'QuickSave', ctor: '0xc62d0', uiScene: '0_COMMON' },
  14: { cls: 'Timeline', ctor: '0xccba4', uiScene: '10_GITA_TIMELINE' },
  15: { cls: 'MiniMap', ctor: '0xb49b8', uiScene: '11_GITA_MINIMAP' },
  16: { cls: 'CostumePageBase', ctor: '0x59208', uiScene: '17_COSTUME01' },
  17: { cls: 'CostumePageList', ctor: '0x5e100', uiScene: '18_COSTUME02' },
  18: { cls: 'CostumePageIndividually', ctor: '0x5cb8c', uiScene: '19_COSTUME03' },
  19: { cls: 'CostumePageBuy', ctor: '0x5b41c', uiScene: '20_COSTUME04', offlinePolicy: 'ROP4-D01' },
  20: { cls: 'BuyCollection', ctor: '0x4e070', uiScene: null, offlinePolicy: 'ROP4-D01' },
  21: { cls: 'BuyCollection', ctor: '0x4e070', uiScene: null, offlinePolicy: 'ROP4-D01' },
  22: { cls: 'BuyCollection', ctor: '0x4e070', uiScene: null, offlinePolicy: 'ROP4-D01' },
  23: { cls: 'Community', ctor: '0x576f8', uiScene: '22_COMMUNITY', offlinePolicy: 'ROP4-D01' },
  24: { cls: 'Contact', ctor: '0x58290', uiScene: '21_HELP_CONTACT', offlinePolicy: 'ROP4-D01' },
  25: { cls: 'Help', ctor: '0x9f8f8', uiScene: '21_HELP_CONTACT' },
  26: { cls: 'MiniGamePage', ctor: '0xb40c8', uiScene: '23_MINIGAME', offlinePolicy: 'ROP4-D01' },
  27: { cls: 'Option', ctor: '0xbff30', uiScene: '15_OPTION' },
  28: { cls: 'SelSaveSlotFrame', ctor: '0xc8ff0', uiScene: '16_SAVE SLOT_KEY' },
  29: { cls: 'Redeem', ctor: '0xc8028', uiScene: '26_REDEEM', offlinePolicy: 'ROP4-D01' },
  30: { cls: 'PopupFrame', ctor: '0xc37c8', uiScene: '0_COMMON' },
});

/** Navigator verbs (framemgr_proc @0x987a0 dispatch). */
export const ROP4_VERBS = Object.freeze({
  1: { method: 'BaseFrame::ChangeFrame', addr: '0x49a38', semantics: 'replace' },
  2: { method: 'BaseFrame::CallFrame', addr: '0x4a728', semantics: 'push' },
  3: { method: 'BaseFrame::ReturnFrame', addr: '0x4a138', semantics: 'pop' },
  4: { method: 'BaseFrame::TopState', addr: '0x49f98', semantics: 'pop-to-root' },
  5: { method: 'BaseFrame::SetSecondState', addr: '0x49aac', semantics: 'sibling-replace' },
});

/** MenuFrame main menu: 7 entries (`SelectMenu @0xac0b4`, `12_MAIN` bg 7 frames). */
export const ROP4_MENUFRAME_ENTRIES = Object.freeze([
  { index: 0, frame: 1, sub: 10, screen: 'GameStart', addr: '0xac0f0', role: 'start' },
  { index: 1, frame: 2, sub: 4, screen: 'CharMenu', addr: '0xac144', role: 'collection', gate: 'save-files' },
  { index: 2, frame: 2, sub: 27, screen: 'Option', addr: '0xac150', role: 'options' },
  { index: 3, frame: 2, sub: 20, screen: 'BuyCollection', addr: '0xac174', role: 'shop', offlinePolicy: 'ROP4-D01' },
  { index: 4, frame: 2, sub: 25, screen: 'Help', addr: '0xac190', role: 'help' },
  { index: 5, frame: 2, sub: 24, screen: 'Contact', addr: '0xac1a4', role: 'contact', offlinePolicy: 'ROP4-D01' },
  { index: 6, frame: 2, sub: 23, screen: 'Community', addr: '0xac1b0', role: 'community', offlinePolicy: 'ROP4-D01' },
]);

/**
 * Port-side landing for every title row: all 7 `MenuFrame::SelectMenu @0xac0b4`
 * arms (PC+8 table @0xac0d0) now map to real native frame ports in
 * `src/packs/rop4/ui/frames/*`. Server-backed rows (3/5/6) run as local frames
 * backed by `offline-service.js` under `ROP4-D01` (`strict-original` refuses
 * live-service dispatch). Row 1's no-save gate is a confirm POPUP STATE
 * (`@0xac1d0`, text id 0x96 painted by PostRender @0xac414/@0xac43c): `menuRowTap`
 * arms it, `menuPopupPress` follows the native arms @0xabf08/@0xabf10.
 */
export const ROP4_TITLE_ROW_TARGETS = Object.freeze([
  {
    index: 0, frame: 1, sub: 10, screen: 'GameStart', addr: '0xac0f0', landing: 'screen',
    builtIn: 'src/packs/rop4/ui/frames/game-start.js',
  },
  {
    index: 1, frame: 2, sub: 4, screen: 'CharMenu', addr: '0xac144', landing: 'screen',
    builtIn: 'src/packs/rop4/ui/frames/character-menu.js (CharMenu native frame (2,4), ctor @0x50fdc, ARM32-verified by tests/rop4-parity-notebook-frames.test.js)',
    noSave: {
      popup: 'no-save-confirm',
      textId: 0x96,
      arm: 'reader @0xac120 bl @0x8d22c == 0 -> beq @0xac128 -> @0xac1d0: SetPopupState(1) @0xac1d8->@0xabd5c + InitPopupState(1) @0xac1e4->@0xabd6c, press-clear @0xac1f4->@0x49154, tail b @0xac178',
      geometry: 'InitPopupState reads the draw halves [this,#0x20]/[#0x24] LIVE (@0xabdf4/@0xabe00) — never baked',
      confirmArm: 'press 0 @0xabf08 -> @0xabf10: SetPopupState(0) @0xabf28->@0xabd5c, StopSound @0xc9380, SFX 0x656 @0xabf4c->@0xc9574 — NO ChangeFrame',
      sfx: 0x656,
    },
  },
  {
    index: 2, frame: 2, sub: 27, screen: 'Option', addr: '0xac150', landing: 'screen',
    builtIn: 'src/packs/rop4/ui/frames/option.js (15_OPTION native Option frame (2,27), ctor @0xbff30, popup anchor live W/2-101,H/2+52 @0xbf8a0-@0xbf8dc, FS_Option_Setting @0x8cc94, ARM32-verified by tests/rop4-parity-ui-option.test.js)',
  },
  {
    index: 3, frame: 2, sub: 20, screen: 'BuyCollection', addr: '0xac174', landing: 'offline-screen',
    offlinePolicy: 'ROP4-D01',
    builtIn: 'src/packs/rop4/ui/frames/buy-collection.js',
    note: 'local BuyCollection frame (2,20..22) answered by offline-service.js under ROP4-D01; strict-original refuses without server',
  },
  {
    index: 4, frame: 2, sub: 25, screen: 'Help', addr: '0xac190', landing: 'screen',
    builtIn: 'src/packs/rop4/ui/frames/help.js (Help native frame (2,25), ctor @0x9f8f8, side effect [g+0x7b]:=4 @0xac194, ARM32-verified by tests/rop4-parity-ui-frames.test.js)',
  },
  {
    index: 5, frame: 2, sub: 24, screen: 'Contact', addr: '0xac1a4', landing: 'offline-screen',
    offlinePolicy: 'ROP4-D01',
    builtIn: 'src/packs/rop4/ui/frames/contact.js',
    note: 'local Contact frame (2,24) answered by offline-service.js under ROP4-D01; strict-original refuses without server',
  },
  {
    index: 6, frame: 2, sub: 23, screen: 'Community', addr: '0xac1b0', landing: 'offline-screen',
    offlinePolicy: 'ROP4-D01',
    builtIn: 'src/packs/rop4/ui/frames/community.js',
    note: 'local Community frame (2,23, [g+0x7b]:=6 @0xac1b4) answered by offline-service.js under ROP4-D01; strict-original refuses without server',
  },
]);

/** Native `TitleFrame::SetNextState @0xcd69c` (PC+8 table base `@0xcd6c0`,
 * DEFAULT slot `@0xcd6bc -> @0xcd71c`, case-1 slot `@0xcd6c0 -> @0xcd85c`)
 * — the OPENING state chain the collapsed title models as it actually
 * advances (`opening-title-sequence-collapsed`):
 * `init tail-B SetState(1) @0xce320/@0xce32c` -> `SetState(20) @0xcd85c/
 * @0xcd868` (the arm that LOADS the df2128 plate, `@0xcd224` block) ->
 * `SetState(6) @0xcd774` (straight fallthrough; the plate-display +
 * title-BGM state, `TitleFrame::Process @0xce1a8` plays 0x63c iff state 6)
 * -> case-6 arm `@0xcd838 mov r0,#1 / @0xcd844 b ChangeFrame` -> (1,0)
 * MenuFrame. The machine owns 23 states (1..0x17) — only THESE four arms are
 * decoded in the committed analysis (`PostRender @0xcdc4c` unread for the
 * in-between paint; the intermediate logo/notice/cert states stay NAMED
 * UNKNOWN arms, never invented); the advance sources are
 * `UI_OnSpriteEndFrame @0xcda88` (sprite-end auto-advance), the timed arms
 * `@0xce0c0`/`@0xce0dc`, `Touch_Proc @0xcdb34` (a tap ACCELERATES the chain)
 * and the cert gate `IsCertificate @0xcd5d4`. */
export const ROP4_TITLE_CHAIN = Object.freeze([
  Object.freeze({ state: 1, addr: 0xce32c, note: 'init tail-B SetState(1) (mov r1,#1 @0xce320)' }),
  Object.freeze({ state: 20, addr: 0xcd868, note: 'state-1 slot @0xcd85c -> SetState(20): loads df2128 (@0xcd224 LoadGbmMerger @0x9ea64)' }),
  Object.freeze({ state: 6, addr: 0xcd774, note: 'state-20 slot @0xcd774 fallthrough -> SetState(6): plate draw + title BGM 0x63c (@0xce264)' }),
  Object.freeze({ state: 'menu', addr: 0xcd844, note: 'case-6 arm @0xcd838 -> ChangeFrame(1,0) MenuFrame' }),
]);

/** GameStart buttons (`GS_MoveSceneCheck @0x99910`, 4 arms). */
export const ROP4_GAMESTART_BUTTONS = Object.freeze([
  { index: 0, choice: 0, noSave: { frame: 2, sub: 11 }, withSave: 'confirm-popup', addr: '0x999d8', role: 'new-game' },
  { index: 1, choice: 1, noSave: { frame: 2, sub: 12 }, withSave: 'confirm-popup', addr: '0x999b4', role: 'continue' },
  { index: 2, choice: 2, noSave: { frame: 2, sub: 26 }, addr: '0x999b0', role: 'gift', offlinePolicy: 'ROP4-D01', builtIn: 'src/packs/rop4/ui/frames/minigame-page.js' },
  { index: 3, choice: 3, action: 'confirm-popup', addr: '0x99940', role: 'delete-data' },
]);

/** NewLoad slot rows (`14_NEW_LOAD` comps 4/5/6). */
export const ROP4_NEWLOAD_SLOTS = Object.freeze([0, 1, 2]);

/**
 * Option rows (`15_OPTION` opt_01..05; row -> FS+0x12+i byte map verified
 * directly against `Option::SetOptionFrame @0xbe76c` and
 * `Option::onReleasedComponent @0xbee4c`, replayed under Unicorn in
 * `tests/rop4-parity-ui-option.test.js`):
 *  - page 1 sound (`@0xbe96c`, comp 7): o[0..2] = FS+0x12, 0x13, 0x14 (level, BGM, SFX)
 *  - page 2 vibration (`@0xbeaf8`, comp 12 `@0xbef84`): o[3] = FS+0x15
 *  - page 3 graphic (`@0xbeb44`, comp 10 `@0xbf284`): o[4..6] = FS+0x16, 0x17, 0x18 (breathing, particles, map animation)
 *  - page 4 screen (`@0xbebbc`, comp 13 + SelectPop `@0xbf544`): o[7] = FS+0x19 (screen flip / LCD)
 *  - page 5 speed (`@0xbec00`, comp 11 + comp 21): o[8..10] = FS+0x1a, 0x1b, 0x1c (speed 0..4, text scroll, menu effect)
 */
export const ROP4_OPTION_ROWS = Object.freeze([
  { index: 0, comp: 'opt_01_sound', role: 'sound', page: 1, bytes: [0x12, 0x13, 0x14], bytesProven: true },
  { index: 1, comp: 'opt_02_graphic', role: 'graphics', page: 3, bytes: [0x16, 0x17, 0x18], bytesProven: true },
  { index: 2, comp: 'opt_03_speed', role: 'speed', page: 5, bytes: [0x1a, 0x1b, 0x1c], bytesProven: true },
  { index: 3, comp: 'opt_04_vibration', role: 'vibration', page: 2, bytes: [0x15], bytesProven: true },
  { index: 4, comp: 'opt_05_screen', role: 'screen', page: 4, bytes: [0x19], bytesProven: true },
]);

/**
 * Full 11-byte Option map (`FS+0x12+i` == Option record `+i` ==
 * `Option+0x90+i` mirror; committed by `Option::OptionDataSave @0xbe70c`,
 * persisted by `FS_SaveOptionData @0x8e398`, defaults by
 * `FS_OptSetFirstValue @0x8e44c`). `live` = the
 * `FS_Option_Setting @0x8cc94` case that runs on toggle (null = stored
 * silently, applied on next boot/load via `FS_Option_All_Setting
 * @0x8cdc4`).
 */
export const ROP4_OPTION_BYTES = Object.freeze([
  { index: 0, fs: 0x12, rec: 0x00, def: 2, range: [0, 4], writer: 'sound sub-page level +/- (comp7 frames 2/3 @0xbf3f8/@0xbf0ac, UI comp 0x16)', live: null },
  { index: 1, fs: 0x13, rec: 0x01, def: 1, range: [0, 1], writer: 'BGM on/off toggle (comp7 frame 0 @0xbf3ac, UI comp 14 check01_sound_bg)', live: 'preview SFX 1682 @0x8cd90 iff 1' },
  { index: 2, fs: 0x14, rec: 0x02, def: 1, range: [0, 1], writer: 'SFX on/off toggle (comp7 frame 1 @0xbf430, UI comp 20 check07_sound_ef)', live: 'preview SFX 1682 @0x8cd90 iff 1' },
  { index: 3, fs: 0x15, rec: 0x03, def: 1, range: [0, 1], writer: 'vibration on/off (comp12 @0xbef84, UI comp 19 check06_vibration_screen)', live: 'SoundMgr::Vibrate @0xc969c iff 1' },
  { index: 4, fs: 0x16, rec: 0x04, def: 1, range: [0, 1], writer: 'graphic toggle 0: breathing (comp10 @0xbf284, page 3 @0xbeb44, UI comp 0x10)', live: null },
  { index: 5, fs: 0x17, rec: 0x05, def: 1, range: [0, 1], writer: 'graphic toggle 1: particles (comp10 @0xbf284, page 3 @0xbeb44, UI comp 0x11)', live: null },
  { index: 6, fs: 0x18, rec: 0x06, def: 1, range: [0, 1], writer: 'graphic toggle 2: map animation (comp10 @0xbf284, page 3 @0xbeb44, UI comp 0x12)', live: null },
  { index: 7, fs: 0x19, rec: 0x07, def: 0, range: [0, 1], writer: 'screen flip (page 4 @0xbebbc, SelectPop confirm path @0xbf544)', live: 'FS_Option_Lcd_Setting @0x8cc7c' },
  { index: 8, fs: 0x1a, rec: 0x08, def: 2, range: [0, 4], writer: 'speed_point slider (comp11/0x1b @0xbf2d8 up / @0xbf318 down, page 5 @0xbec00)', live: 'SDKConfig::setMaxFPS @0x6215c table' },
  { index: 9, fs: 0x1b, rec: 0x09, def: 1, range: [0, 1], writer: 'text scroll toggle (comp11 frame 0 @0xbf360 / comp21 @0xbf01c, UI comp 0x15)', live: null },
  { index: 10, fs: 0x1c, rec: 0x0a, def: 1, range: [0, 1], writer: 'menu effect toggle (comp11 [0x7c]==5 page frame 1 @0xbf33c, UI comp 0x0f)', live: null },
]);

/**
 * Option-row to stored-byte writes (REVERSED, applied through the host).
 * The sound row (`opt_01_sound`, row 0) owns record bytes 1 (BGM on/off)
 * and 2 (SFX on/off): comp-8 frame 0 `@0xbf3ac` / frame 1 `@0xbf430`
 * toggle the `Option+0x91` / `+0x92` mirrors, committed by
 * `Option::OptionDataSave @0xbe70c` into `FS+0x13` / `FS+0x14` and
 * persisted as record `+0x01` / `+0x02` by `FS_SaveOptionData @0x8e398`.
 * Indices deliberately repeat `src/game/rop4/save4.js`
 * (`ROP4_OPTION_BGM/SFX_INDEX`) and the audio-host record offsets
 * (`ROP4_OPTION_BGM/SFX_REC_OFFSET`) — the unit round-trip pins all
 * three spellings equal, so a drift fails loudly. Pure: takes an
 * 11-byte row, returns the next row; the boot host owns persistence.
 */
export const ROP4_OPTION_BGM_INDEX = 0x01;
export const ROP4_OPTION_SFX_INDEX = 0x02;
export const ROP4_OPTION_ROW_COUNT = 11;

/** Validate an 11-byte native-width option row (u8 record domain). */
export function sanitizeRoP4OptionRow(options) {
  if (!Array.isArray(options) || options.length !== ROP4_OPTION_ROW_COUNT) {
    throw new RangeError(
      `optionRow: native 11-byte row required, got ${Array.isArray(options) ? options.length : typeof options}`,
    );
  }
  for (const v of options) {
    if (!Number.isInteger(v) || v < 0 || v > 255) {
      throw new RangeError(`optionRow: expected u8 bytes, got ${String(v)}`);
    }
  }
  return [...options];
}

/**
 * Write one option byte with its native range gate (`ROP4_OPTION_BYTES`).
 * Out-of-range values throw — the native writers can only produce gated
 * values (toggles `{0,1}`, level/slider `0..4`), so an ungated write is a
 * caller bug, never a stored row.
 */
export function setRoP4OptionByte(options, index, value) {
  const row = sanitizeRoP4OptionRow(options);
  const spec = ROP4_OPTION_BYTES[index];
  if (!spec) throw new RangeError(`setRoP4OptionByte: unknown option index ${String(index)}`);
  if (!Number.isInteger(value) || value < spec.range[0] || value > spec.range[1]) {
    throw new RangeError(
      `setRoP4OptionByte: index ${index} outside native range ${spec.range[0]}..${spec.range[1]}, got ${String(value)}`,
    );
  }
  row[index] = value;
  return row;
}

/**
 * The sound row's BGM/SFX toggles (comp-8 frames 0/1, `rsbs/inv` over
 * `{0,1}`): flip record byte 1 (BGM) or 2 (SFX). Anything outside
 * `{0,1}` throws — foreign bytes have no writer and no proven meaning
 * (the audio host treats any nonzero as on, but the row itself never
 * stores one).
 */
export function toggleRoP4SoundOption(options, which) {
  const index = which === 'bgm' ? ROP4_OPTION_BGM_INDEX
    : which === 'sfx' ? ROP4_OPTION_SFX_INDEX : null;
  if (index === null) {
    throw new RangeError(`toggleRoP4SoundOption: which must be 'bgm' or 'sfx', got ${String(which)}`);
  }
  const row = sanitizeRoP4OptionRow(options);
  const current = row[index];
  if (current !== 0 && current !== 1) {
    throw new RangeError(`toggleRoP4SoundOption: ${which} byte outside native {0,1}, got ${String(current)}`);
  }
  row[index] = current === 1 ? 0 : 1;
  return row;
}

/**
 * Gallery tabs = the `ColEnd::CE_TabInit @0xd4228` contract (re-typed from
 * the invented profiles/keywords/endings/missions roles, which misread the
 * CE_GetAttainmentCnt @0xd31bc FILTER arms @0xd3398/@0xd3458/@0xd32e0/@0xd3448
 * as tab handlers). Press-button comps 9..12 (`sub r1,#9 @0xd4228`, PC+8
 * table @0xd4240): 9 -> tab 3 all 40 (SFX 198 @0xd4320), 10 -> tab 0 cat==0
 * deaths 32 (SFX 199 @0xd4308), 11 -> tab 1 cat==1 clears 4 (SFX 200
 * @0xd42f0), 12 -> tab 2 cat{2,3} special 4 (SFX 201 @0xd4258). Cells carry
 * NO titles — the page lists the FILTERED UNLOCKED ids (12/page, @0xd2ee8).
 */
export const ROP4_GALLERY_TABS = Object.freeze([
  { button: 9, tab: 3, id: 'tep_all', sfx: 0xc6, body: '0xd4314', filter: 'all (mode 3 @0xd320c)' },
  { button: 10, tab: 0, id: 'e01', sfx: 0xc7, body: '0xd42fc', filter: 'cat==0 deaths (mode 0 @0xd3398)' },
  { button: 11, tab: 1, id: 'e02', sfx: 0xc8, body: '0xd42e4', filter: 'cat==1 clears (mode 1 @0xd3458)' },
  { button: 12, tab: 2, id: 'e03', sfx: 0xc9, body: '0xd4250', filter: 'cat{2,3} special (mode 2 @0xd32e0)' },
]);

export const ROP4_GALLERY_EPISODE_TABS = Object.freeze(
  ['04_c_tep_all', '04_c_tep_e01', '04_c_tep_e02', '04_c_tep_e03'],
);

export const ROP4_GALLERY_CELLS = 12;

/** In-game system menu (`GameFrame::SelectSystemMenu @0x97128`, 5 arms). */
export const ROP4_SYSTEM_MENU = Object.freeze([
  { index: 0, frame: 2, sub: 28, screen: 'SelSaveSlotFrame', addr: '0x9724c', role: 'save-slots', gate: 'save-exists' },
  { index: 1, frame: 2, sub: 27, screen: 'Option', addr: '0x97204', role: 'options' },
  { index: 2, frame: 2, sub: 25, screen: 'Help', addr: '0x97228', role: 'help' },
  { index: 3, frame: 1, sub: 0, screen: 'MenuFrame', addr: '0x97244', role: 'quit-to-title' },
  { index: 4, frame: null, sub: null, screen: null, addr: '0x97160', role: 'resume' },
]);

/**
 * Scene 0 entry gate (C0 `ff03030301fe0201fe010100`): two cond-0 buy-guarded
 * arms to F1, default to F0. cond 0 = `getBuyItem @0x8bbc4`
 * (`GetBuyItem(slot-1) @0x91404`). A purchase check, not a chapter unlock.
 */
export function evalScene0Entry({ buy1 = false, buy2 = false } = {}) {
  const b1 = buy1 === true;
  const b2 = buy2 === true;
  if (b2) {
    return { scene: 48, chunk: 'F1', arm: 'cond0(2)', op80: 48, hex: '5a0100000000503000' };
  }
  if (b1) {
    return { scene: 48, chunk: 'F1', arm: 'cond0(1)', op80: 48, hex: '5a0100000000503000' };
  }
  return { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' };
}

/**
 * Validate the minimal-save banks for a Continue drive (save.md §6 shape:
 * zero-filled DGame 0x1582 + Common 0x6A companion; select bank absent by
 * design). Returns the armed bank summary; throws fail-closed on bad lanes.
 */
export function enterGameFromSave(banks = {}) {
  const need = (v, len, label) => {
    if (!Array.isArray(v) || v.length !== len) {
      throw new RangeError(`enterGameFromSave: ${label} must be ${len} bytes`);
    }
    for (const b of v) {
      if (!Number.isInteger(b) || b < 0 || b > 255) {
        throw new RangeError(`enterGameFromSave: ${label} byte out of u8 range`);
      }
    }
    return [...v];
  };
  const param = banks.paramBytes ? need(banks.paramBytes, 15, 'paramBytes') : new Array(15).fill(0);
  const event = banks.eventBytes ? [...banks.eventBytes] : [];
  const situA = banks.situBytes ? [...banks.situBytes] : [];
  const endings = banks.endingBytes ? need(banks.endingBytes, 11, 'endingBytes') : new Array(11).fill(0);
  return {
    kind: 'enterGame',
    frame: 1,
    sub: 2,
    screen: 'GameFrame',
    via: 'NewLoad::NL_UseSlot load path @0xb9b78 -> ChangeFrame(1,2) @0xba110',
    saveMode: 'load',
    banks: { param, event, situA, endings },
    note: 'select bank (gd+0x309) is run-only: absent by design; cond-10 routes cannot start mid-route',
  };
}

function transition(frame, sub, via, extra = {}) {
  const cls = ROP4_FRAME_CLASSES[sub];
  if (!Number.isInteger(frame) || !(frame in ROP4_VERBS)) {
    throw new RangeError(`titleflow: unknown verb ${String(frame)}`);
  }
  if (!Number.isInteger(sub) || !(sub in ROP4_FRAME_CLASSES)) {
    throw new RangeError(`titleflow: unknown frame id ${String(sub)}`);
  }
  return { verb: frame, frame: sub, sub: null, screen: cls.cls, via, ...extra };
}

function pushTransition(frame, sub, via, extra = {}) {
  return transition(frame, sub, via, extra);
}

/**
 * Create a title-flow driver. `content` = decoded content.json (the gallery
 * is sprite-only: endings[] feed the model/CollectDetail, never cell labels);
 * `uiscenes` = decoded df1882_0 subset
 * (button geometry/names, informational); `saves` = save-presence flags.
 */
export function createTitleFlow({ content = null, uiscenes = null, saves = {} } = {}) {
  const state = {
    frame: null,
    sub: null,
    stack: [],
    menu: null,
    popup: null,
    choice: null,
    newLoadMode: null,
    galleryTab: null,
    wiped: false,
    titleState: null,
    log: [],
  };

  function emit(rec) {
    state.log.push(rec);
    return rec;
  }

  function setFrame(frame, sub, menu = null) {
    state.frame = frame;
    state.sub = sub;
    state.menu = menu;
    state.popup = null;
  }

  const driver = {
    snapshot() {
      return {
        frame: state.frame,
        sub: state.sub,
        screen: state.sub == null ? null : ROP4_FRAME_CLASSES[state.sub].cls,
        stack: state.stack.map((s) => ({ ...s })),
        menu: state.menu,
        popup: state.popup,
        choice: state.choice,
        newLoadMode: state.newLoadMode,
        galleryTab: state.galleryTab,
        wiped: state.wiped,
        titleState: state.titleState,
      };
    },

    /** Process start: `dynamic_ctor @0x98b50` → ChangeFrame(1,1) @0x98b94.
     *  [p4-H3] the opening chain lands its first state here
     *  (`init tail-B SetState(1) @0xce32c`) — see `ROP4_TITLE_CHAIN`. */
    boot() {
      state.stack = [];
      state.titleState = 1;
      setFrame(1, 1, 'title-splash');
      return emit({ ...pushTransition(1, 1, 'GameImpl::dynamic_ctor @0x98b94'), uiScene: '25_TITLE', titleState: 1 });
    },

    /**
     * [p4-H3] `opening-title-sequence-collapsed` — one chain step of the
     * native 23-state machine (`TitleFrame::SetNextState @0xcd69c`, arms
     * cited on `ROP4_TITLE_CHAIN`). Sprite-end `@0xcda88` / the timed arms
     * `@0xce0c0`/`@0xce0dc` drive this natively; the port's shell paints no
     * intermediate art (title captions are art, not text — unaudited), so
     * the chain is modelled + stepped, never faked with invented pixels.
     * `tapTitle()` below is the accelerate/skip arm (`Touch_Proc @0xcdb34`).
     * @returns the hop record (`titleState` = the arrived chain state), or
     *   null once the chain already handed off to the MenuFrame.
     */
    titleStep() {
      if (state.frame !== 1 || state.sub !== 1) return null;
      const chain = ROP4_TITLE_CHAIN.map((s) => s.state);
      const at = chain.indexOf(state.titleState);
      const next = chain[at + 1];
      if (next === undefined) {
        setFrame(1, 0, 'main');
        state.titleState = null;
        return emit({
          ...pushTransition(1, 0, 'TitleFrame::SetNextState case 6 @0xcd838 -> ChangeFrame(1,0) @0xcd844'),
          uiScene: '12_MAIN', titleState: null, chain: 'complete',
        });
      }
      state.titleState = next;
      const spec = ROP4_TITLE_CHAIN[at + 1];
      return emit({
        action: 'title-chain-step',
        frame: 1, sub: 1, screen: 'TitleFrame',
        titleState: next,
        via: `TitleFrame::SetNextState @0xcd69c -> SetState(${next}) @${(spec.addr ?? 0).toString(16)} (${spec.note})`,
        certGate: 'IsCertificate @0xcd5d4 gates the carrier/cert arms (in-between states are NAMED UNKNOWN: PostRender @0xcdc4c unread — never invented)',
      });
    },

    /**
     * Chain skip — what the native `Touch_Proc @0xcdb34` tap does while the
     * opening plays: it ACCELERATES the chain. The port fast-forwards every
     * remaining step (one record per hop in the drive log — the chain stays
     * observable, never collapsed) and lands the MenuFrame transition,
     * preserving the committed one-tap contract (the returned record is the
     * final (1,0) transition, as `tests/rop4-titleflow.test.js` pins).
     */
    tapTitle() {
      if (state.frame !== 1 || state.sub !== 1) {
        throw new Error(`tapTitle: expected TitleFrame (1,1), at (${state.frame},${state.sub})`);
      }
      let rec = null;
      for (;;) {
        const step = driver.titleStep();
        if (step === null) break;
        rec = step;
        if (step.uiScene === '12_MAIN') break;
      }
      return rec;
    },

    /** MenuFrame entry 0..6 (`SelectMenu @0xac0b4`). */
    selectMenuEntry(index, { savePresent = false, policy = null } = {}) {
      if (state.menu !== 'main') {
        throw new Error(`selectMenuEntry: expected main menu, at menu=${state.menu}`);
      }
      const entry = ROP4_MENUFRAME_ENTRIES[index];
      if (!entry) throw new RangeError(`selectMenuEntry: unknown entry ${String(index)}`);
      if (entry.offlinePolicy) {
        const active = policy ?? getActiveRoP4PatchPolicy();
        if (!active.isEnabled(entry.offlinePolicy)) {
          throw new Error(`selectMenuEntry: entry ${index} (${entry.screen}) is a live-service-excluded surface`);
        }
        active.patchFired({ id: entry.offlinePolicy, site: 'titleflow.selectMenuEntry', detail: { index, screen: entry.screen } });
      }
      if (entry.gate === 'save-files' && !savePresent) {
        throw new Error('selectMenuEntry: collection hub needs a save file (Common/Cash loads @0x8d4a4/@0x8e6c4)');
      }
      if (entry.frame === 1) {
        setFrame(1, entry.sub, 'gamestart');
        return emit({ ...pushTransition(1, entry.sub, `MenuFrame::SelectMenu @${entry.addr}`), entry: index });
      }
      state.stack.push({ frame: state.frame, sub: state.sub });
      setFrame(entry.frame, entry.sub, entry.screen === 'CharMenu' ? 'collection' : entry.role);
      const extra = entry.offlinePolicy ? { entry: index, offlinePolicy: entry.offlinePolicy } : { entry: index };
      return emit({ ...pushTransition(entry.frame, entry.sub, `MenuFrame::SelectMenu @${entry.addr}`), ...extra });
    },

    /**
     * Title row press (`MenuFrame::SelectMenu @0xac0b4`, reached by comp-0
     * touch + press-index @0xac248/@0xac280). Native arms dispatch each row
     * to its OWN target; the row-1 no-save gate answers with the @0xac1d0
     * confirm popup — a STATE the gate reader (@0x8d22c) decides, never a
     * dead button. Every other row delegates to `selectMenuEntry`.
     */
    menuRowTap(index, { savePresent = false, policy = null } = {}) {
      if (state.menu !== 'main') {
        throw new Error(`menuRowTap: expected main menu, at menu=${state.menu}`);
      }
      const target = ROP4_TITLE_ROW_TARGETS[index];
      if (!target) throw new RangeError(`menuRowTap: unknown row ${String(index)}`);
      if (index === 1 && !savePresent) {
        state.popup = target.noSave.popup;
        return emit({
          action: 'popup',
          popup: target.noSave.popup,
          textId: target.noSave.textId,
          entry: index,
          via: `MenuFrame::SelectMenu row1 ${target.noSave.arm}`,
          geometry: target.noSave.geometry,
        });
      }
      return driver.selectMenuEntry(index, { savePresent, policy });
    },

    /**
     * Release on the armed title popup (press hook @0xac204 bl @0xabd64 ->
     * tail b @0xabea8). InitPopupState mode 1 (@0xabefc): press 0 is
     * consumed by the confirm arm @0xabf10 (SetPopupState(0) @0xabd5c,
     * StopSound @0xc9380, SFX 0x656 @0xc9574, NO ChangeFrame — the player
     * stays on MenuFrame (1,0)); any other press returns at @0xabf0c with
     * the popup still open.
     */
    menuPopupPress(press) {
      if (state.popup !== 'no-save-confirm') {
        throw new Error(`menuPopupPress: no title popup armed (popup=${state.popup})`);
      }
      if (Number(press) !== 0) {
        return emit({
          action: 'popup-ignored',
          popup: state.popup,
          press,
          via: 'MenuFrame popup press @0xabf08 cmp r7,#0 -> bne @0xabf04 (mode-1 popup consumes press 0 only)',
        });
      }
      state.popup = null;
      return emit({
        action: 'popup-close',
        popup: null,
        stay: 'MenuFrame (1,0)',
        sfx: 0x656,
        entry: 1,
        via: 'MenuFrame popup press @0xabf10: @0x49154 press-clear, SetPopupState(0) @0xabd5c, StopSound @0xc9380, SFX 0x656 @0xc9574 — no ChangeFrame',
      });
    },

    /** GameStart button 0..3 (`GS_MoveSceneCheck @0x99910`). */
    gameStartButton(index, { saveExists = false, policy = null } = {}) {
      if (state.menu !== 'gamestart') {
        throw new Error(`gameStartButton: expected gamestart menu, at menu=${state.menu}`);
      }
      const btn = ROP4_GAMESTART_BUTTONS[index];
      if (!btn) throw new RangeError(`gameStartButton: unknown button ${String(index)}`);
      state.choice = btn.choice;
      if (btn.role === 'delete-data') {
        state.popup = 'confirm-delete';
        return emit({ action: 'popup', popup: 'confirm-delete', via: 'GS_MoveSceneCheck(3) @0x99940' });
      }
      if (btn.offlinePolicy) {
        const active = policy ?? getActiveRoP4PatchPolicy();
        if (!active.isEnabled(btn.offlinePolicy)) {
          throw new Error('gameStartButton: gift/minigame-page is a live-service-excluded surface (frame 26)');
        }
        active.patchFired({ id: btn.offlinePolicy, site: 'titleflow.gameStartButton', detail: { index, sub: btn.noSave.sub } });
        state.stack.push({ frame: state.frame, sub: state.sub });
        setFrame(btn.noSave.frame, btn.noSave.sub, 'minigame-page');
        return emit({
          ...pushTransition(btn.noSave.frame, btn.noSave.sub, `GS_MoveSceneCheck(${btn.choice}) @${btn.addr}`),
          button: index, offlinePolicy: btn.offlinePolicy,
        });
      }
      if (saveExists) {
        state.popup = 'confirm-overwrite';
        return emit({ action: 'popup', popup: 'confirm-overwrite', via: `GS_MoveSceneCheck(${btn.choice}) save arm` });
      }
      state.newLoadMode = btn.noSave.sub === 11 ? 'new' : 'load';
      state.stack.push({ frame: state.frame, sub: state.sub });
      setFrame(btn.noSave.frame, btn.noSave.sub, 'newload');
      return emit({ ...pushTransition(btn.noSave.frame, btn.noSave.sub, `GS_MoveSceneCheck(${btn.choice}) @${btn.addr}`), button: index });
    },

    /** Resolve a GameStart confirm popup. DELETE popup: OK = the native wipe
     *  loop (comp 7 `@0x99d58` FS_Remove* + SetSwitchEnd clear), cancel = the
     *  disarm arm (comp 8/6 `@0x99cec`, `[GS+0x79]:=0`).
     *  [p4-H3] OVERWRITE popup (a new game / continue pressed while a save
     *  exists): the native OK is NOT a cancel — the confirm re-dispatches the
     *  original button through the four `GS_MoveSceneCheck` re-dispatch arms
     *  `@0x99d2c / @0x99ee8 / @0x99f18 / @0x99f54` (choice 0/1), so the
     *  armed choice's NewLoad transition fires; cancel disarms
     *  (`titleflow-confirm-overwrite-ok-inert`). */
    gameStartConfirm(ok) {
      if (state.popup !== 'confirm-delete' && state.popup !== 'confirm-overwrite') {
        throw new Error(`gameStartConfirm: no confirm popup armed (popup=${state.popup})`);
      }
      if (state.popup === 'confirm-delete') {
        if (ok) {
          state.wiped = true;
          state.popup = null;
          return emit({ action: 'wipe-profile', via: 'GameStart comp 7 @0x99d58 (FS_Remove* + SetSwitchEnd clear loop)' });
        }
        state.popup = null;
        return emit({ action: 'popup-cancel', via: 'GameStart comp 8/6 @0x99cec ([GS+0x79]:=0)' });
      }
      state.popup = null;
      if (ok !== true) {
        return emit({ action: 'popup-cancel', via: 'GameStart comp 8/6 @0x99cec ([GS+0x79]:=0) — overwrite refused' });
      }
      const btn = ROP4_GAMESTART_BUTTONS[state.choice ?? 0];
      if (!btn || !btn.noSave) {
        throw new RangeError(`gameStartConfirm: overwrite re-dispatch has no armed button (choice=${String(state.choice)})`);
      }
      state.newLoadMode = btn.noSave.sub === 11 ? 'new' : 'load';
      state.stack.push({ frame: state.frame, sub: state.sub });
      setFrame(btn.noSave.frame, btn.noSave.sub, 'newload');
      return emit({
        ...pushTransition(btn.noSave.frame, btn.noSave.sub,
          `GS_MoveSceneCheck(${btn.choice}) confirm re-dispatch @0x99d2c/@0x99ee8/@0x99f18/@0x99f54`),
        button: state.choice, confirmedOverwrite: true,
      });
    },

    /** GameStart back/close (comps 4/9 @0x99ca0): no save → MenuFrame. */
    gameStartBack({ saveExists = false } = {}) {
      if (state.menu !== 'gamestart') {
        throw new Error('gameStartBack: expected gamestart menu');
      }
      if (saveExists) {
        state.popup = 'confirm-back';
        return emit({ action: 'popup', popup: 'confirm-back', via: 'GameStart @0x99f68' });
      }
      setFrame(1, 0, 'main');
      return emit({ ...pushTransition(1, 0, 'GameStart back @0x99cbc'), back: true });
    },

    /** NewLoad slot pick (`NL_UseSlot @0xb9ad4`). */
    newLoadSlot(slot, { occupied = false, locked = false } = {}) {
      if (state.menu !== 'newload') {
        throw new Error(`newLoadSlot: expected newload menu, at menu=${state.menu}`);
      }
      if (!ROP4_NEWLOAD_SLOTS.includes(slot)) {
        throw new RangeError(`newLoadSlot: unknown slot ${String(slot)}`);
      }
      if (locked) {
        state.stack.push({ frame: state.frame, sub: state.sub });
        setFrame(2, 20, 'shop');
        return emit({ ...pushTransition(2, 20, 'NewLoad locked-slot GetBuyItem @0xb9fdc -> @0xba160'), slot, excluded: true });
      }
      const handoff = {
        kind: 'enterGame',
        frame: 1,
        sub: 2,
        screen: 'GameFrame',
        slot,
        saveMode: occupied ? 'load' : 'new',
        via: occupied
          ? 'NewLoad::NL_UseSlot load path @0xb9b78 -> ChangeFrame(1,2) @0xba110'
          : 'NewLoad::NL_UseSlot new path (LoadDataType(0) @0x8fcf4) -> ChangeFrame(1,2) @0x9b9b5c',
      };
      setFrame(1, 2, 'game');
      return emit(handoff);
    },

    /** NewLoad back (comp 3 → (3,10) pop @0xba080). */
    newLoadBack() {
      if (state.menu !== 'newload') throw new Error('newLoadBack: expected newload menu');
      const top = state.stack.pop();
      if (!top) throw new Error('newLoadBack: empty stack');
      setFrame(top.frame, top.sub, 'gamestart');
      return emit({ verb: 3, frame: null, sub: 10, screen: null, via: 'NewLoad back @0xba080', back: true });
    },

    /** Option row model (labels from component names; byte map reversed
     * in ROP4_OPTION_BYTES — sound/vibration/speed rows proven by the
     * comp dispatch, graphic/screen row split flagged UNKNOWN). */
    optionRow(index) {
      const row = ROP4_OPTION_ROWS[index];
      if (!row) throw new RangeError(`optionRow: unknown row ${String(index)}`);
      return { ...row, record: 'Option 0xD (FS+0x12)', via: 'Option::onReleasedComponent @0xbee4c' };
    },

    /**
     * Gallery: sibling-push ColEnd(8) from the collection hub. `tab` is the
     * native CE_TabInit MODE index 0..3 (button 9..12 -> mode 3/0/1/2); the
     * record carries the tab contract, never per-cell titles (native cells
     * are sprites only, @0xd2eb0) — the page lists the filtered-unlocked
     * ids of the collection model, 12 per page.
     */
    openGallery(tab = 3) {
      if (state.menu !== 'collection') {
        throw new Error(`openGallery: expected collection hub, at menu=${state.menu}`);
      }
      const gtab = ROP4_GALLERY_TABS.find((t) => t.tab === tab);
      if (!gtab) throw new RangeError(`openGallery: unknown tab ${String(tab)} (CE_TabInit modes 0..3)`);
      state.stack.push({ frame: state.frame, sub: state.sub });
      state.galleryTab = gtab.tab;
      setFrame(5, 8, 'gallery');
      return emit({
        ...pushTransition(5, 8, 'collection sibling (5,8): CE_PageSet @0xd3114 / CE_GetAttainmentCnt @0xd31bc'),
        tab: gtab.id,
        tabMode: gtab.tab,
        button: gtab.button,
        sfx: gtab.sfx,
        filter: gtab.filter,
        cells: ROP4_GALLERY_CELLS,
        page: 0,
      });
    },

    /** Gallery episode tabs (tep_all/e01/e02/e03). */
    galleryEpisodeTab(name) {
      if (state.menu !== 'gallery') throw new Error('galleryEpisodeTab: expected gallery');
      if (!ROP4_GALLERY_EPISODE_TABS.includes(name)) {
        throw new RangeError(`galleryEpisodeTab: unknown tab ${String(name)}`);
      }
      return emit({ action: 'gallery-episode-tab', tab: name, via: 'ColEnd::CE_PageSet @0xd3114' });
    },

    /** Pop back (verb 3 ReturnFrame @0x4a138; verb 4 TopState @0x49f98). */
    back({ toRoot = false } = {}) {
      if (toRoot) {
        if (state.stack.length === 0) throw new Error('back: empty stack');
        const root = state.stack[0];
        state.stack = [];
        setFrame(root.frame, root.sub, root.frame === 1 && root.sub === 0 ? 'main' : null);
        return emit({ verb: 4, frame: null, sub: 2, screen: null, via: 'BaseFrame::TopState @0x49f98', back: true });
      }
      const top = state.stack.pop();
      if (!top) throw new Error('back: empty stack');
      const menu = top.frame === 1 && top.sub === 0 ? 'main'
        : top.frame === 1 && top.sub === 10 ? 'gamestart'
        : top.frame === 2 && top.sub === 4 ? 'collection' : null;
      setFrame(top.frame, top.sub, menu);
      return emit({ verb: 3, frame: null, sub: null, screen: null, via: 'BaseFrame::ReturnFrame @0x4a138', back: true });
    },
    /** In-game system menu (`SelectSystemMenu @0x97128`). */
    systemMenuEntry(index, { saveExists = false } = {}) {
      const entry = ROP4_SYSTEM_MENU[index];
      if (!entry) throw new RangeError(`systemMenuEntry: unknown entry ${String(index)}`);
      if (entry.role === 'resume') return emit({ action: 'resume', via: 'SelectSystemMenu default @0x97160' });
      if (entry.gate === 'save-exists' && !saveExists) {
        throw new Error('systemMenuEntry: save slots need a save file');
      }
      if (entry.frame === 1) {
        state.stack = [];
        setFrame(1, 0, 'main');
        return emit({ ...pushTransition(1, 0, 'SelectSystemMenu quit @0x97244 (StopSound @0xc9570 first)'), entry: index });
      }
      state.stack.push({ frame: state.frame, sub: state.sub });
      setFrame(entry.frame, entry.sub, entry.role);
      return emit({ ...pushTransition(entry.frame, entry.sub, `SelectSystemMenu @${entry.addr}`), entry: index });
    },

    /**
     * [p4-H3] `QuickSave::QuickQuit @0xc59ac` — the ending's save-and-leave
     * tail (`QuickSave::Touch_Proc @0xc5aa8` releases through
     * `NormalSave_Free @0xc5964` + QuickQuit, whose FS+0x10/mot walk lands
     * the ChangeFrame arms `@0xc5a30`/`@0xc5a54+`): the game frame stack
     * clears to the MenuFrame (1,0) title. The host runs this for the
     * QuickSave frame's tap (and the system-menu Title row's quit); the
     * ending's profile store is the host's other leg (P4-H4 seam).
     */
    quickQuitToTitle({ via = 'QuickSave::QuickQuit @0xc59ac -> ChangeFrame @0xc5a30/@0xc5a54' } = {}) {
      state.stack = [];
      state.popup = null;
      state.choice = null;
      setFrame(1, 0, 'main');
      return emit({ ...pushTransition(1, 0, via), quit: 'quick-save' });
    },
  };

  return driver;
}
