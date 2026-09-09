/** RoP4 (game pack 4) KEYWORD frame paint — the 7_COLLEC_KEY page ((2,7)/(5,7))
 *  and its CollectDetail (2,6) detail page.
 *
 *  THE keyword-frame path for the port: pure plan builder + the ONE staged
 *  pixel painter (the achievement bar); no DOM, no VM import, no fs, no image
 *  is opened anywhere. notebook.js RE-EXPORTS this module (one path); its own
 *  `buildKeywordFrame` stays the defect-pinned legacy host model (pinned
 *  green by tests/rop4-keyword-frame-faithful.test.js DEFECT 1..5 and
 *  tests/rop4-named-chrome-faithful.test.js). The native counterpart is the
 *  `Keyword` frame (ctor @0xa6f70, uiScene `7_COLLEC_KEY`, spec
 *  `.analysis/rop4/spec-content/keyword-frame.md`):
 *
 *  - 200 keyword ids (writer guard `<= 199 @0x90494`); 4 category tabs 9..12
 *    -> `KW_TabInit @0xa59c0` (`sub r3,r1,#9 @0xa59c8`, `cmp r3,#3 @0xa59d8`,
 *    PC+8 table base `0xa59e4`): comp 9 -> tabIdx 3 ALL (total gd+0x193e),
 *    comp 10 -> tabIdx 0 (gd+0x1938), comp 11 -> 1 (gd+0x193a), comp 12 -> 2
 *    (gd+0x193c); each body loads the UNDECODED string-bank title 0xc2..0xc5
 *    (@0x77748 family, named-chrome-faithful.md) — id carried, text fails
 *    closed by name. Init @0xa6d1c starts on tab 9 (`mov r1,#3 @0xa6e44 ->
 *    KW_SetTabIndex @0xa46f4 [frame,#0x84]`, `KW_TabInit(9) @0xa6e5c`).
 *  - ACTIVE LIST (`GameData + 0x13e`, halfwords written sequentially by
 *    GetKeywordType @0x904c0 / GetCountAllKeywordType @0x905c4, `strh r7,
 *    [gd+0x138+6+idx*2] @0x9058c`): ids in catalog (ascending) order whose
 *    CATEGORY BYTE (row +1, `ldrsb r2,[r2,#1] @0x90570`) matches the tab;
 *    tabIdx 3 = all 200. In the served bundle that byte is the column the
 *    stager named `flagA` (CSV 5 layout b0=episode b1=category b2=room
 *    b3 b4=imgIdx — content.json keywords rows); `tab` (column +0) is the
 *    EPISODE id (feeds the strip room-line tail @0xa507c-@0xa50d4, NOT the
 *    tab filter). Data proof: category values are exactly {0,1,2} summing to
 *    the 200 total (the gd+0x193e fold `add r1,ip,r1 / add r1,r1,r0
 *    @0x4ee40-@0x4ee48` holds only when every row's category is counted).
 *  - Per-cell reader/painter `KW_PageComponentSet @0xa4b48` pages 12 cells
 *    (comps 0x11..0x1c) over the active list and takes FOUR arms per the
 *    2-bit bank field (`GetSwitchKeyword @0xa4c44 -> @0x90474`):
 *      field 0 LOCKED  -> activated 1 + Action 8  (@0xa4bc8-@0xa4bf0)
 *      field 1 UNREAD  -> activated 1 + Action 1 / focused 5 (@0xa4c98/@0xa4da4)
 *      field 2 READ    -> activated 1 + Action 0 / focused 4 (@0xa4d08/@0xa4d64)
 *      field 3 UNUSED  -> unpainted, advance (@0xa4bc4 bne @0xa4bf4)
 *    THE READER IS THE BANK: every action derives from the live
 *    `keywordBytes4` field at build time, never a cache across a bank change.
 *  - BANK FOLD = the port lane (`keywordBytes4`, save4.js ROP4_SAVED_LANES,
 *    opcode 114 writes 1): `GetSwitchKeyword @0x90474` = `Get2BitSwitch
 *    @0x8fe70(gd+0x10b, id)` — `and r12,r12,#3 @0x8fe88`, `ldrb r0,[r1,r2,asr
 *    #2] @0x8fe8c` (byte = id>>2), shift `2*(3-(id&3))` (@0x8fe90-@0x8fe98),
 *    `asr r0,r0,r3 / and r0,#3 @0x8fe9c-@0x8fea0` — MSB-FIRST, identical to
 *    `keywordFieldGet` (inventory4.js). Writer `Set2BitSwitch @0x8fea8` masks
 *    `#0xc0 asr 2*(id&3)` @0x8fee0 (field 0 -> bits 7:6). Record span 0x33 B
 *    (`memset(gd+0x10b,0,0x33) @0x938e8`). READ MARK = 2 (`SetSwitchKeywordRead
 *    @0x904b8`: `mov r2,#2; b @0x90494`), written on DETAIL OPEN only
 *    (comp 16 @0xa62c4, cell 2nd tap @0xa631c, CollectDetail::PD_SetInfo
 *    @0x53fa8 — each iff the field is 1).
 *  - Paging `KW_PageSet @0xa53a0` (page struct [frame+0x7c] 0-based,
 *    effective 1-based [frame,#0x88] `strh @0xa54b8`): comp 13 (next) is
 *    ACTIVATED iff curPage*12 < max (@0xa5484; deactivated @0xa54c8) and comp
 *    14 (prev) iff curPage > 1 (@0xa54a8; deactivated @0xa54f0) — NO wrap, no
 *    clamp (mission's @0x520bc/@0x52418 wrap arms have no keyword twin).
 *    comp 16 (`04_c_boxmore`, art 49) opens CollectDetail (2,6) @0xa5efc /
 *    the second-tap arm @0xa6214; tap table @0xa5b24 (PC+8 base @0xa5b48,
 *    bound `cmp r3,#0x19` for comps 4..29).
 *  - Detail info STRIP `KW_DrawSelectKeyInfo @0xa6a20` (text 0x00645a4e
 *    @0xa6c50, outline 0x00222222 @0xa6c54; halves live `ldr [r5,#0x20]/
 *    [#0x24]; asr #1 @0xa6a68/@0xa6a6c`):
 *      number    [frame+0x8c] = ITOA(id+1, width 2) + '.' (@0xd292c `mov r1,#2
 *                @0xa500c`, strb 0x2e @0xa5020-@0xa5028) drawn W/2-86,H/2+91
 *                (@0xa6a74/@0xa6a78 -> @0x7d570)
 *      name      [frame+0x90] = strcat number + CSV+0x34 row title +8
 *                (@0xa5044-@0xa5050) drawn W/2-69,H/2+90 (@0xa6a9c/@0xa6a94)
 *      room-line [frame+0x94] = CSV+0x3c room name +4 (@0xa5070-@0xa5084)
 *                + '/' @0xa5094 + CSV+0x1c episode name `id*0x18+0xc`
 *                (@0xa507c-@0xa50d4) drawn W/2+114,H/2+90 ANCHOR 2
 *                (@0xa6ae0/@0xa6ae4/@0xa6aec `mov ip,#2` -> @0x7d9e4).
 *                NOTE: named-chrome-faithful.md calls this third slot
 *                "Page/total (count)" — the loaded words disagree: it draws
 *                [frame+0x94], the room/episode line built above. Modelled
 *                from the words, not the label. The per-tab COUNTS live in
 *                the BAR scalars ([frame,#0xa8]/[#0xaa], @0xa470c/@0xa4704).
 *  - Achievement bar `KW_DrawAchievement @0xa6348` (wrapper PostRender
 *    @0xa6b24, BL @0xa6b68): scalar = [frame,#0xaa] = per-tab OPEN count
 *    (`GetCountOpenKeywordType @0x90764`, switch != 0), total = [frame,#0xa8]
 *    = per-tab list length (`GetCountAllKeywordType @0x905c4`); pct =
 *    floor(scalar*100/total) (`smulbb r0,#0x64 @0xa63c8`, bl @0xe09dc
 *    @0xa63d0), budget = floor(pct*216/100) (`mov r3,#0xd8; mul @0xa63d4-
 *    @0xa63d8`) — the gauges job's arithmetic exactly, laid via
 *    `buildAchievementBarSegments` on the LIVE comp-8 anchor (`04_c_box` blob
 *    cell at 5836, baseX -94 / baseY -78 / 50/50 -> (106,42) at 400x240).
 *
 *  COLLECTDETAIL (2,6) — the shared detail page (same geometry the gallery
 *  job left named; `.analysis/rop4/spec-content/collectdetail.md`,
 *  keyword-frame.md §4, tests/rop4-collectdetail-faithful.test.js): scene
 *  `6_COLLEC_DTAIL` (20 comps, record df1882_0 5040..5611), PreRender opaque
 *  black @0x533a4, PostRender @0x5438c text on the LIVE halves: title
 *  (df1587_0 +8) at W/2+24,H/2-62 (@0x543ec/@0x543f0, font 0x00222222
 *  @0x547f0 / outline 0x00cbc4ba @0x547f4), room (df1591_0 +4) at
 *  W/2-76,H/2-27 (@0x5446c/@0x54470, font 0x00260b00 @0x54430), body
 *  (df1587_0 +12) at W/2-76,H/2-5 WRAP 220 (@0x544e0/@0x544e8/@0x544ec,
 *  DrawWrappedText @0x7d520 @0x544f4, font 0x00645a4e / outline 0x00222222),
 *  image `df(531 + imgIdx)_0` when row +4 != 0xff (PD_LoadPicture @0x540bc,
 *  `add #0x210 / add #3 @0x540cc-@0x540d0 -> LoadGbm(531+imgIdx) @0x540d4`;
 *  comp 13 deactivated @0x53fb0 when absent), zoom dims with alpha 0xbe
 *  (@0x54508) and centers at W/2+25,H/2 (@0x54548/@0x5454c -> @0x9e7a8) with
 *  comp 14 on top (@0x54564). Prev/next comps 11/12 walk the caller tab's
 *  active list and CLAMP at the boundaries (`Menu::MoveCur @0xab980`
 *  @0x542bc/@0x54268; no wrap, no cross-tab); back comp 14 pops
 *  ChangeFrame(3, caller=7) @0x542e4 (or dismisses the zoom @0x54098); close
 *  comp 15 ChangeFrame(4,2) @0x542a8. Each (re)open runs PD_SetInfo, which
 *  writes the READ MARK `SetSwitchKeyword(id,2) @0x90494` @0x53fa8 iff the
 *  field is 1 — detail open marks read, a bare select never does. The
 *  scene-6 frame under it (comp table, live anchors, zoom paint, touch
 *  table) is the shared `detailframe.js` helper (this module imports it).
 *
 *  Component GEOMETRY is the scene-7/scene-6 blob cell tables (record
 *  df1882_0, UISCENE_BLOB_ROP4, `at` = byte offset inside the record,
 *  re-walked and re-pinned by tests/rop4-keyword-frame-wired.test.js)
 *  resolved at the LIVE display size the caller passes: X = baseX + dx +
 *  trunc(wp*W/100), Y = baseY + dy + trunc(hp*H/100) (UI_GetComponentPosition
 *  X/Y @0x49274/@0x49238 family). Never a baked pair — at 400x240 the
 *  derivation equals the rects pinned in controls.js (comp 16 -> (267,202,
 *  76,28)); at 800x480 every anchored comp shifts exactly (+200,+120).
 *
 *  FAIL CLOSED BY NAME: every keyword surface draws wire art from the
 *  unreversed UI-auto namespace (`tag_GbmData_for_UI`, uiart.md §5 —
 *  UNRESOLVABLE, staged none): cell sprites (art 51 = df1918_0, all states),
 *  tab buttons (37/38/39/40), nav (30..33), arrows (46/47), boxmore (49),
 *  close (2), chrome (34/35/36/48), bgs (54), and on the detail page
 *  75..80/50 — plus the per-keyword ILLUSTRATION records `df(531+imgIdx)_0`
 *  (20 distinct ids over the 24 image-bearing rows; manifest kind `data`,
 *  no staged pixels under public/assets4/images). This module names each and
 *  paints NOTHING for it — no restaging (another job owns staging), no
 *  invented pixels. The only staged pixels on the frame are the achievement
 *  bar strips (df2186_0 / df2187_0 via achievement.js, expanded through the
 *  staged record path `expandStagedChild`).
 */

