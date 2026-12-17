/** RoP6 (회색도시 2) Mission screen (gap G5): the in-game current-goals +
 * hints surface. Settled from pack-6 bytes; no pack-5 address trusted.
 *
 * Provenance: main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`, `MissionMenu::Create @0x170cd8` over form
 * 18 (`CreateForm<MissionMenu>(0x12) @0x170cf0`), `__Init @0x1707d1` (1288 B),
 * `cBaseFormMissionMenu::OnConstruct @0x11eb7d` (3104 B, 28 lookups),
 * `MissionMenu::OnConstruct @0x16f6dd` (7 sub-row binds), the six 88 B area
 * draws, `__DrawHintData @0x170245`, `__ReleaseHintNewMark_Range @0x16ff69`,
 * `__Update_DrawbleHintDataIndex @0x170015`, `ShowMenu @0x170201`,
 * `InGameMenu::SetNewItemCount @0x178e80`. Record:
 * `.analysis/rop6/audit/CD-mission.md`.
 *
 * WHAT THE DEVICE SHOWS (all cite __Init unless noted):
 *  - TITLE: only when `0 <= big < GetXlsCount(0x10)` (@0x17081e-@0x170842;
 *    else __Init returns at once, @0x17082e/@0x170842 -> @0x17094e, and the
 *    tab badge is NOT refreshed). `sprintf(buf, "%d.%s", ord+1, title)`
 *    (format @0x7b18e8 via pool @0x170cc8 + `add r1,pc @0x170868`; ord =
 *    s16 SET_16[big]+0x10 @0x170864; title = GetXlsString(u32 SET_16[big]+0)
 *    @0x17083c-@0x17084a) into menu+0x11c (@0x17086e-@0x17087e).
 *  - SUB-MISSIONS: `GetSmallGoalCnt @0x152580` (non-(-1) of s16[7] at
 *    GS+0x31b00, @0x152580-@0x1525a8) many slots, read POSITIONALLY
 *    0..cnt-1 (@0x1708a0-@0x1708c2; safe because AddSmallGoal @0x152928
 *    keeps the array compact). Per slot fp: skip unless `0 <= fp < 278`
 *    (@0x1708c6-@0x1708d2) and `GetGoalState(fp) @0x1523e0 != 0`
 *    (@0x1708de-@0x1708e6); text = bare SET_16[fp] col0 (@0x1708ea-@0x17090a,
 *    NO ordinal prefix); state 2 sets bit r7 in the cleared mask menu+0x124
 *    (@0x170c92-@0x170c9c). At most 7 accepted (@0x1708aa-@0x1708b6);
 *    menu+0x120 = accepted count; Show(1) the first N of the 7 panels,
 *    Show(0) the rest (@0x170aea-@0x170b70).
 *    The cleared display reads GetGoalState @0x1523e0 (pool GS+0x31374), NEVER
 *    GetClearGoalState @0x152458 (5 xrefs: SetGoalState x2, EpisodeMenu x3,
 *    zero in MissionMenu).
 *  - HINTS: `GetHintCnt @0x152494` (non-(-1) of s16[100] at GS+0x31952)
 *    many slots, read positionally (@0x17099c-@0x1709a2); skip unless
 *    `0 <= sl < GetXlsCount(0x11)` (@0x1709a6-@0x1709b4) and
 *    `GetHintStateByGetIdx(r6) @0x1524b0 != 0` (@0x1709bc-@0x1709c8; that
 *    getter guards `0 <= i < cnt` else -1 @0x1524b0-@0x1524e0 and reads the
 *    2-bit pool GS+0x31a1a[sl] @0x1524e2-@0x1524f2). State 1 -> row byte5 0
 *    and the LOCKED text `GetXlsString(u32 SET_07+0x48)` (@0x170c16-@0x170c26
 *    = SET_07 row 18 = "--발견하지 못한 힌트--" (pool 205508)); states 2/3 -> byte5 1/2 and
 *    the real text `GetXlsString(u32 SET_17[sl]+4)` (@0x170a62-@0x170a82);
 *    state 3 also sets byte7 (clear mark, @0x170c20-@0x170c28). States
 *    outside {1,2,3} keep the init byte5 = 0 (strb @0x1709de) -> LOCKED.
 *    `isNew = (GetHintNewByGetIdx(r6) @0x15253c == 1)` (1-bit pool
 *    GS+0x31ab1[sl]; the rsbs/adc @0x170a3c-@0x170a42 normalises -1/0 to 0,
 *    no remap follows); menu+0x15c sums it -> the tab badge
 *    `SetNewItemCount(count, 0) @0x178e80` (mode-0 UpdateCnt slot +0x154 =
 *    mode record +0x140, field +0x14; callee math [menu+tab*24+0x154]).
 *    Sprite clones per row: +0xdc BoundLine -> [st+0xc], +0xe8 Mark ->
 *    [st+0x10] (@0x170b8c-@0x170bc2), +0xf0 NewMark -> [st+0x14] iff new
 *    (@0x170bc4-@0x170bea), +0xf4 ClearMark -> [st+0x18] iff byte7
 *    (@0x170bec-@0x170c12).
 *  - CHAPTER vs LOCATION (independent legs, both may show; their blob rects
 *    overlap): chapter = GetXlsString(SET_15[epi2].u32@+0xc) with epi2 =
 *    s32 SET_16[big]+0xc guarded `0 <= epi2 < GetXlsCount(0xf)`
 *    (@0x170aba-@0x170aca, store @0x170c48-@0x170c76, empty skipped
 *    @0x170c5e-@0x170c68) -> menu+0x14c; location = [field+0x64] =
 *    string-pool + s32(mapRec+0x2c) (the map DESC; @0x170ad0-@0x170ae6,
 *    store @0x170c7e-@0x170c90, null/empty skipped) -> menu+0x148. The
 *    port resolves it via rop6MissionLocationForField (round 10).
 *  - HINT LIST geometry (derived OnConstruct tail): scroll container
 *    menu+0x1ec Init(viewport = HintArea.H = 324, rowH = BaseHintBox.H =
 *    117, @0x16f95e-@0x16f974); part offsets = template abs minus
 *    BaseHintBox abs (@0x16f818-@0x16f934 -> +0x160..+0x194); rows paint at
 *    x = 0, y = y0 + k*117 (@0x170475-@0x1704c6); numbers are `%.2d` of
 *    order+1 (bytes @0x7b18c8: pool delta 0x6415b2 @0x170470 + pc @0x170312).
 *
 * TAPS (zero OnAction binds on form 18 — display + one scroll lane):
 *  - the ONLY touchable is m_pnlHintArea (idw 0x4001; every other idw is
 *    0x1/0x8001): its OnKeypress tail-branches to
 *    `ScrollContainer::InputProc @0x19d35c` (@0x16f6cc-@0x16f6d2), i.e. drag
 *    scrolls; a tap without drag returns 0 (no-op).
 *  - scrolling OUT releases new-marks: `__Update_DrawbleHintDataIndex`
 *    calls Release(oldFirst, newFirst-1) + Release(newLast+1, oldLast)
 *    (@0x170036-@0x17006e); `ShowMenu(0)` releases the whole drawable range
 *    (@0x170218-@0x170222); Release clears [st+6], decrements menu+0x15c
 *    and calls `SetHintReadByGetIdx(hintXlsIdx) @0x1524f4` (@0x16ff9c-@0x16ffd0),
 *    which clears the GS+0x31ab1 bit (@0x1524f4-@0x152536); the badge
 *    refreshes when +0x118 != 0 (@0x170070-@0x17007e, @0x16ffda-@0x170002).
 *  - sub/title/chapter/location taps: no handler exists -> intent 'none'.
 *
 * Pure: no DOM, no fetch. Tables come from `tables.js`; pools/readers are
 * inputs (the loop hunk in CD-mission.md §HANDOFFS types them); paint lives
 * in `src/render/rop6/mission-paint.js`. Every OOB input refuses by name.
 */