import {
  buildAchievementBarSegments,
  renderAchievementBar,
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
} from './achievement.js';
import { expandStagedChild } from './images.js';
import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';
// Scene-6 (2,6) detail frame: the shared comp table, live anchors and touch
// table live in detailframe.js (the collectdetail job's extraction); this
// module imports them and re-exports the two names its suites pin.
import {
  DETAILFRAME_SCENE6_BLOBS,
  blobRect,
  blobPos,
  buildDetailFrameComps,
  detailChromeFailClosed,
  detailTextAnchors,
  detailZoomGeometry,
  detailFailClosedCount,
} from './detailframe.js';
export { DETAILFRAME_SCENE6_BLOBS as KEYWORD_SCENE6_BLOBS } from './detailframe.js';
export { hitRoP4DetailFrame as hitRoP4KeywordDetail } from './detailframe.js';

/** Keyword is frame id 7 (CreateFrame sub-index 7 slot @0x97fd0 -> @0x9861c,
 *  alloc 0xcc @0x98624, ctor @0xa6f70 @0x98630, [GameImpl+0xe0] @0x98640);
 *  primary (2,7), reached sibling-replace (5,7) from CharMenu comp 5 @0x508a0. */
export const ROP4_KEYWORD_FRAME = Object.freeze({
  verb: 5, frame: 7, primary: [2, 7], cls: 'Keyword', uiScene: '7_COLLEC_KEY',
  ctor: '0xa6f70', alloc: 0xcc,
  openVia: 'CharMenu (2,4) comp 5 @0x508a0/@0x508a4 -> ChangeFrame(5,7) @0x508a8; Mission comp 5 @0x5201c; ColEnd comp 5 @0xd4598; CollectDetail comp 5 @0x541ec',
});

/** IMMEDIATE domain (keyword-frame.md §3.1): 200 ids, 12 cells/page, the
 *  0x33-byte gd+0x10b record span (`memset @0x938e8`). */
export const ROP4_KEYWORD_TOTAL = 200; // writer guard `<= 199 @0x90494` (`cmp r3,#0xc70000; bxhi`)
export const ROP4_KEYWORD_ID_MAX = 199;
export const ROP4_KEYWORD_CELLS_PER_PAGE = 12; // comps 0x11..0x1c (KW_PageComponentSet @0xa4b48, 12 cells from comp 0x11 @0xa4bac)
export const ROP4_KEYWORD_BANK_BYTES = 0x33; // 51 bytes = 204 2-bit fields at gd+0x10b
export const ROP4_KEYWORD_READ_MARK = 2; // SetSwitchKeywordRead @0x904b8 (mov r2,#2)

/**
 * KW_TabInit @0xa59c0 contract (PC+8 table base 0xa59e4): press comp -> tabIdx.
 * `strId` is the UNDECODED string-bank title (0xc2..0xc5); totals ride the
 * gd+0x1938/3a/3c/3e counts computed from the served catalog (§2.2 fold).
 */
export const ROP4_KW_TAB_BUTTONS = Object.freeze([
  Object.freeze({ comp: 9, tab: 3, id: 'tep_all', label: '04_c_tep_all', strId: 0xc2, body: 0xa5b04, sfx: 1622, art: 37 }),
  Object.freeze({ comp: 10, tab: 0, id: 'tep_k01', label: '04_c_tep_k01', strId: 0xc3, body: 0xa5aec, sfx: 1622, art: 38 }),
  Object.freeze({ comp: 11, tab: 1, id: 'tep_k02', label: '04_c_tep_k02', strId: 0xc4, body: 0xa5ad4, sfx: 1622, art: 39 }),
  Object.freeze({ comp: 12, tab: 2, id: 'tep_k03', label: '04_c_tep_k03', strId: 0xc5, body: 0xa59f4, sfx: 1622, art: 40 }),
]);

/** Sibling nav comps (onReleasedComponent @0xa5b24 arms); comp 5 = self no-op
 *  (@0xa5c18, resets the pressed comp via KW_SetPressComponentIdx(-1) @0xa46e4).
 *  All nav/tab/arrow/detail taps share SFX 0x656 (1622) @0xa5c4c-style arms;
 *  close is 0x652 (1618) @0xa5c00. */
export const ROP4_KW_NAV = Object.freeze({
  4: Object.freeze({ to: [5, 4], screen: 'ProfileBase', addr: 0xa5c24, sfx: 1622, sfxAddr: 0xa5c4c }),
  5: Object.freeze({ noop: true, addr: 0xa5c18 }),
  6: Object.freeze({ to: [5, 8], screen: 'ColEnd', addr: 0xa5c64, sfx: 1622, sfxAddr: 0xa5c2c }),
  7: Object.freeze({ to: [5, 9], screen: 'Mission', addr: 0xa5c70, sfx: 1622, sfxAddr: 0xa5c2c }),
});

/** No-op framed comps (table slots -> @0xa5c18 default: box 8, scrollbar 15). */
export const ROP4_KW_NOOP_COMPS = Object.freeze([5, 8, 15]);

/** Page comps: 13 next (@0xa5d08 arm), 14 prev (@0xa5e24 arm) — activated per
 *  the KW_PageSet guards, NO wrap (unlike mission @0x520bc/@0x52418). */
export const ROP4_KW_PAGE_COMPS = Object.freeze({ next: 13, prev: 14 });

/** Detail open comp 16 (@0xa5eb4 arm -> ChangeFrame(2,6) @0xa5efc, SFX 1622
 *  @0xa5f3c, read mark @0xa62c4 iff field 1). */
export const ROP4_KW_DETAIL_COMP = 16;

/** Cell select SFX 0x66a (1642) @0xa60f4/@0xa60f8; detail (2nd) tap SFX 0x656
 *  @0xa620c/@0xa6214 (+ read mark @0xa631c iff field 1). */
export const ROP4_KW_CELL_SFX = Object.freeze({ select: 1642, selectAddr: 0xa60f8 });
export const ROP4_KW_DETAIL_SFX = Object.freeze({ id: 1622, addr: 0xa5f3c });

/** Close comp 29: ChangeFrame(4,0) @0xa5be8 / (in-game alt) @0xa6130 (4,2),
 *  SFX 0x652 (1618) @0xa5bf8/@0xa5c00. The title-side mount takes (4,0). */
export const ROP4_KW_BACK = Object.freeze({
  comp: 29, verb: 4, sub: 0,
  via: 'ChangeFrame(4,0) TopState @0xa5be8 (arm @0xa5bb0), SFX 0x652 @0xa5c00 (mov r1,#0x650; add r1,#2)',
  altArms: Object.freeze({ gameContext: { to: [4, 2], addr: 0xa6130 } }),
});

/** The strip colours (CONSTANT-RAM pool, named-chrome-faithful.md §1.1):
 *  text 0x00645a4e @0xa6c50, outline 0x00222222 @0xa6c54. */
export const ROP4_KW_STRIP_COLORS = Object.freeze({
  text: 0x00645a4e, outline: 0x00222222, textAddr: 0xa6c50, outlineAddr: 0xa6c54,
});

/** The CollectDetail (2,6) pool (keyword-frame.md §4.2). */
export const ROP4_KEYWORD_DETAIL_COLORS = Object.freeze({
  title: Object.freeze({ font: 0x00222222, outline: 0x00cbc4ba }),
  room: Object.freeze({ font: 0x00260b00, outline: 0x00222222, fontAddr: 0x54430 }),
  body: Object.freeze({ font: 0x00645a4e, outline: 0x00222222 }),
  zoomDimAlpha: 0xbe, zoomDimAddr: 0x54508,
  opaqueBlack: 0xff000000, blackAddr: 0x533a4,
});

/** Per-keyword illustration records: df(531 + imgIdx)_0 (@0x540cc-@0x540d4). */
export const ROP4_KEYWORD_IMAGE_BASE = 531; // `add r0,r5,#0x210; add r0,#3` = 0x213
export const ROP4_KEYWORD_IMAGE_ABSENT = 0xff; // row +4 == 0xff -> comp 13 deactivated @0x53fb0

/** Fail-closed registry (uiart.md §5: UI-auto namespace UNRESOLVABLE — same
 *  records the gallery/mission jobs name, same rule). */
const KEYWORD_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

/** Undecoded UI string bank (named-chrome-faithful.md): ids decoded, strings
 *  not — fail closed by name, the plan carries the id only. */
const KEYWORD_TEXT_REASON
  = 'UI string bank @0x77748 UNDECODED for this id (named-chrome-faithful.md) — id carried, no invented string';

/** Detail illustration records: named, no staged pixels (defect-5 fix: the
 *  id mapping IS reversed — only the pixels are not). */
const KEYWORD_IMAGE_REASON
  = 'illustration record UNSTAGED (manifest kind data, no pixels under public/assets4/images) — id mapping reversed (df(531+imgIdx)_0 @0x540d4), pixels fail closed by name';