import { getRoP6Cell, getRoP6Text } from '../core/tables.js';

/** Form id of the MissionMenu surface (`CreateForm<MissionMenu>(0x12)`). */
export const ROP6_MISSION_FORM_ID = 18;

/** Big-goal sheet: SET_16, 278 rows x 20 B (goalCount guard @0x170802). */
export const ROP6_MISSION_GOAL_SET = 16;
/** Hint sheet: SET_17, 191 rows x 8 B (hint guard @0x17096e). */
export const ROP6_MISSION_HINT_SET = 17;
/** Locked-hint placeholder cell: SET_07 row 18, slot 0 (`[r3,#0x48] @0x170c20`). */
export const ROP6_MISSION_LOCKED_ROW = 18;
/** Chapter sheet: SET_15, 24 rows x 28 B; name = u32@+0xc (@0x170c48-@0x170c56). */
export const ROP6_MISSION_EPISODE_SET = 15;
export const ROP6_MISSION_EPISODE_TITLE_AT = 12;

/** Small-goal pool: s16[7] @GS+0x31b00 (GetSmallGoalCnt @0x152580). */
export const ROP6_MISSION_SMALL_SLOTS = 7;
/** Hint pool: s16[100] @GS+0x31952 (GetHintCnt @0x152494). */
export const ROP6_MISSION_HINT_SLOTS = 100;
/** At most 7 accepted sub-missions (`cmp r7,#6` @0x1708aa). */
export const ROP6_MISSION_SUB_CAP = 7;

/** Title format, bytes @0x7b18e8: `sprintf(buf, "%d.%s", ord+1, title)`. */
export const ROP6_MISSION_TITLE_FMT = '%d.%s';
/** Hint number format, bytes @0x7b18c8 (pool delta 0x6415b2 @0x170470 + pc
 *  @0x170312): `%.2d` of order+1 (@0x170328). */
export const ROP6_MISSION_HINT_NUM_FMT = '%.2d';

/** Sub-row bullet image set (`DrawImg ... r1=0x8a` @0x1704f2-@0x17053e). */
export const ROP6_MISSION_SUB_IMAGE_SET = 0x8a; // 138
/** Hint bullet image set (`DrawImg ... r1=0x5e` @0x1702b6-@0x1702ca). */
export const ROP6_MISSION_HINT_IMAGE_SET = 0x5e; // 94

/** Hint list box: viewport = HintArea.H, rowH = BaseHintBox.H (@0x16f95e). */
export const ROP6_MISSION_HINT_LIST = Object.freeze({ viewportH: 324, rowH: 117 });

/** Area text styles: (color ARGB, NOL slot, DrawString x/y/w/align). */
export const ROP6_MISSION_TEXT = Object.freeze({
  // m_pnlMissionTitleArea__OnDraw @0x16fa3d: slot 0, DrawString(0,H/2,W,0x10).
  title: Object.freeze({ color: 0xffc9e5e5, slot: 0, ax: 0, align: 0x10 }),
  // m_pnlCurrentChapterArea__OnDraw @0x16f98d: slot 1, DrawString(0,H/2,W,0x11).
  // [P6-UI-20] Lifted from 0xff435959 so the chapter reads on the dark bottom
  // strip at the same >=7:1 contrast as the location/`정은창의 숙소` ink.
  chapter: Object.freeze({ color: 0xffa8c2c2, slot: 1, ax: 0, align: 0x11 }),
  // m_pnlLocationTextArea__OnDraw @0x16f9e5: slot 1, DrawString(W,H/2,W,0x14).
  location: Object.freeze({ color: 0xff779797, slot: 1, ax: 'w', align: 0x14 }),
  // OnDraw_SubMissionInfo @0x1704cd: slot 1, DrawString(indent,H/2+3,W,0x10).
  sub: Object.freeze({ color: 0xff779797, slot: 1, ax: 'indent', align: 0x10, dy: 3 }),
  // __DrawHintData: 0xFFA2C2C2 iff row byte5==1 else 0xFF336162 (@0x170386).
  hint: Object.freeze({ color: 0xff336162, shownColor: 0xffa2c2c2, slot: 1, align: 0x10 }),
  // hint number: DrawString variant @0x193054, 0xFF2F2F34, align 0x12.
  hintNum: Object.freeze({ color: 0xff2f2f34, slot: 1, align: 0x12 }),
});