function fail(msg) {
  throw new Error(`rop4 keyword: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint
 *  (KW_DrawSelectKeyInfo `ldr r1,[r5,#0x20]; asr r1,r1,#1 @0xa6a5c-@0xa6a68`). */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 keyword: live display {w,h} required — DEVICE-DERIVED halves (@0xa6a68 asr #1), never baked');
  }
  return { w, h };
}

/**
 * Scene-7 (7_COLLEC_KEY) blob cell table — record df1882_0 (manifest index
 * 980, UISCENE_BLOB_ROP4), byte offsets 5611..6545, 32 components (indices
 * 0..31). CONSTANT-RAM values re-walked byte-exact from the record and
 * re-pinned by tests/rop4-keyword-frame-wired.test.js (the 400x240 derivation
 * equals the controls.js keyword rects: comp 16 -> (267,202,76,28)).
 */
export const KEYWORD_SCENE7_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([5611, 6545]),
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 5627, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 1, at: 5646, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 2, at: 5671, label: '04_c_keybg', x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 3, at: 5693, label: '04_c_chain', x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 4, at: 5715, label: '04_c_m_pro', x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: { dx: 2, dy: 3, w: 45, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 5, at: 5745, label: '04_c_m_key', x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: { dx: 3, dy: 8, w: 44, h: 25 }, role: 'nav-self' }),
    Object.freeze({ comp: 6, at: 5775, label: '04_c_m_end', x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: { dx: 3, dy: 5, w: 44, h: 23 }, role: 'nav' }),
    Object.freeze({ comp: 7, at: 5805, label: '04_c_m_miss', x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: { dx: 4, dy: 4, w: 44, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 8, at: 5836, label: '04_c_box', x: -94, y: -78, wp: 50, hp: 50, art: 36, frame: null, role: 'bar-anchor' }),
    Object.freeze({ comp: 9, at: 5856, label: '04_c_tep_all', x: -82, y: -72, wp: 50, hp: 50, art: 37, frame: { dx: -9, dy: -4, w: 55, h: 27 }, role: 'tab' }),
    Object.freeze({ comp: 10, at: 5888, label: '04_c_tep_k01', x: -29, y: -72, wp: 50, hp: 50, art: 38, frame: { dx: -5, dy: -4, w: 57, h: 27 }, role: 'tab' }),
    Object.freeze({ comp: 11, at: 5920, label: '04_c_tep_k02', x: 28, y: -71, wp: 50, hp: 50, art: 39, frame: { dx: -2, dy: -4, w: 55, h: 26 }, role: 'tab' }),
    Object.freeze({ comp: 12, at: 5952, label: '04_c_tep_k03', x: 92, y: -72, wp: 50, hp: 50, art: 40, frame: { dx: -8, dy: -3, w: 57, h: 26 }, role: 'tab' }),
    Object.freeze({ comp: 13, at: 5984, label: '04_c_box_nex', x: 139, y: 14, wp: 50, hp: 50, art: 46, frame: { dx: -2, dy: -20, w: 24, h: 70 }, role: 'page-next' }),
    Object.freeze({ comp: 14, at: 6016, label: '04_c_box_pre', x: -107, y: 16, wp: 50, hp: 50, art: 47, frame: { dx: -2, dy: -22, w: 24, h: 66 }, role: 'page-prev' }),
    Object.freeze({ comp: 15, at: 6048, label: '04_c_scrollbar', x: -84, y: 78, wp: 50, hp: 50, art: 48, frame: null, role: 'chrome-noop' }),
    Object.freeze({ comp: 16, at: 6074, label: '04_c_boxmore', x: 121, y: 84, wp: 50, hp: 50, art: 49, frame: { dx: -54, dy: -2, w: 76, h: 28 }, role: 'detail-open' }),
    Object.freeze({ comp: 17, at: 6106, label: '04_c_key01', x: -82, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -2, dy: 5, w: 32, h: 51 }, role: 'cell' }),
    Object.freeze({ comp: 18, at: 6136, label: '04_c_key02', x: -44, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 51 }, role: 'cell' }),
    Object.freeze({ comp: 19, at: 6166, label: '04_c_key03', x: -6, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 51 }, role: 'cell' }),
    Object.freeze({ comp: 20, at: 6196, label: '04_c_key04', x: 32, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 51 }, role: 'cell' }),
    Object.freeze({ comp: 21, at: 6226, label: '04_c_key05', x: 70, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -7, dy: 5, w: 36, h: 52 }, role: 'cell' }),
    Object.freeze({ comp: 22, at: 6256, label: '04_c_key06', x: 108, y: -32, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 33, h: 52 }, role: 'cell' }),
    Object.freeze({ comp: 23, at: 6286, label: '04_c_key07', x: -82, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -2, dy: 4, w: 32, h: 52 }, role: 'cell' }),
    Object.freeze({ comp: 24, at: 6316, label: '04_c_key08', x: -44, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 50 }, role: 'cell' }),
    Object.freeze({ comp: 25, at: 6346, label: '04_c_key09', x: -6, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 50 }, role: 'cell' }),
    Object.freeze({ comp: 26, at: 6376, label: '04_c_key10', x: 32, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 5, w: 35, h: 50 }, role: 'cell' }),
    Object.freeze({ comp: 27, at: 6406, label: '04_c_key11', x: 70, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -7, dy: 6, w: 36, h: 49 }, role: 'cell' }),
    Object.freeze({ comp: 28, at: 6436, label: '04_c_key12', x: 108, y: 24, wp: 50, hp: 50, art: 51, frame: { dx: -6, dy: 6, w: 33, h: 50 }, role: 'cell' }),
    Object.freeze({ comp: 29, at: 6466, label: '00_c_close', x: 138, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -8, dy: -2, w: 31, h: 32 }, role: 'back' }),
    Object.freeze({ comp: 30, at: 6496, label: '03_i_btn_next', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 31, at: 6521, label: '03_i_btn_pre', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
  ]),
});

// Scene-6 (6_COLLEC_DTAIL) blob cell table: MOVED to detailframe.js
// (DETAILFRAME_SCENE6_BLOBS, re-exported above as KEYWORD_SCENE6_BLOBS).

/** u8 2-bit bank guard (lane input, gd+0x10b record span 0x33 @0x938e8; an
 *  empty lane is the fresh-run state — every field reads 0, `memset @0x938e8`). */