/** Decode a DrawString/DrawImg align byte (round 10, from the bit tests —
 *  `EFont::GetXByAlign @0x192e3c` / `GetYByAlign @0x192e54`, and DrawImg's
 *  inline twins `tst r8,#4/#2/#0x20/#0x10 @0x1a024a-5c` + adjust legs
 *  @0x1a02b4-0x1a02c8): bit1 (0x02) = horizontal center, bit2 (0x04) =
 *  horizontal right (else left); bit4 (0x10) = vertical middle, bit5 (0x20)
 *  = vertical bottom (else top). Bits 0/3/6/7 are never tested. Shipped
 *  mission modes: 0x10/0x11 = left-middle (identical — bit0 ignored),
 *  0x12 = center-middle (DrawStringCenter @0x193100 passes it with halved
 *  coords), 0x14 = right-middle; DrawImg's [sp+4] uses the same encoding
 *  (sub bullet 0x11 = left-middle, mov @0x17052e / str @0x170536; hint
 *  IndexBG 9 = left-top, mov @0x1702d2 / str @0x1702da). */
export function rop6MissionAlignDecode(mode) {
  const b = (Number.isInteger(mode) ? mode : 0) & 0xff;
  const h = (b & 0x04) !== 0 ? 'right' : ((b & 0x02) !== 0 ? 'center' : 'left');
  const v = (b & 0x20) !== 0 ? 'bottom' : ((b & 0x10) !== 0 ? 'middle' : 'top');
  return { h, v };
}

/** The 28 member<->element joins (lookups @0x11eb7d+; rect = the RAW authored
 *  `rop6AbsoluteRects(form18)` over `1_17.bin`, byte-exact — runtime rendering
 *  uses ROP6_MISSION_ANCHORED_RECTS below).
 *  `mem` = cBaseFormMissionMenu member; `off` = blob offset; `id16` = the
 *  link word; `touch` only on the hint viewport (idw 0x4001). */