function checkBank(bank) {
  if (!Array.isArray(bank) || bank.length > ROP4_KEYWORD_BANK_BYTES) {
    fail(`need the live keywordBytes4 lane (<= 0x33 = ${ROP4_KEYWORD_BANK_BYTES} B, the gd+0x10b record span; memset @0x938e8), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) fail('keywordBytes4 bytes must be u8');
  }
  return bank;
}

/**
 * Port fold of `GameData::GetSwitchKeyword @0x90474` -> `Get2BitSwitch @0x8fe70`
 * over the gd+0x10b bank: byte = id>>2 (`ldrb r0,[r1,r2,asr #2] @0x8fe8c`),
 * shift = 2*(3-(id&3)) (@0x8fe90-@0x8fe98) — MSB-FIRST (id&3==0 occupies bits
 * 7:6, `Set2BitSwitch` masks `#0xc0 asr 2*(id&3)` @0x8fe9c-@0x8fee0). Guard
 * id <= 199 (`cmp r3,#0xc70000 / bxhi @0x90498-@0x904a0`). Value 0..3:
 * 0 locked, 1 unread, 2 READ (mark @0x904b8), 3 unused. Identical arithmetic
 * to `keywordFieldGet` (inventory4.js — the committed VM-side fold).
 */
export function getRoP4KeywordSwitch(bank, id) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_KEYWORD_ID_MAX) {
    fail(`keyword id ${String(id)} outside 0..${ROP4_KEYWORD_ID_MAX} (guard @0x90494)`);
  }
  return ((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3;
}

/**
 * Port fold of `SetSwitchKeyword @0x90494` / `SetSwitchKeywordRead @0x904b8`
 * (the @0x8fea8 byte-mask arithmetic). In place — the caller's lane IS the
 * bank; tests and the host build the synthetic/live bank through it, never
 * by hand-baked bytes. Out-of-guard writes throw (native bxhi drop @0x904a0
 * becomes a fail-closed, same choice as the mission fold).
 */
export function setRoP4KeywordSwitch(bank, id, value) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_KEYWORD_ID_MAX) {
    fail(`keyword id ${String(id)} outside 0..${ROP4_KEYWORD_ID_MAX} (guard @0x90494; native bxhi-drops @0x904a0, the port fails closed)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) fail(`value ${String(value)} outside the 2-bit field 0..3 (@0x8fe70)`);
  const index = id >> 2;
  while (bank.length <= index) bank.push(0);
  const shift = 2 * (3 - (id & 3));
  bank[index] = (bank[index] & ~(3 << shift) & 0xff) | ((value & 3) << shift);
  return bank[index];
}

function requireCatalog(keywords) {
  if (!Array.isArray(keywords) || keywords.length !== ROP4_KEYWORD_TOTAL) {
    fail(`need the served ${ROP4_KEYWORD_TOTAL}-row keyword catalog (CSV 5 df1587_0 via content.json), got ${Array.isArray(keywords) ? keywords.length : typeof keywords}`);
  }
  return keywords;
}

/**
 * Active-list fold (`GameData + 0x13e`, GetKeywordType @0x904c0 /
 * GetCountAllKeywordType @0x905c4): catalog (ascending-id) order, filtered
 * on the CATEGORY byte row+1 (`ldrsb r2,[r2,#1] @0x90570`, the served
 * `flagA` column); tabIdx 3 (ALL) takes every id. A mismatch against the
 * gd+0x1938/3a/3c/3e count fold (categories outside {0,1,2}) fails closed.
 */
export function roP4KeywordTabList(keywords, tab) {
  const spec = ROP4_KW_TAB_BUTTONS.find((t) => t.tab === tab);
  if (!spec) fail(`tab ${String(tab)} outside KW_TabInit modes 0..3 (@0xa59e4 table)`);
  requireCatalog(keywords);
  const list = [];
  for (const row of keywords) {
    if (!row || !Number.isInteger(row.flagA) || row.flagA < 0 || row.flagA > 2) {
      fail(`keyword row ${String(row?.id)} category (row+1) ${String(row?.flagA)} outside 0..2 — the gd+0x193e fold (@0x4ee40-@0x4ee48) needs every row counted`);
    }
    if (spec.tab === 3 || row.flagA === spec.tab) list.push(row.id);
  }
  return list;
}

/** Per-tab counts: total = list length ([frame,#0xa8] @0x905c4) and open =
 *  ids with the bank field != 0 ([frame,#0xaa], GetCountOpenKeywordType
 *  @0x90764 — the bar scalars). READER is the bank: recompute per call. */
export function roP4KeywordCounts(bank, list) {
  let open = 0;
  for (const id of list) {
    if (getRoP4KeywordSwitch(bank, id) !== 0) open += 1; // addne @0x90764 loop
  }
  return Object.freeze({ total: list.length, open });
}

/** `%02d.`-equivalent strip number (@0xa500c ITOA width 2 + '.' @0xa5020). */
export function roP4KeywordNumberText(id) {
  return `${String(id + 1).padStart(2, '0')}.`;
}

/**
 * The KEYWORD page at the LIVE display size. `bank` = the live keywordBytes4
 * lane (READER input — gd+0x10b); `tab` = 0..3 KW_TabInit modes; `page` =
 * 1-based (effective [frame,#0x88] `strh @0xa54b8`); `selected` = selected
 * list index or null ([frame,#0x8a]-style host cursor; the strip draws from
 * it); `keywords`/`rooms`/`chars` = served catalog rows (df1587_0 / df1591_0
 * / df1585_0).
 */
export function buildRoP4KeywordPage({ w, h, bank, tab = 3, page = 1, selected = null, keywords, rooms = null, chars = null } = {}) {
  const display = requireDisplay(w, h);
  checkBank(bank);
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) fail(`tab ${String(tab)} outside KW_TabInit modes 0..3 (@0xa59c8 sub #9 / cmp #3 @0xa59d8)`);
  if (!Number.isInteger(page) || page < 1) fail(`page ${String(page)} below the 1-based effective page ([frame,#0x88] @0xa54b8)`);
  requireCatalog(keywords);
  const spec = ROP4_KW_TAB_BUTTONS.find((t) => t.tab === tab);
  const list = roP4KeywordTabList(keywords, tab);
  const counts = roP4KeywordCounts(bank, list);
  const pageCount = Math.max(1, Math.ceil(list.length / ROP4_KEYWORD_CELLS_PER_PAGE));
  const pageClamped = Math.min(page, pageCount); // past the last page there are no cells to paint (@0xa53f4-@0xa5420 guard region)

  const byComp = Object.fromEntries(KEYWORD_SCENE7_BLOBS.comps.map((c) => [c.comp, c]));
  const comps = KEYWORD_SCENE7_BLOBS.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: KEYWORD_SCENE7_BLOBS.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      artFailClosed: `${c.label}: ${KEYWORD_ART_REASON}`,
    });
  });

  const cells = [];
  for (let k = 0; k < ROP4_KEYWORD_CELLS_PER_PAGE; k += 1) {
    const c = byComp[0x11 + k];
    const listIndex = (pageClamped - 1) * ROP4_KEYWORD_CELLS_PER_PAGE + k;
    const inRange = listIndex < list.length;
    const id = inRange ? list[listIndex] : null;
    const field = inRange ? getRoP4KeywordSwitch(bank, id) : null;
    const focused = inRange && selected === listIndex;
    // KW_PageComponentSet @0xa4b48 arms: 0 -> 8 (@0xa4bec); 1 -> 1/5 (@0xa4c98/@0xa4da4);
    // 2 -> 0/4 (@0xa4d08/@0xa4d64); 3 -> UNPAINTED (@0xa4bc4 bne @0xa4bf4) — the cell
    // leaves the prior frame: the model surfaces deactivated, no invented art.
    const action = !inRange ? null
      : field === 0 ? 8
        : field === 1 ? (focused ? 5 : 1)
          : field === 2 ? (focused ? 4 : 0)
            : null;
    const activated = inRange && field !== 3;
    const row = inRange ? keywords[id] : null;
    cells.push(Object.freeze({
      cell: k,
      comp: 0x11 + k,
      label: c.label,
      blobAt: c.at,
      rect: blobRect(c, display),
      listIndex: inRange ? listIndex : null,
      id,
      field,
      activated,
      action,
      selected: focused,
      subject: field === 1 || field === 2 ? row.subject : null,
      imgIdx: row ? row.imgIdx : null,
      imgRecord: row && row.imgIdx !== null && row.imgIdx !== ROP4_KEYWORD_IMAGE_ABSENT
        ? `df${ROP4_KEYWORD_IMAGE_BASE + row.imgIdx}_0` : null, // defect-5 fix: the mapping IS the formula @0x540cc-@0x540d4
      artFailClosed: activated
        ? `${c.label} (art 51, action ${action}): ${KEYWORD_ART_REASON}`
        : `comp ${0x11 + k} ${c.label} ${inRange ? 'field 3 unpainted (@0xa4bf4)' : 'past the tab list — nothing to draw'}`,
    }));
  }

  const tabs = ROP4_KW_TAB_BUTTONS.map((t) => {
    const tList = roP4KeywordTabList(keywords, t.tab);
    const tCounts = roP4KeywordCounts(bank, tList);
    return Object.freeze({
      comp: t.comp,
      tab: t.tab,
      id: t.id,
      label: t.label,
      strId: t.strId,
      sfx: t.sfx,
      active: t.tab === tab,
      total: tCounts.total, // gd+0x1938/3a/3c/3e fold
      open: tCounts.open, // GetCountOpenKeywordType @0x90764
      rect: blobRect(byComp[t.comp], display),
      x: blobPos(byComp[t.comp], display).x,
      y: blobPos(byComp[t.comp], display).y,
      art: t.art,
      title: null,
      titleFailClosed: `tab title text 0x${t.strId.toString(16)}: ${KEYWORD_TEXT_REASON} (KW_TabInit loads getString(0x${t.strId.toString(16)}))`,
      artFailClosed: `${t.label}: ${KEYWORD_ART_REASON}`,
    });
  });

  const nav = Object.keys(ROP4_KW_NAV).map((comp) => Object.freeze({
    comp: Number(comp),
    ...ROP4_KW_NAV[Number(comp)],
    label: byComp[Number(comp)].label,
    rect: blobRect(byComp[Number(comp)], display),
    artFailClosed: `${byComp[Number(comp)].label}: ${KEYWORD_ART_REASON}`,
  }));

  const anchor = blobPos(byComp[8], display); // UI_GetComponentPositionX/Y on comp 8 @0x49274/@0x49238
  const achievement = Object.freeze({
    ...buildAchievementBarSegments({ scalar: counts.open, total: counts.total, anchorX: anchor.x, anchorY: anchor.y }),
    frame: 'keyword',
    scalar: counts.open, // [frame,#0xaa] — per-tab open count, NOT the legacy global known/200
    total: counts.total, // [frame,#0xa8] — per-tab list length
    anchorX: anchor.x,
    anchorY: anchor.y,
    blobAt: byComp[8].at,
    anchorLabel: byComp[8].label,
    fillAsset: ACHIEVEMENT_BAR_FILL_ASSET,
    tailAsset: ACHIEVEMENT_BAR_TAIL_ASSET,
    via: 'KW_DrawAchievement @0xa6348: smulbb *100 @0xa63c8 / bl @0xe09dc, budget *216 @0xa63d4-@0xa63d8 (gauges arithmetic); resolver planAchievementBarForFrame("keyword") is the legacy global-known/200 form — this frame needs the LIVE anchor + per-tab pair, so it composes the same segment helper',
    drawOrder: 'after frame chrome, before the 12 cells — PostRender @0xa6b24 wrapper BL @0xa6b68 (while draw state 1 is live, achievement.js anchor table)',
  });

  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  const selId = selected !== null && selected >= 0 && selected < list.length ? list[selected] : null;
  const selRow = selId === null ? null : keywords[selId];
  const roomName = selRow && Array.isArray(rooms) ? rooms.find((r) => r.id === selRow.roomIdx)?.name ?? null : null;
  const episodeName = selRow && Array.isArray(chars) ? chars.find((r) => r.id === selRow.tab)?.job ?? null : null;
  const strip = Object.freeze({
    gate: 'drawn with a selection (buffers [frame+0x8c]/0x90/0x94 built by KW_SetKeyInfo @0xa4f3c @0xa5d68/@0xa5eac/@0xa60ec/@0xa6a04)',
    colors: ROP4_KW_STRIP_COLORS,
    number: selId === null ? null : Object.freeze({
      slot: 'number', text: roP4KeywordNumberText(selId), id: selId,
      x: liveHalfW - 0x56, y: liveHalfH + 0x5b, // W/2-86,H/2+91 (@0xa6a74/@0xa6a78)
      addr: '@0xa6a70 ldr r3,[r6,#0x8c] -> @0x7d570',
    }),
    name: selId === null ? null : Object.freeze({
      slot: 'name', text: selRow.subject,
      x: liveHalfW - 0x45, y: liveHalfH + 0x5a, // W/2-69,H/2+90 (@0xa6a9c/@0xa6a94)
      addr: '@0xa6a88 ldr r3,[r6,#0x90] (strcat number+CSV+0x34 row+8 @0xa5044-@0xa5050) -> @0x7d570',
    }),
    roomline: selId === null ? null : Object.freeze({
      slot: 'roomline',
      text: roomName === null ? null : roomName + '/' + (episodeName ?? ''),
      room: roomName,
      episode: episodeName,
      x: liveHalfW + 0x72, y: liveHalfH + 0x5a, anchor: 2, // W/2+114,H/2+90 anchor 2 (@0xa6ae0/@0xa6ae4/@0xa6aec)
      addr: '@0xa6ac0 ldr r4,[r6,#0x94] (room@CSV+0x3c+4 / @0xa5094 / episode@CSV+0x1c+0xc) -> @0x7d9e4',
      namedNote: 'named-chrome-faithful.md labels this slot "Page/total (count)" — the loaded words draw [frame+0x94] (the room/episode line); counts ride the bar scalars instead',
    }),
    description: selId === null ? null : Object.freeze({
      slot: 'description', text: selRow.dsc,
      x: liveHalfW - 0x4f, y: liveHalfH + 0x5a, // W/2-79,H/2+90 (PostRender @0xa6ba8/@0xa6bb4)
      addr: 'Keyword::PostRender @0xa6b24 (CSV+0x34 row+12 body)',
    }),
  });

  const arrows = Object.freeze({
    next: Object.freeze({
      comp: 13, label: byComp[13].label,
      rect: blobRect(byComp[13], display),
      active: pageClamped < pageCount, // @0xa5474-@0xa5488 (curPage*12 < max -> activated 1 @0xa5484; else @0xa54c8)
      via: 'KW_PageSet @0xa53a0: cmp curPage*12,max @0xa5474 -> UI_SetComponentActivated(13,1) @0xa5484 / (13,0) @0xa54cc',
      artFailClosed: `${byComp[13].label}: ${KEYWORD_ART_REASON}`,
    }),
    prev: Object.freeze({
      comp: 14, label: byComp[14].label,
      rect: blobRect(byComp[14], display),
      active: pageClamped > 1, // @0xa5494-@0xa54ac (curPage > 1 -> activated 1 @0xa54a8; else @0xa54ec)
      via: 'KW_PageSet @0xa53a0: cmp #1 @0xa5498 -> UI_SetComponentActivated(14,1) @0xa54a8 / (14,0) @0xa54f0 — NO wrap (mission @0x520bc/@0x52418 has no keyword twin)',
      artFailClosed: `${byComp[14].label}: ${KEYWORD_ART_REASON}`,
    }),
  });

  const detailOpen = Object.freeze({
    comp: ROP4_KW_DETAIL_COMP,
    label: byComp[16].label,
    rect: blobRect(byComp[16], display),
    count: Object.freeze({ current: pageClamped, max: pageCount, sep: '/', sepAddr: 0xa5094 }),
    sfx: ROP4_KW_DETAIL_SFX.id,
    via: '04_c_boxmore @0xa5eb4 -> ChangeFrame(2,6) @0xa5efc/@0xa5f04 (SFX 0x656 @0xa5f3c; read mark @0xa62c4 iff field 1)',
    artFailClosed: `${byComp[16].label} (art 49 df1902_0): ${KEYWORD_ART_REASON}`,
  });

  const back = Object.freeze({
    ...ROP4_KW_BACK,
    label: byComp[29].label,
    rect: blobRect(byComp[29], display),
    artFailClosed: `${byComp[29].label} (art 2 df1886_0): ${KEYWORD_ART_REASON}`,
  });

  return Object.freeze({
    kind: 'rop4-keyword',
    frame: 'keyword',
    ...ROP4_KEYWORD_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint (@0xa6a68 asr #1) — never baked' }),
    tab,
    tabId: spec.id,
    tabComp: spec.comp,
    tabStrId: spec.strId,
    total: counts.total,
    open: counts.open,
    bankBytes: [...bank],
    page: pageClamped,
    pageRequested: page,
    pageCount,
    cellsPerPage: ROP4_KEYWORD_CELLS_PER_PAGE,
    list: Object.freeze([...list]),
    selected,
    comps: Object.freeze(comps),
    cells: Object.freeze(cells),
    tabs: Object.freeze(tabs),
    nav: Object.freeze(nav),
    arrows,
    detailOpen,
    back,
    strip,
    achievement,
    chromeFailClosed: Object.freeze([0, 1, 2, 3, 8, 15, 30, 31].map((comp) => Object.freeze({
      comp,
      label: byComp[comp].label,
      rect: byComp[comp].frame === null ? null : blobRect(byComp[comp], display),
      art: byComp[comp].art,
      reason: KEYWORD_ART_REASON,
    }))),
    textFailClosed: Object.freeze(tabs.map((t) => t.titleFailClosed)),
  });
}

/**
 * The KEYWORD detail page (`CollectDetail (2,6)`) for a keyword caller
 * (return marker caller=7): title/room/body from the served CSV rows at the
 * live PostRender @0x5438c anchors, image id df(531+imgIdx)_0 (pixels fail
 * closed — unstaged), clamped prev/next over the caller tab's active list.
 */
export function buildRoP4KeywordDetail({ w, h, row, rooms = null, chars = null, listIndex = 0, total = 1, zoomed = false, field = null } = {}) {
  const display = requireDisplay(w, h);
  if (!row || !Number.isInteger(row.id)) fail('row must be a served keyword catalog row (CSV 5 df1587_0)');
  if (!Number.isInteger(listIndex) || listIndex < 0 || listIndex >= total) {
    fail(`listIndex ${String(listIndex)} outside the caller tab list 0..${total - 1} (gd+0x13e — clamp to the tab, no wrap, no cross-tab)`);
  }
  const byComp = Object.fromEntries(DETAILFRAME_SCENE6_BLOBS.comps.map((c) => [c.comp, c]));
  const comps = buildDetailFrameComps(display, DETAILFRAME_SCENE6_BLOBS, KEYWORD_ART_REASON);

  const anchors = detailTextAnchors(display);
  const zoomGeo = detailZoomGeometry(display);
  const roomName = Array.isArray(rooms) ? rooms.find((r) => r.id === row.roomIdx)?.name ?? null : null;
  const hasImage = row.imgIdx !== null && row.imgIdx !== undefined && row.imgIdx !== ROP4_KEYWORD_IMAGE_ABSENT;

  return Object.freeze({
    kind: 'rop4-keyword-detail',
    frame: 'CollectDetail',
    changeFrame: Object.freeze([2, 6]),
    caller: 7,
    uiScene: '6_COLLEC_DTAIL',
    ctor: '0x54e88', alloc: 0xe8,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint (PostRender @0x543b0/@0x543b4 ldr [#0x24]/[#0x20]) — never baked' }),
    id: row.id,
    field, // the bank field at open (READ-mark gate evidence; the write itself is the controller's, @0x53fa8)
    listIndex,
    total,
    prevActive: listIndex > 0, // comp 11 @0xab980(-1) @0x542bc — clamp at the tab head
    nextActive: listIndex < total - 1, // comp 12 @0xab980(+1) @0x54268 — clamp at the tab tail
    texts: Object.freeze({
      title: Object.freeze({
        text: row.subject,
        x: anchors.title.x, y: anchors.title.y, // W/2+24,H/2-62 (@0x543ec/@0x543f0)
        source: 'CSVData+0x34 row+8 (df1587_0)',
        colors: ROP4_KEYWORD_DETAIL_COLORS.title,
        via: 'str r0,[r7,#8] @0x4ed94; DrawTextOutline @0x5441c',
      }),
      room: Object.freeze({
        text: roomName,
        x: anchors.header.x, y: anchors.header.y, // W/2-76,H/2-27 (@0x5446c/@0x54470)
        source: 'CSVData+0x3c row+4 (df1591_0 stride 12)',
        colors: ROP4_KEYWORD_DETAIL_COLORS.room,
      }),
      body: Object.freeze({
        text: row.dsc,
        x: anchors.body.x, y: anchors.body.y, // W/2-76,H/2-5 (@0x544e0/@0x544e8)
        wrapWidth: anchors.body.wrapWidth, // 220 px @0x544ec, DrawWrappedText @0x7d520 @0x544f4
        source: 'CSVData+0x34 row+12 (df1587_0)',
        colors: ROP4_KEYWORD_DETAIL_COLORS.body,
      }),
    }),
    image: Object.freeze(
      hasImage
        ? {
          imgIdx: row.imgIdx,
          record: `df${ROP4_KEYWORD_IMAGE_BASE + row.imgIdx}_0`, // LoadGbm(531+imgIdx) @0x540d4 (`add #0x210 / add #3`)
          compActive: true, // comp 13 activated (UI_SetComponentVisible(13,1) @0x493c8-style @0x53a88)
          zoomed: zoomed === true,
          zoom: Object.freeze({
            dimAlpha: ROP4_KEYWORD_DETAIL_COLORS.zoomDimAlpha, // 0xbe @0x54508
            x: zoomGeo.x, y: zoomGeo.y, // W/2+25,H/2 (@0x54548/@0x5454c -> DrawImage @0x54558)
            topComp: zoomGeo.topComp, // 04_c_back drawn on top @0x54564-@0x54570
          }),
          pixelsFailClosed: `df${ROP4_KEYWORD_IMAGE_BASE + row.imgIdx}_0: ${KEYWORD_IMAGE_REASON}`,
        }
        : {
          imgIdx: null,
          record: null,
          compActive: false, // +4 == 0xff -> comp 13 deactivated @0x53fb0-@0x53fb8
          zoomed: false,
          zoom: null,
          pixelsFailClosed: null,
        },
    ),
    back: Object.freeze({
      comp: 14,
      verb: 3, sub: 7,
      via: zoomed === true && hasImage
        ? 'zoom open: comp 14 dismisses the picture (PD_FreePicture @0x54098) @0x54240 gate'
        : 'ChangeFrame(3, caller=7) pop to Keyword @0x542e4 (mov r0,#3 @0x542e4)',
      artFailClosed: `${byComp[14].label}: ${KEYWORD_ART_REASON}`,
    }),
    close: Object.freeze({
      comp: 15, verb: 4, sub: 2,
      via: 'ChangeFrame(4,2) TopState @0x542a4/@0x542a8 (mov r1,#2 @0x542a8)',
      artFailClosed: `${byComp[15].label}: ${KEYWORD_ART_REASON}`,
    }),
    comps: Object.freeze(comps),
    chromeFailClosed: detailChromeFailClosed(display, DETAILFRAME_SCENE6_BLOBS, [0, 1, 2, 3, 8, 9, 10, 16, 17, 18, 19], KEYWORD_ART_REASON),
    prerender: Object.freeze({ fill: ROP4_KEYWORD_DETAIL_COLORS.opaqueBlack, addr: '@0x533a4 SetColor(0xff000000) FillRect — OPAQUE black, read live from [#0x20]/[#0x24] @0x533b0/@0x533b4' }),
  });
}

/**
 * Paint the KEYWORD page's STAGED pixels through a 2D context: the
 * achievement bar columns only (renderAchievementBar @0xa6348 tiling, fill
 * df2186_0 / tail df2187_0) — cells/tabs/nav/arrows/chrome add ZERO pixels
 * (unstaged UI-auto art, named fail-closed). `assets.records` maps record
 * name -> staged image JSON ({children:[..]}), expanded by
 * `expandStagedChild` (0xF81F key rule; black 0x0000 opaque).
 */
export function paintRoP4KeywordPage(ctx, plan, assets = null) {
  if (!plan || plan.kind !== 'rop4-keyword' || plan.cls !== 'Keyword') fail('paint requires a buildRoP4KeywordPage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (renderAchievementBar ctx seam)');
  }
  let fillRgba = assets?.fillRgba ?? null;
  let tailRgba = assets?.tailRgba ?? null;
  const records = assets?.records ?? null;
  if ((!fillRgba || !tailRgba) && records) {
    const doc = (name) => records.get ? records.get(name) : records[name];
    if (!fillRgba) { const d = doc(ACHIEVEMENT_BAR_FILL_ASSET); if (d?.children?.[0]) fillRgba = expandStagedChild(d.children[0]); }
    if (!tailRgba) { const d = doc(ACHIEVEMENT_BAR_TAIL_ASSET); if (d?.children?.[0]) tailRgba = expandStagedChild(d.children[0]); }
  }
  const receipt = renderAchievementBar({
    ctx,
    scalar: plan.achievement.scalar,
    total: plan.achievement.total,
    anchorX: plan.achievement.anchorX,
    anchorY: plan.achievement.anchorY,
    fillRgba,
    tailRgba,
  });
  return Object.freeze({
    bar: receipt,
    paintedPixels: receipt.paintedPixels,
    failClosedByCount: plan.cells.filter((c) => c.activated).length
      + plan.tabs.length + plan.nav.length + 2 + 1 + 1 + plan.chromeFailClosed.length
      + plan.textFailClosed.length,
  });
}

/** Paint the detail page: NOTHING is staged on it (no bar; the illustration
 *  record is unstaged and the scene-6 art is UI-auto) — a zero-pixel canvas,
 *  every surface named by the plan. The ctx seam mirrors the page painter. */
export function paintRoP4KeywordDetail(ctx, plan) {
  if (!plan || plan.kind !== 'rop4-keyword-detail') fail('paint requires a buildRoP4KeywordDetail plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (ctx seam)');
  }
  const named = detailFailClosedCount(plan);
  return Object.freeze({ paintedPixels: 0, failClosedByCount: named });
}

/** Inclusive-AABB comp hit over the live keyword page plan (`Touch_IsInRegion @0x97e24`). */
export function hitRoP4Keyword(plan, x, y) {
  for (const t of plan.tabs) {
    if (touchInRegion4(x, y, t.rect.x, t.rect.y, t.rect.w, t.rect.h)) return Object.freeze({ kind: 'tab', comp: t.comp, tab: t.tab });
  }
  for (const n of plan.nav) {
    if (n.rect && touchInRegion4(x, y, n.rect.x, n.rect.y, n.rect.w, n.rect.h)) return Object.freeze({ kind: 'nav', comp: n.comp });
  }
  if (touchInRegion4(x, y, plan.back.rect.x, plan.back.rect.y, plan.back.rect.w, plan.back.rect.h)) {
    return Object.freeze({ kind: 'back', comp: plan.back.comp });
  }
  for (const side of [plan.arrows.next, plan.arrows.prev]) {
    if (touchInRegion4(x, y, side.rect.x, side.rect.y, side.rect.w, side.rect.h)) {
      return Object.freeze({ kind: 'page', comp: side.comp, active: side.active });
    }
  }
  if (touchInRegion4(x, y, plan.detailOpen.rect.x, plan.detailOpen.rect.y, plan.detailOpen.rect.w, plan.detailOpen.rect.h)) {
    return Object.freeze({ kind: 'detail', comp: plan.detailOpen.comp });
  }
  for (const c of plan.cells) {
    if (!c.activated) continue; // field-3 / past-total cells paint nothing -> take no tap
    if (touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'cell', cell: c.cell, comp: c.comp, id: c.id, listIndex: c.listIndex });
    }
  }
  // framed no-op comps: 8 (04_c_box) + 15 (04_c_scrollbar) -> @0xa5c18 default arm
  for (const comp of [8, 15]) {
    const c = plan.comps.find((k) => k.comp === comp);
    if (c?.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'noop', comp });
    }
  }
  return null;
}

// Inclusive-AABB comp hit over the live detail plan (table @0x54120 comps
// 4..15): MOVED to detailframe.js (hitRoP4DetailFrame, re-exported above as
// hitRoP4KeywordDetail) — identical table on every scene-6 caller.