export const ROP6_MISSION_MEMBERS = Object.freeze([
  Object.freeze({ mem: 0xa4, name: 'm_sgBackGround', id16: 1, off: 88, kind: 'SpriteGroup', rect: Object.freeze({ x: -1, y: -1, w: 1285, h: 773 }) }),
  Object.freeze({ mem: 0xa8, name: 'm_sgMissionBG', id16: 2, off: 172, kind: 'SpriteGroup', rect: Object.freeze({ x: 0, y: -60, w: 1155, h: 769 }) }),
  Object.freeze({ mem: 0xac, name: 'm_sgMissionInfoAreaBG', id16: 3, off: 256, kind: 'SpriteGroup', rect: Object.freeze({ x: 0, y: 0, w: 1351, h: 385 }) }),
  Object.freeze({ mem: 0xb0, name: 'm_pnlMissionTitleArea', id16: 4, off: 304, kind: 'Panel', rect: Object.freeze({ x: 178, y: 20, w: 883, h: 64 }) }),
  Object.freeze({ mem: 0xb4, name: 'm_sgMissionTitleBoundLine', id16: 5, off: 372, kind: 'SpriteGroup', rect: Object.freeze({ x: 147, y: 84, w: 889, h: 9 }) }),
  Object.freeze({ mem: 0xb8, name: 'm_pnlSubMissionArea0', id16: 6, off: 468, kind: 'Panel', rect: Object.freeze({ x: 198, y: 103, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xbc, name: 'm_pnlSubMissionArea1', id16: 7, off: 500, kind: 'Panel', rect: Object.freeze({ x: 198, y: 141, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xc0, name: 'm_pnlSubMissionArea2', id16: 8, off: 532, kind: 'Panel', rect: Object.freeze({ x: 198, y: 179, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xc4, name: 'm_pnlSubMissionArea3', id16: 9, off: 564, kind: 'Panel', rect: Object.freeze({ x: 198, y: 217, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xc8, name: 'm_pnlSubMissionArea4', id16: 10, off: 596, kind: 'Panel', rect: Object.freeze({ x: 198, y: 255, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xcc, name: 'm_pnlSubMissionArea5', id16: 11, off: 628, kind: 'Panel', rect: Object.freeze({ x: 198, y: 293, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xd0, name: 'm_pnlSubMissionArea6', id16: 12, off: 660, kind: 'Panel', rect: Object.freeze({ x: 198, y: 331, w: 863, h: 35 }) }),
  Object.freeze({ mem: 0xd4, name: 'm_pnlHintArea', id16: 13, off: 692, kind: 'Panel', touch: true, rect: Object.freeze({ x: 0, y: 385, w: 1155, h: 324 }) }),
  Object.freeze({ mem: 0xd8, name: 'm_pnlBaseHintBox', id16: 14, off: 728, kind: 'Panel', rect: Object.freeze({ x: 0, y: 385, w: 1155, h: 117 }) }),
  Object.freeze({ mem: 0xdc, name: 'm_sgBaseHintBoundLine', id16: 15, off: 812, kind: 'SpriteGroup', rect: Object.freeze({ x: 0, y: 385, w: 1417, h: 117 }) }),
  Object.freeze({ mem: 0xe0, name: 'm_pnlBaseHintIndexBG', id16: 16, off: 860, kind: 'Panel', rect: Object.freeze({ x: 140, y: 410, w: 66, h: 55 }) }),
  Object.freeze({ mem: 0xe4, name: 'm_pnlBaseHintIndexNumber', id16: 17, off: 892, kind: 'Panel', rect: Object.freeze({ x: 151, y: 420, w: 44, h: 35 }) }),
  Object.freeze({ mem: 0xe8, name: 'm_sgBaseHintMark', id16: 18, off: 960, kind: 'SpriteGroup', rect: Object.freeze({ x: 63, y: 416, w: 63, h: 42 }) }),
  Object.freeze({ mem: 0xec, name: 'm_pnlBaseHintText', id16: 19, off: 1008, kind: 'Panel', rect: Object.freeze({ x: 243, y: 403, w: 742, h: 70 }) }),
  Object.freeze({ mem: 0xf0, name: 'm_sgBaseHintNewMark', id16: 20, off: 1076, kind: 'SpriteGroup', rect: Object.freeze({ x: 16, y: 412, w: 73, h: 52 }) }),
  Object.freeze({ mem: 0xf4, name: 'm_sgBaseHintClearMark', id16: 21, off: 1160, kind: 'SpriteGroup', rect: Object.freeze({ x: 36, y: 409, w: 129, h: 60 }) }),
  Object.freeze({ mem: 0xf8, name: 'm_pnlHintAreaScrollBar', id16: 22, off: 1208, kind: 'Panel', rect: Object.freeze({ x: 14, y: 394, w: 34, h: 301 }) }),
  Object.freeze({ mem: 0xfc, name: 'm_sprHintScrollBar_Upper', id16: 23, off: 1284, kind: 'Sprite', rect: Object.freeze({ x: 14, y: 394, w: 34, h: 10 }) }),
  Object.freeze({ mem: 0x100, name: 'm_pnlHintAreaScrollBar_Body', id16: 24, off: 1312, kind: 'Panel', rect: Object.freeze({ x: 14, y: 403, w: 34, h: 283 }) }),
  Object.freeze({ mem: 0x104, name: 'm_sprHintScrollBar_Lower', id16: 25, off: 1380, kind: 'Sprite', rect: Object.freeze({ x: 14, y: 394, w: 34, h: 10 }) }),
  Object.freeze({ mem: 0x108, name: 'm_sgBottomInfoAreaBG', id16: 26, off: 1444, kind: 'SpriteGroup', rect: Object.freeze({ x: -1, y: 0, w: 1285, h: 61 }) }),
  Object.freeze({ mem: 0x10c, name: 'm_pnlLocationTextArea', id16: 27, off: 1492, kind: 'Panel', rect: Object.freeze({ x: 16, y: 14, w: 629, h: 35 }) }),
  Object.freeze({ mem: 0x110, name: 'm_pnlCurrentChapterArea', id16: 28, off: 1524, kind: 'Panel', rect: Object.freeze({ x: 169, y: 14, w: 465, h: 35 }) }),
]);

/** Anchored `rop6AdjustFormTree(1280, 768)` rects over `1_17.bin`, keyed by
 *  member name (computed from the adjusted form tree). Runtime rendering and
 *  hit-tests use these; ROP6_MISSION_MEMBERS keeps the raw authored bytes. */
export const ROP6_MISSION_ANCHORED_RECTS = Object.freeze({
  m_sgBackGround: Object.freeze({ x: -2, y: -2, w: 1284, h: 772 }),
  m_sgMissionBG: Object.freeze({ x: 126, y: -61, w: 1154, h: 768 }),
  m_sgMissionInfoAreaBG: Object.freeze({ x: 126, y: 0, w: 1350, h: 384 }),
  m_pnlMissionTitleArea: Object.freeze({ x: 178, y: 20, w: 882, h: 64 }),
  m_sgMissionTitleBoundLine: Object.freeze({ x: 147, y: 84, w: 888, h: 9 }),
  m_pnlSubMissionArea0: Object.freeze({ x: 198, y: 103, w: 862, h: 35 }),
  m_pnlSubMissionArea1: Object.freeze({ x: 198, y: 141, w: 862, h: 35 }),
  m_pnlSubMissionArea2: Object.freeze({ x: 198, y: 179, w: 862, h: 35 }),
  m_pnlSubMissionArea3: Object.freeze({ x: 198, y: 217, w: 862, h: 35 }),
  m_pnlSubMissionArea4: Object.freeze({ x: 198, y: 255, w: 862, h: 35 }),
  m_pnlSubMissionArea5: Object.freeze({ x: 198, y: 293, w: 862, h: 35 }),
  m_pnlSubMissionArea6: Object.freeze({ x: 198, y: 331, w: 862, h: 35 }),
  m_pnlHintArea: Object.freeze({ x: 126, y: 384, w: 1154, h: 323 }),
  m_pnlBaseHintBox: Object.freeze({ x: 126, y: 384, w: 1154, h: 117 }),
  m_sgBaseHintBoundLine: Object.freeze({ x: 126, y: 384, w: 1416, h: 117 }),
  m_pnlBaseHintIndexBG: Object.freeze({ x: 266, y: 409, w: 66, h: 55 }),
  m_pnlBaseHintIndexNumber: Object.freeze({ x: 277, y: 419, w: 44, h: 35 }),
  m_sgBaseHintMark: Object.freeze({ x: 189, y: 415, w: 63, h: 42 }),
  m_pnlBaseHintText: Object.freeze({ x: 369, y: 402, w: 741, h: 70 }),
  m_sgBaseHintNewMark: Object.freeze({ x: 142, y: 411, w: 73, h: 52 }),
  m_sgBaseHintClearMark: Object.freeze({ x: 1085, y: 408, w: 129, h: 60 }),
  m_pnlHintAreaScrollBar: Object.freeze({ x: 1232, y: 393, w: 34, h: 300 }),
  m_sprHintScrollBar_Upper: Object.freeze({ x: 1232, y: 393, w: 34, h: 10 }),
  m_pnlHintAreaScrollBar_Body: Object.freeze({ x: 1232, y: 402, w: 34, h: 282 }),
  m_sprHintScrollBar_Lower: Object.freeze({ x: 1232, y: 683, w: 34, h: 10 }),
  m_sgBottomInfoAreaBG: Object.freeze({ x: -2, y: 707, w: 1284, h: 61 }),
  m_pnlLocationTextArea: Object.freeze({ x: 636, y: 719, w: 628, h: 35 }),
  m_pnlCurrentChapterArea: Object.freeze({ x: 169, y: 719, w: 464, h: 35 }),
});

/** Hint-row part offsets relative to the anchored row box origin (template
 *  anchored abs minus BaseHintBox anchored abs (126,384) from `1_17.bin`;
 *  measured @0x16f818-@0x16f934 into +0x160..+0x194). Absolute x = row x
 *  (126) + dx, so clearMark lands at x=1085 (dx 959), never over the rail. */
export const ROP6_MISSION_HINT_PARTS = Object.freeze({
  bound: Object.freeze({ dx: 0, dy: 0, w: 1416, h: 117 }), // +0x160/+0x164 (+0xdc)
  indexBg: Object.freeze({ dx: 140, dy: 25, w: 66, h: 55 }), // +0x168/+0x16c (+0xe0)
  indexNum: Object.freeze({ dx: 151, dy: 35, w: 44, h: 35 }), // +0x170/+0x174 (+0xe4)
  mark: Object.freeze({ dx: 63, dy: 31, w: 63, h: 42 }), // +0x178/+0x17c (+0xe8)
  text: Object.freeze({ dx: 243, dy: 18, w: 741, h: 70 }), // +0x180/+0x184 (+0xec)
  newMark: Object.freeze({ dx: 16, dy: 27, w: 73, h: 52 }), // +0x188/+0x18c (+0xf0)
  clearMark: Object.freeze({ dx: 959, dy: 24, w: 129, h: 60 }), // +0x190/+0x194 (+0xf4)
});

/** The 6 base binds (sites @0x11eff4-@0x11f06a; ids: 3 = OnDraw, 1 = OnKeypress)
 *  plus the 7 derived sub-row OnDraw binds (@0x16f6f2-@0x16f798, row in [el+0x30]). */
export const ROP6_MISSION_BINDS = Object.freeze([
  Object.freeze({ mem: 0xb0, id: 3, handler: 'm_pnlMissionTitleArea__OnDraw' }),
  Object.freeze({ mem: 0x100, id: 3, handler: 'm_pnlHintAreaScrollBar_Body__OnDraw' }),
  Object.freeze({ mem: 0xd4, id: 3, handler: 'm_pnlHintArea__OnDraw' }),
  Object.freeze({ mem: 0xd4, id: 1, handler: 'm_pnlHintArea__OnKeypress' }),
  Object.freeze({ mem: 0x10c, id: 3, handler: 'm_pnlLocationTextArea__OnDraw' }),
  Object.freeze({ mem: 0x110, id: 3, handler: 'm_pnlCurrentChapterArea__OnDraw' }),
  Object.freeze({ mem: 0xb8, id: 3, handler: 'OnDraw_SubMissionInfo', row: 0 }),
  Object.freeze({ mem: 0xbc, id: 3, handler: 'OnDraw_SubMissionInfo', row: 1 }),
  Object.freeze({ mem: 0xc0, id: 3, handler: 'OnDraw_SubMissionInfo', row: 2 }),
  Object.freeze({ mem: 0xc4, id: 3, handler: 'OnDraw_SubMissionInfo', row: 3 }),
  Object.freeze({ mem: 0xc8, id: 3, handler: 'OnDraw_SubMissionInfo', row: 4 }),
  Object.freeze({ mem: 0xcc, id: 3, handler: 'OnDraw_SubMissionInfo', row: 5 }),
  Object.freeze({ mem: 0xd0, id: 3, handler: 'OnDraw_SubMissionInfo', row: 6 }),
]);

function isInt(v) {
  return typeof v === 'number' && Number.isInteger(v);
}

function s16(v) {
  const n = isInt(v) ? v : -1;
  return ((n << 16) >> 16);
}

/** Count non-(-1) s16 slots (GetSmallGoalCnt/GetHintCnt shape). */
function countFilled(slots, cap, refused, tag) {
  if (slots == null || typeof slots.length !== 'number') {
    refused.push(`rop6-mission-${tag}-pool-missing`);
    return 0;
  }
  let n = 0;
  const lim = Math.min(slots.length, cap);
  for (let i = 0; i < lim; i += 1) {
    if (s16(slots[i]) !== -1) n += 1;
  }
  if (slots.length < cap) refused.push(`rop6-mission-${tag}-pool-short-${slots.length}`);
  return n;
}

function sheetCount(tables, setNo) {
  const key = `SET_${String(setNo).padStart(2, '0')}`;
  const s = tables && tables.sheets ? tables.sheets[key] : null;
  return s && isInt(s.count) ? s.count : -1;
}

function cellI16(tables, setNo, row, byteOff) {
  const key = `SET_${String(setNo).padStart(2, '0')}`;
  const s = tables.sheets[key];
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  return dv.getInt16(row * s.stride + byteOff, true);
}

function cellI32(tables, setNo, row, byteOff) {
  const key = `SET_${String(setNo).padStart(2, '0')}`;
  const s = tables.sheets[key];
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  return dv.getInt32(row * s.stride + byteOff, true);
}

/**
 * The device's `MissionMenu::__Init` as a pure model: title, sub-missions,
 * hints, chapter, badge count. `pools` carries the loop inputs:
 *  - tables: parsed xlsx (required; else every string refuses)
 *  - epi: s16 [GS+6]
 *  - bigGoalIdx: GetBigGoalIdxByEpiNum(epi) (i32 GS+0xc+4epi, -1 OOB)
 *  - smallSlots: 7 s16 (GS+0x31b00); goalStateOf(idx)->0/1/2 (GetGoalState @0x1523e0 over GS+0x31374)
 *  - hintSlots: 100 s16 (GS+0x31952); hintStateOf(i)/hintNewOf(i) by GETIDX
 *    (2-bit GS+0x31a1a / 1-bit GS+0x31ab1)
 *  - locationText: string|null (the map DESC via rop6MissionLocationForField;
 *    null/empty draws nothing, exactly like the cbz legs @0x170ada-@0x170ae6)
 * Never throws on OOB input: guards mirror the device's skips, the rest lands
 * in `refused`.
 */
export function createRoP6MissionModel(pools) {
  const refused = [];
  const p = pools || {};
  const tables = p.tables || null;
  if (!tables || !tables.sheets) refused.push('rop6-mission-tables-missing');
  const goalCount = sheetCount(tables, ROP6_MISSION_GOAL_SET);
  const hintXlsCount = sheetCount(tables, ROP6_MISSION_HINT_SET);
  const epiCount = sheetCount(tables, ROP6_MISSION_EPISODE_SET);
  if (goalCount < 0) refused.push('rop6-mission-set16-missing');
  if (hintXlsCount < 0) refused.push('rop6-mission-set17-missing');
  if (epiCount < 0) refused.push('rop6-mission-set15-missing');

  const epi = isInt(p.epi) ? p.epi : -1;
  const big = isInt(p.bigGoalIdx) ? p.bigGoalIdx : -1;
  const base = {
    empty: true, epi, big, title: '', ordinal: -1,
    subs: [], shownSubs: 0, clearedMask: 0,
    hints: [], newCount: 0, chapter: '', location: '',
    refused,
  };
  // @0x17081e-@0x170842: invalid big -> return at once (badge untouched).
  if (!(big >= 0 && big < goalCount)) {
    if (goalCount >= 0) refused.push(`rop6-mission-big-oob-${big}`);
    return Object.freeze(base);
  }
  const textOr = (pool, tag) => {
    if (!isInt(pool)) {
      refused.push(`rop6-mission-${tag}-pool-oob`);
      return '';
    }
    try {
      return getRoP6Text(tables, pool);
    } catch {
      refused.push(`rop6-mission-${tag}-text-oob-${pool}`);
      return '';
    }
  };
  // Title: "%d.%s" of (ord+1, SET_16[big] col0).
  const model = { ...base, empty: false };
  try {
    model.ordinal = cellI16(tables, ROP6_MISSION_GOAL_SET, big, 16);
    const titlePool = getRoP6Cell(tables, ROP6_MISSION_GOAL_SET, big, 0);
    model.title = `${model.ordinal + 1}.${textOr(titlePool, 'title')}`;
  } catch {
    refused.push(`rop6-mission-title-row-oob-${big}`);
    return Object.freeze(model);
  }
  // Sub-missions: first `cnt` slots positionally, skip invalid/state-0, cap 7.
  const goalStateOf = typeof p.goalStateOf === 'function' ? p.goalStateOf : null;
  if (!goalStateOf) refused.push('rop6-mission-goalState-missing');
  const smallCnt = countFilled(p.smallSlots, ROP6_MISSION_SMALL_SLOTS, refused, 'small');
  const subs = [];
  let mask = 0;
  for (let slot = 0; slot < smallCnt && subs.length < ROP6_MISSION_SUB_CAP; slot += 1) {
    const fp = s16(p.smallSlots[slot]);
    if (!(fp >= 0 && fp < goalCount)) continue; // @0x1708c6-@0x1708d2
    let st = 0;
    try {
      st = goalStateOf ? goalStateOf(fp) | 0 : 0;
    } catch {
      refused.push(`rop6-mission-goalState-threw-${fp}`);
      st = 0;
    }
    if (st === 0) continue; // @0x1708e4-@0x1708e6
    let text = '';
    try {
      text = textOr(getRoP6Cell(tables, ROP6_MISSION_GOAL_SET, fp, 0), `sub-${fp}`);
    } catch {
      refused.push(`rop6-mission-sub-row-oob-${fp}`);
      continue;
    }
    const pos = subs.length;
    if (st === 2) mask |= (1 << pos); // @0x170c92-@0x170c9c
    subs.push(Object.freeze({ pos, goalIdx: fp, state: st, cleared: st === 2, text }));
  }
  model.subs = Object.freeze(subs);
  model.shownSubs = subs.length; // menu+0x120 -> Show sets
  model.clearedMask = mask; // menu+0x124
  // Hints: first `cnt` slots positionally; state 1 = locked text, 2/3 = real.
  const hintStateOf = typeof p.hintStateOf === 'function' ? p.hintStateOf : null;
  const hintNewOf = typeof p.hintNewOf === 'function' ? p.hintNewOf : null;
  if (!hintStateOf) refused.push('rop6-mission-hintState-missing');
  if (!hintNewOf) refused.push('rop6-mission-hintNew-missing');
  const hintCnt = countFilled(p.hintSlots, ROP6_MISSION_HINT_SLOTS, refused, 'hint');
  let lockedText = null;
  const lockedPool = () => {
    if (lockedText === null) {
      try {
        lockedText = textOr(getRoP6Cell(tables, 7, ROP6_MISSION_LOCKED_ROW, 0), 'locked');
      } catch {
        refused.push('rop6-mission-locked-cell-oob');
        lockedText = '';
      }
    }
    return lockedText;
  };
  const hints = [];
  let news = 0;
  for (let slot = 0; slot < hintCnt; slot += 1) {
    const sl = s16(p.hintSlots[slot]);
    if (!(sl >= 0 && sl < hintXlsCount)) continue; // @0x1709a6-@0x1709b4
    let st = 0;
    try {
      st = hintStateOf ? hintStateOf(slot) | 0 : 0;
    } catch {
      refused.push(`rop6-mission-hintState-threw-${slot}`);
      st = 0;
    }
    if (st === 0) continue; // @0x1709c2-@0x1709c8
    let isNew = 0;
    try {
      isNew = hintNewOf && hintNewOf(slot) === 1 ? 1 : 0; // rsbs/adc @0x170a3c
    } catch {
      refused.push(`rop6-mission-hintNew-threw-${slot}`);
    }
    news += isNew; // menu+0x15c
    // byte5 inits 0 (strb @0x1709de); the dispatch @0x170a1c-@0x170a2c sets
    // 1/2 for states 2/3 only — anything else keeps 0 -> LOCKED (@0x170c16).
    const byte5 = st === 2 ? 1 : st === 3 ? 2 : 0;
    let text = '';
    if (byte5 === 0) {
      text = lockedPool(); // @0x170c16 leg
    } else {
      try {
        text = textOr(getRoP6Cell(tables, ROP6_MISSION_HINT_SET, sl, 1), `hint-${sl}`);
      } catch {
        refused.push(`rop6-mission-hint-row-oob-${sl}`);
        continue;
      }
    }
    const order = hints.length; // [st+4] = vector size at push
    hints.push(Object.freeze({
      pos: order,
      xlsIdx: sl,
      order,
      state: st,
      rowByte5: byte5,
      locked: byte5 === 0,
      text,
      isNew,
      clearMark: st === 3,
      number: String(order + 1).padStart(2, '0'), // "%.2d"
    }));
  }
  model.hints = Object.freeze(hints);
  model.newCount = news;
  // Chapter: SET_15[epi2] col3 with epi2 = s32 SET_16[big]+0xc, guarded.
  try {
    const epi2 = cellI32(tables, ROP6_MISSION_GOAL_SET, big, 12);
    if (epi2 >= 0 && epi2 < epiCount) {
      const t = textOr(getRoP6Cell(tables, ROP6_MISSION_EPISODE_SET, epi2, 3), 'chapter');
      if (t) model.chapter = t; // @0x170c5e-@0x170c68: empty skipped
    }
  } catch {
    refused.push(`rop6-mission-chapter-row-oob-${big}`);
  }
  // Location: host input; null/empty draws nothing (the cbz legs).
  if (typeof p.locationText === 'string' && p.locationText) model.location = p.locationText;
  model.refused = Object.freeze(refused);
  return Object.freeze(model);
}

/** Sub-row bullet frame: cleared -> 0 else 1 (tst @0x17050c, ite @0x170516-@0x17051a). */
export function missionSubFrame(cleared) {
  return cleared ? 0 : 1;
}

/** Hint bullet frame: row byte5==1 (state 2) -> 2 else 1 (cmp/ite @0x1702bc-@0x1702c2). */
export function missionHintFrame(rowByte5) {
  return rowByte5 === 1 ? 2 : 1;
}

/** Hint text color: 0xFFA2C2C2 iff byte5==1 else 0xFF336162 (@0x170386). */
export function missionHintColor(rowByte5) {
  return rowByte5 === 1 ? ROP6_MISSION_TEXT.hint.shownColor : ROP6_MISSION_TEXT.hint.color;
}

/** Resolve the mission location text for one field (round 10 — closes
 *  `rop6-mission-location-source`): the device draws [field+0x64] where
 *  field = [cSlm+0x54] (current) else [cSlm+0x50] (prev) per GetSLMObject
 *  @0x1ae3dd, and field+0x64 = string-pool + s32(mapRec+0x2c) per
 *  cSlmObj_Field::InitSlmObject @0x1ab182-96 — the map's DESC string
 *  [p6-SFB] INT2(c), re-derived on THEATER: MissionMenu::__Init @0x1c1930
 *  (field @0x1c1c36 else @0x1c1e06; loc @0x1c1c3e, null/empty skip
 *  @0x1c1c40-46, store [menu+0x148] @0x1c1dde-@0x1c1dec);
 *  cSlmObj_Field::InitSlmObject @0x200fe8 ([field+0x64] @0x20101e);
 *  m_pnlLocationTextArea__OnDraw @0x1c0b44 (color 0xff779797, slot 1,
 *  DrawString(W,H/2,W,0x14) @0x1c0b7a-@0x1c0b8e — ROP6_MISSION_TEXT.location).
 *  (+0x28/+0x60 is the NAME). `fieldBytes` = the `slm.png/1_<n>.bin` record
 *  (s32 desc-off at +44), `slmIndexBytes` = `slm.png/0.bin` (u32 count at
 *  +0, names offset STORED at u32@(4+count*4) — same layout
 *  render/field.js parses). Returns '' whenever the device draws nothing:
 *  short buffers,
 *  descOff < 0 (@0x1ab182 blt), null/empty string (cbz/ldrb @0x170ad8-86).
 *  Shipped: field 1 -> "서울역 광장"; field 0 -> '' (both offs -1). */
export function rop6MissionLocationForField(fieldBytes, slmIndexBytes) {
  try {
    if (!(fieldBytes instanceof Uint8Array) || fieldBytes.byteLength < 48) return '';
    if (!(slmIndexBytes instanceof Uint8Array) || slmIndexBytes.byteLength < 8) return '';
    const fdv = new DataView(fieldBytes.buffer, fieldBytes.byteOffset, fieldBytes.byteLength);
    const descOff = fdv.getInt32(44, true);
    if (descOff < 0) return '';
    const idv = new DataView(slmIndexBytes.buffer, slmIndexBytes.byteOffset, slmIndexBytes.byteLength);
    const count = idv.getUint32(0, true);
    const namesOffPtr = 4 + count * 4;
    if (!Number.isSafeInteger(namesOffPtr) || namesOffPtr < 0 || namesOffPtr + 4 > slmIndexBytes.byteLength) return '';
    const namesOff = idv.getUint32(namesOffPtr, true); // stored (parseRoP6SlmIndex); shipped 2176
    if (!Number.isSafeInteger(namesOff) || namesOff >= slmIndexBytes.byteLength) return '';
    const start = namesOff + descOff;
    if (start >= slmIndexBytes.byteLength) return '';
    let end = start;
    while (end < slmIndexBytes.byteLength && slmIndexBytes[end] !== 0) end += 1;
    if (end === start) return '';
    return new TextDecoder('utf-8', { fatal: false }).decode(slmIndexBytes.subarray(start, end));
  } catch {
    return '';
  }
}

/**
 * The device's visible-window math (`GetDrawItemIndex @0x19cd58` verbatim —
 * same shape as `rop6MissionScroll`, with the mission viewport 324 / rowH
 * 117): signed divide, the exact-remainder -1, the count-1 clamp.
 */
export function rop6MissionHintScroll(count, scroll) {
  const n = Math.max(0, Math.trunc(count) || 0);
  const { viewportH, rowH } = ROP6_MISSION_HINT_LIST;
  const max = Math.max(0, n * rowH - viewportH);
  const s = Math.min(Math.max(0, Math.trunc(scroll) || 0), max);
  if (n === 0) return { first: 0, last: -1, y0: 0, max, count: 0, scroll: s };
  const first = Math.trunc(s / rowH);
  const span = s + viewportH;
  let last = Math.trunc(span / rowH);
  if (span % rowH === 0) last -= 1;
  if (last > n - 1) last = n - 1;
  return { first, last, y0: first * rowH - s, max, count: n, scroll: s };
}

/** Hint row slot's rect at scroll state `sc` (x = anchored HintArea x = 126,
 *  clear of the Pause rail; y0 + k*rowH @0x1704b0). Anchored runtime rects —
 *  the raw member rects keep their authored (0, 385) seat. */
export function rop6MissionHintRowRect(slot, sc) {
  const { rowH } = ROP6_MISSION_HINT_LIST;
  const box = ROP6_MISSION_ANCHORED_RECTS.m_pnlHintArea;
  return {
    x: box.x,
    y: box.y + sc.y0 + (slot - sc.first) * rowH,
    w: ROP6_MISSION_ANCHORED_RECTS.m_pnlBaseHintBox.w,
    h: rowH,
  };
}

/**
 * The scroll-out release (`__Update_DrawbleHintDataIndex @0x170036-@0x17006e`):
 * rows [oldFirst, newFirst) above and (newLast, oldLast] below lose their
 * new-mark. Returns hint XLS indices (Release calls SetHintReadByGetIdx
 * with [st+0] = the hint xls row @0x16ffc8). Empty ranges release nothing.
 */
export function missionReleaseOnScroll(hints, oldSc, newSc) {
  const out = [];
  const push = (a, b) => {
    for (let i = a; i <= b; i += 1) {
      const h = hints[i];
      if (h && h.isNew) out.push(h.xlsIdx);
    }
  };
  push(oldSc.first, newSc.first - 1);
  push(newSc.last + 1, oldSc.last);
  return out;
}

/** The hide release (`ShowMenu(0) @0x170218-@0x170222`): the drawable range. */
export function missionReleaseOnHide(hints, sc) {
  const out = [];
  for (let i = sc.first; i <= sc.last; i += 1) {
    const h = hints[i];
    if (h && h.isNew) out.push(h.xlsIdx);
  }
  return out;
}

function inRect(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * Mount the screen against a model: rects, Show sets, scroll + tap intents.
 * Taps: only the hint viewport is touchable (drag scrolls; tap = no-op);
 * everywhere else -> { intent: 'none' } (zero OnAction binds on form 18).
 * `badge` is the LIVE unread count: it decrements as releases happen, like
 * menu+0x15c (@0x17006a-@0x170078); already-released rows never re-release
 * (Release skips [st+6]==0 rows @0x16ff9c-@0x16ffaa).
 */
export function mountRoP6MissionScreen(model, opts) {
  const o = opts || {};
  const scroll0 = Math.trunc(o.scroll) || 0;
  const releasedSeen = new Set(); // hint xls rows already released
  const screen = {
    model,
    formId: ROP6_MISSION_FORM_ID,
    members: ROP6_MISSION_MEMBERS,
    // Show(1) the first `shownSubs` sub panels, Show(0) the rest (@0x170b24).
    shownSubs: model.shownSubs,
    subShown: (pos) => pos >= 0 && pos < model.shownSubs,
    scroll: rop6MissionHintScroll(model.hints.length, scroll0),
    badge: model.newCount, // SetNewItemCount(count, 0); decremented live below
    tap(x, y) {
      const vp = ROP6_MISSION_ANCHORED_RECTS.m_pnlHintArea;
      if (inRect(vp, x, y)) {
        // ScrollContainer::InputProc @0x19d35c: a tap without drag is a no-op.
        return { intent: 'mission-hint-tap', scroll: screen.scroll.scroll, released: [] };
      }
      return { intent: 'none' };
    },
    drag(dy) {
      const old = screen.scroll;
      const next = rop6MissionHintScroll(model.hints.length, old.scroll + dy);
      screen.scroll = next;
      const fresh = missionReleaseOnScroll(model.hints, old, next).filter((x) => !releasedSeen.has(x));
      for (const x of fresh) releasedSeen.add(x);
      screen.badge -= fresh.length;
      return { intent: 'mission-hint-scroll', scroll: next.scroll, released: fresh };
    },
    hide() {
      const fresh = missionReleaseOnHide(model.hints, screen.scroll).filter((x) => !releasedSeen.has(x));
      for (const x of fresh) releasedSeen.add(x);
      screen.badge -= fresh.length;
      return { intent: 'mission-hide', released: fresh };
    },
  };
  return screen;
}

/**
 * Adapt a live loop handle to model inputs. Every getter the loop does not
 * expose yet lands in `refused` (names the loop hunk from CD-mission.md
 * §HANDOFFS); the caller fills those inputs synthetically or skips.
 */
export function bindRoP6MissionInputs(deps) {
  const refused = [];
  const d = deps || {};
  const need = (fn, tag) => {
    if (typeof fn === 'function') return fn;
    refused.push(`loop:${tag}`);
    return null;
  };
  const out = {
    tables: d.tables || null,
    epi: isInt(d.epi) ? d.epi : -1,
    bigGoalIdx: null,
    smallSlots: null,
    goalStateOf: need(d.goalStateOf, 'getGoalState'),
    hintSlots: null,
    hintStateOf: need(d.hintStateOf, 'getHintStateByGetIdx'),
    hintNewOf: need(d.hintNewOf, 'getHintNewByGetIdx'),
    locationText: typeof d.locationText === 'string' ? d.locationText : null,
  };
  if (!out.tables) refused.push('loop:tables');
  if (!isInt(d.epi)) refused.push('loop:epiNum');
  if (typeof d.bigGoalIdxOf === 'function' && isInt(d.epi)) {
    try {
      out.bigGoalIdx = d.bigGoalIdxOf(d.epi);
    } catch {
      refused.push('loop:bigGoalIdxOf-threw');
    }
  } else {
    refused.push('loop:bigGoalIdxOf');
  }
  if (d.smallSlots && typeof d.smallSlots.length === 'number') out.smallSlots = d.smallSlots;
  else refused.push('loop:smallSlots');
  if (d.hintSlots && typeof d.hintSlots.length === 'number') out.hintSlots = d.hintSlots;
  else refused.push('loop:hintSlots');
  if (out.locationText === null) refused.push('host:locationText');
  out.refused = refused;
  return out;
}
