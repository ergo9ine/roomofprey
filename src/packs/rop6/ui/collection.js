/** RoP6 (회색도시 2) Collection screen (gap G4): trophies / endings / artwork / sound.
 *
 * Device: `CollectionMenu` driving form 21 (`cBaseFormCollectionMenu::IDE
 * @0x940060` = 21; blob `1_20.bin` 8,368 B, 217 controls / 127 registered).
 * Reached from the in-game menu mode 3 (`InGameMenu::__Init` Create @0x178de2)
 * and the main-menu CheckClose value 6 (`MainMenu::OnSpriteEnd_CheckClose`
 * @0x191084). Four MODES ([menu+0x490], `__ChangeMode` @0x16a668) each with
 * SUB-TABS ([menu+0x494], `__ChangeSelectedTab` @0x16a4d0):
 *
 * - mode 0 TROPHY: SET_19 CHALLENGE (99 x 24 B, [xls+0x48]); cats 0..2 from
 *   s16 row+0x16 (`__Init` loop 1 @0x16ad16, `ldrsh [r7,#0x16]` @0x16ad66);
 *   subtab names from SET_07 slots +0x84/+0x88/+0x8c (`__InitMode_Trophy`
 *   @0x1691d2/@0x1691f4/@0x169218).
 * - mode 1 ENDING: SET_20 (103 x 20 B, [xls+0x50]); extra kind 0
 *   (`GetSwitchExtra(0, id)` @0x16b50c); cats 3..6 = subtab+3
 *   (`adds r1,#3` @0x16b380, cat s16 row+2 @0x16ade2); names +0x90..+0x9c.
 * - mode 2 ARTWORK: SET_21 (30 x 12 B, [xls+0x4c]); extra kind 1 (@0x16b94a);
 *   cats 7..9 = subtab+7 (`adds r1,#7` @0x16b7f0, cat s16 row+0 @0x16ae5c);
 *   names +0xa0/+0xa4/+0xa8 (first slot @0x168df6).
 * - mode 3 SOUND: SET_22 (30 x 12 B, [xls+0x54]); extra kind 2 (@0x16b72e,
 *   same shape as artwork; release case @0x16a268); cats 10..11 = subtab+10
 *   (`adds r1,#0xa` @0x16b5d4, cat s16 row+0 @0x16aed6); names +0xac/+0xb0
 *   (slots @0x168c3a/@0x168c5c).
 *
 * Mode order 0..3 = trophy/ending/artwork/sound is settled THREE ways: the
 * `__ReleaseNewFlag_SelectedCategory` mode tbb @0x16a248 (cases call
 * `SetChallengeNewRead` / `SetSwitchExtra(0|1|2, id, 2)` @0x16a2bc/@0x16a2aa/
 * @0x16a2da/@0x16a280), the mode touch panels' blob order
 * (m_pnlTouch_TrophyBtn @8176 < Ending @8208 < Artwork @8240 < Sound @8272),
 * and the `__Init` tail new-count ranges (0,2)/(3,6)/(7,9)/(10,11) @0x16aefe.
 *
 * Unlock rules (offline device):
 * - trophy row: "achieved" ⟺ `GetChallengeNewRead(id) != 0` (@0x1693cc);
 *   fresh devices seed 25 of 99 to 1 from SET_19 s8 row+0x14 (`InitChallenge`
 *   @0x151032 — BE-challenges §5). Grades are server-owned (0 offline, BE §1)
 *   and only light medals; the % uses newread, NOT grades (`__InitMode_Trophy`
 *   sums bucket+0x18 @0x16926a).
 * - extra row (ending/art/sound): `GetSwitchExtra(kind, id)` 2-bit value
 *   @0x150ad8 (base GS+0x31c0a+51*kind @0x150b02-8; count via
 *   `GetXlsCount(kind+20)` @0x150ac4): 0 = locked, 1 = new, 2 = seen.
 *   Unlocked ⟺ != 0 (`cmp r0,#0` @0x16b94e/@0x16b510/@0x16b732); new ⟺ == 1
 *   (FileData [row,#8] = 3 @0x16b9e2/@0x16b5a4).
 * - viewing a row clears new: `bic #2` @0x16a232 + `SetSwitchExtra(kind,id,2)`
 *   / `SetChallengeNewRead(id,2)` (tbb cases above), bucket +0x1a decremented.
 *
 * Row taps: trophy claim button only (live ⟺ rewardable bit6 @0x165e20;
 * fires `StartNetwork(0x2a)` @0x169a32 with qi=[row,#0x10] (key `qi` @0x7b271c)
 * through the offline server's /quest/reward echo; the NetworkCB @0x16986c
 * refreshes the row and fires `ShowPopup_Medal` @0x18f910 on every success);
 * ending rows have NO tap surface (`__TouchProcFileData_Dummy` + no touch
 * panel in the blob); artwork View → fullscreen `LoadImgSet(s16 row+8)`
 * @0x169e88 in m_pnlArtworkScreen, tap closes (`OnKeypress_ArtworkScreen`
 * @0x165fb8, 10-draw DeltaFrame guard @0x165fde, release-inside check
 * @0x165fec); sound Play → `ChStopSound` @0x169d00 + `ChSetVol` @0x169d22 +
 * `ChPlaySound(s16 row+2)` @0x169d3c, Stop → `ChStopSound` @0x169f58; the BGM
 * backup (`__InitMode_Sound` tail @0x168d78-9e) restores via
 * `__PlayBackupedSound` @0x169ff4 on mode-leave/close (@0x16a74e/@0x16a8fc/
 * @0x16a0c6 tail). Challenge 22 is structurally unclaimable: its counter
 * caps at 533 < 597 (tier [−1,−1,597]), so rewardable(22) never arms.
 *
 * Record: `.analysis/rop6/audit/CC-collection.md`.
 * @module ui/rop6/collection
 */
import { rop6UiError } from './errors.js';
import { getRoP6Text } from '../core/tables.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

const COLLECTION_SCREEN_POLICY = new WeakMap();

/** Form id of the collection screen. */
export const ROP6_COLLECTION_FORM = 21;

/** CollectionMenu::Create @0x16b064 — the screen's only entry (BD §2.6). */
export const ROP6_COLLECTION_CREATE = 0x16b064;

/** Per-mode static join. `catBase`/`catCount` = global categories 0..11
 *  (buckets at menu+0x4b0+cat*16, `__Init` @0x16acd0); `set`/`kind` = the
 *  sheet and extra kind; `subSlots` = SET_07 u32 slots of the subtab names;
 *  `rateSlot` = SET_07 slot of the `... 수집율 %d%% (%d/%d)` template;
 *  `pitch` = FileBase template h (row pitch, `adds r5,r5,r7` @0x168894 with
 *  r7 = [[member]+0x28] @0x168858); `touch`/`base` = anchored Form 21 rects
 *  (rop6AdjustFormTree: base x=377, w=903, y=86, h=621). */
export const ROP6_COLLECTION_MODES = Object.freeze([
  {
    idx: 0, key: 'trophy', set: 19, kind: null, catBase: 0, catCount: 3,
    subSlots: [0x84, 0x88, 0x8c], rateSlot: 0x6c, lockedSlot: 0x7c,
    pitch: 224, fileBase: { x: 377, y: 86, w: 941, h: 224, off: 1340 },
    base: { x: 377, y: 86, w: 903, h: 621, off: 1304 },
    touch: { x: 158, y: 78, w: 220, h: 104, off: 8176, id16: 0x7a },
  },
  {
    idx: 1, key: 'ending', set: 20, kind: 0, catBase: 3, catCount: 4,
    subSlots: [0x90, 0x94, 0x98, 0x9c], rateSlot: 0x70, lockedSlot: 0x80,
    pitch: 203, fileBase: { x: 377, y: 86, w: 903, h: 203, off: 3276 },
    base: { x: 377, y: 86, w: 903, h: 621, off: 3240 },
    touch: { x: 158, y: 182, w: 220, h: 104, off: 8208, id16: 0x7b },
  },
  {
    idx: 2, key: 'artwork', set: 21, kind: 1, catBase: 7, catCount: 3,
    subSlots: [0xa0, 0xa4, 0xa8], rateSlot: 0x74, lockedSlot: 0x80,
    pitch: 150, fileBase: { x: 377, y: 86, w: 903, h: 150, off: 4180 },
    base: { x: 377, y: 86, w: 903, h: 621, off: 4144 },
    touch: { x: 158, y: 286, w: 220, h: 104, off: 8240, id16: 0x7c },
  },
  {
    idx: 3, key: 'sound', set: 22, kind: 2, catBase: 10, catCount: 2,
    subSlots: [0xac, 0xb0], rateSlot: 0x78, lockedSlot: 0x80,
    pitch: 150, fileBase: { x: 377, y: 86, w: 903, h: 150, off: 4180 },
    base: { x: 377, y: 86, w: 903, h: 621, off: 4144 },
    touch: { x: 158, y: 390, w: 220, h: 104, off: 8272, id16: 0x7d },
  },
]);

/** Sub-tab touch buttons (anchored Form 21 via rop6AdjustFormTree: TabBtn0..3
 *  align 1:1 with painted m_sgTabBtn0..3 at x=378..840). Only the first
 *  `catCount` are live per mode. */
export const ROP6_COLLECTION_TABTOUCH = Object.freeze([
  { x: 377, y: -8, w: 154, h: 84, off: 8048, id16: 0x76 },
  { x: 531, y: -8, w: 154, h: 84, off: 8080, id16: 0x77 },
  { x: 685, y: -8, w: 154, h: 84, off: 8112, id16: 0x78 },
  { x: 840, y: -8, w: 154, h: 84, off: 8144, id16: 0x79 },
]);

/** Per-tab new marks (m_sgTabBtn{N}_NewMark @7696/7780/7864/7948): shown ⟺
 *  the tab's ==1 counter > 0 (loop @0x169076-9c). RAW authored `1_20.bin`
 *  element order/rects (blob-exact; visual tab v sits at TABMARKS[v]; sub s
 *  shows on visual catCount-1-s). Runtime rendering must use
 *  ROP6_COLLECTION_TABMARKS_ANCHORED instead. */
export const ROP6_COLLECTION_TABMARKS = Object.freeze([
  { x: 728, y: -20, w: 114, h: 69, off: 7696 },
  { x: 573, y: -20, w: 114, h: 69, off: 7780 },
  { x: 419, y: -20, w: 114, h: 69, off: 7864 },
  { x: 265, y: -20, w: 114, h: 69, off: 7948 },
]);

/** Anchored `rop6AdjustFormTree(1280, 768)` tab-mark rects over `1_20.bin`,
 *  in visual 0..3 order (offsets 7696/7780/7864/7948). Runtime painters use
 *  these; ROP6_COLLECTION_TABMARKS keeps the raw authored bytes. */
export const ROP6_COLLECTION_TABMARKS_ANCHORED = Object.freeze([
  { x: 438, y: -20, w: 114, h: 69, off: 7696 },
  { x: 593, y: -20, w: 114, h: 69, off: 7780 },
  { x: 747, y: -20, w: 114, h: 69, off: 7864 },
  { x: 901, y: -20, w: 114, h: 69, off: 7948 },
]);

/** Screen furniture rects from the form-21 blob. */
export const ROP6_COLLECTION_RECTS = Object.freeze({
  cancel: { x: 4, y: -8, w: 135, h: 106, off: 8304, id16: 0x7e }, // m_pnlTouch_CancelBtn -> OnAction @0x16a448
  eachRate: { x: 169, y: 719, w: 464, h: 35, off: 5896, id16: 0x60 }, // m_pnlEachModeCompRateArea (anchored 1_20.bin)
  totalRate: { x: 596, y: 719, w: 668, h: 35, off: 5864, id16: 0x5f }, // m_pnlTotalCompRateArea (anchored 1_20.bin)
  artworkScreen: { x: 0, y: 0, w: 1280, h: 768, off: 8336, id16: 0x7f }, // m_pnlArtworkScreen
  // Row-button touch rects, ROW-LOCAL (anchored Form 21 abs minus FileBase origin):
  claimBtn: { x: 722, y: 52, w: 127, h: 101, off: 2892 }, // m_pnlTouch_TrophyFile_Reword_AcceptBtn (1099,138)-(377,86)
  viewBtn: { x: 25, y: 33, w: 124, h: 75, off: 4904 }, // m_pnlTouch_ArtSoundFile_ViewBtn/PlayBtn (402,119)-(377,86)
  // Row text/graphic cells, ROW-LOCAL (paint + hit docs):
  trophyCells: {
    indexBg: { x: 29, y: 26, w: 66, h: 55, off: 1576 },
    index: { x: 29, y: 36, w: 66, h: 35, off: 1608 }, title: { x: 101, y: 31, w: 621, h: 45, off: 1640 },
    detail: { x: 50, y: 96, w: 674, h: 35, off: 1756 }, gageBg: { x: 50, y: 140, w: 512, h: 32, off: 1824 },
    gage: { x: 56, y: 147, w: 500, h: 16, off: 1872 }, count: { x: 56, y: 153, w: 500, h: 25, off: 1904 },
    bronze: { x: 571, y: 128, w: 53, h: 63, off: 1972 }, silver: { x: 612, y: 128, w: 53, h: 63, off: 2104 },
    gold: { x: 653, y: 128, w: 53, h: 63, off: 2236 }, locked: { x: 60, y: 82, w: 771, h: 35, off: 3008 },
  },
  endingCells: {
    indexBg: { x: 34, y: 26, w: 66, h: 55, off: 3500 },
    index: { x: 34, y: 36, w: 66, h: 35, off: 3532 }, title: { x: 106, y: 31, w: 615, h: 45, off: 3564 },
    detail: { x: 55, y: 96, w: 760, h: 35, off: 3680 }, hint: { x: 105, y: 132, w: 715, h: 35, off: 3796 },
    hintMark: { x: 55, y: 136, w: 40, h: 28, off: 3748 }, locked: { x: 60, y: 75, w: 733, h: 35, off: 3912 },
  },
  artSoundCells: {
    indexBg: { x: 157, y: 44, w: 66, h: 55, off: 4404 },
    index: { x: 157, y: 54, w: 66, h: 35, off: 4436 }, title: { x: 224, y: 49, w: 601, h: 45, off: 4468 },
    locked: { x: 60, y: 49, w: 733, h: 35, off: 4836 },
  },
  sbar: { x: 1230, y: 131, w: 34, h: 550, off: 3040 }, // m_pnlTrophyFile_SBar (anchored; ending/art twins share it)
  // m_sgSoundPlayingMark @5732 (bound to menu+0x214): a GLOBAL static mark —
  // no position writes exist (5 readers: Show(1) @0x169d40 on play, Show(0)
  // @0x169f5c on stop / @0x16a048 on restore / @0x16afde at init,
  // ChangeState(2) @0x16a0b2 on disappear). Shown ⟺ a preview is playing.
  playingMark: { x: 306, y: 470, w: 67, h: 27, off: 5732 },
  // Per-mode new-count digit panels (m_pnlUpdateCount_<Mode><2,1,0>):
  // right-aligned slots — ones rightmost. Counts render via
  // UIHelper_UpdateCnt::SetUpdateDataCount @0x19def8 (`%d` ≤99 @0x7b3068,
  // `99+` above @0x7b3064); the per-panel char assignment is the port's
  // right-aligned rule (geometry exact, mapping inferred).
  updateCounts: Object.freeze([
    Object.freeze([
      { x: 361, y: 82, w: 22, h: 35, off: 6452 }, { x: 346, y: 82, w: 37, h: 35, off: 6548 }, { x: 332, y: 82, w: 51, h: 35, off: 6644 },
    ]),
    Object.freeze([
      { x: 361, y: 186, w: 22, h: 35, off: 6780 }, { x: 346, y: 186, w: 37, h: 35, off: 6876 }, { x: 332, y: 186, w: 51, h: 35, off: 6972 },
    ]),
    Object.freeze([
      { x: 361, y: 290, w: 22, h: 35, off: 7108 }, { x: 346, y: 290, w: 37, h: 35, off: 7204 }, { x: 332, y: 290, w: 51, h: 35, off: 7300 },
    ]),
    Object.freeze([
      { x: 361, y: 394, w: 22, h: 35, off: 7436 }, { x: 346, y: 394, w: 37, h: 35, off: 7532 }, { x: 332, y: 394, w: 51, h: 35, off: 7628 },
    ]),
  ]),
});

/** SET_07 (enum 7, [xls+0x18]) u32 slots the collection screen reads. */
export const ROP6_COLLECTION_SET07 = Object.freeze({
  totalRate: 0x68, trophyRate: 0x6c, endingRate: 0x70, artworkRate: 0x74, soundRate: 0x78,
  trophyLocked: 0x7c, extraLocked: 0x80,
});

/** The trophy-claim network task (`movs r0,#0x2a` @0x169a28 +
 *  `StartNetwork` @0x1979ac @0x169a32; qi=[row,#0x10] @0x1699c8, key `qi`
 *  @0x7b271c; NetCB @0x16986c). SET_05 row 42 = `quest/reward`. */
export const ROP6_COLLECTION_CLAIM_TASK = 0x2a;

/** SET_07 grade-NAME slots per NetworkCB @0x16986c medal path (GetXlsString
 *  @0x1922ac feeds r8): bronze 0x2f4 (@0x169932), gold 0x2fc (@0x169948),
 *  silver 0x2f8 (@0x16995e); the none path sets r8 = "" (word @0x16997c +
 *  pc = 0x7b15ec, the zero pad after `+%d`). Grades: bit4→2 / bit3→1 /
 *  bit2→0 / none→0xff→−1 (sxtb @0x16990c). */
export const ROP6_COLLECTION_MEDAL_SLOTS = Object.freeze({
  none: -1, bronze: 0x2f4, silver: 0x2f8, gold: 0x2fc,
});

/** SET_07 template slots of the two `ShowPopup_Medal` @0x18f910 buffers (all
 *  four paths converge @0x1698c0): body = sprintf(slot 0x2ec, r8)
 *  @0x1698d8-8e; title = sprintf(slot 0x2f0, r8, [row,#0x58] points @0x16988e)
 *  @0x1698fc-904; call ShowPopup_Medal(title, grade, body, 0,0,0,0) @0x169916.
 *  Slot 0x2ec carries `%s`; 0x2f0 carries `%s` + `%d`. */
export const ROP6_COLLECTION_MEDAL_BODY_SLOT = 0x2ec;
export const ROP6_COLLECTION_MEDAL_TITLE_SLOT = 0x2f0;

/** Artwork close-guard draws: open runs DeltaFrame Init(0,100,10) @0x169eb6
 *  (step +10/draw @0x166e76) and the close tap needs int(elapsed+0.5) > 99
 *  (`cmp #0x63` @0x165fde) — 10 OnDraw calls before a tap can close. Close
 *  re-arms Init(100,0,10) @0x165ff8 (fade-out; hide at 0 @0x16700c). */
export const ROP6_COLLECTION_ART_GUARD_DRAWS = 10;

/** Challenge 22 (profile-collector): SET_19 row 22 has tiers [-1, -1, 597]
 *  with the grade-2 bar at 597. All 597/597 SET_14 profiles are live via the
 *  @B 0x1dbbe0 /quest/reward completion pump (net.js Task 42). */
export const ROP6_COLLECTION_CHALLENGE22 = Object.freeze({ id: 22, cap: 597, bar: 597 });

/** Sheet row layouts (strides from the shipped xlsx; fields from readers). */
export const ROP6_COLLECTION_SHEETS = Object.freeze({
  19: { count: 99, stride: 24, catAt: 0x16, nameAt: 0, descAt: 4 },
  20: { count: 103, stride: 20, catAt: 2, nameAt: 4, descAt: 8, hintAt: 12, epiAt: 16 },
  21: { count: 30, stride: 12, catAt: 0, nameAt: 4, epiAt: 2, setAt: 8, cutAt: 10 },
  22: { count: 30, stride: 12, catAt: 0, nameAt: 4, sndAt: 2, epiAt: 10 },
});

const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

function needTables(tables) {
  if (!tables || !tables.sheets) throw rop6UiError('bad-tables', 'collection needs parseRoP6Tables output');
}

function sheetRows(tables, set) {
  const key = `SET_${String(set).padStart(2, '0')}`;
  const sh = tables.sheets[key];
  if (!sh) throw rop6UiError('bad-sheet', `collection needs sheet ${key}`);
  return sh;
}

function set07(tables, slot) {
  const sh = sheetRows(tables, 7);
  const v = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
  return getRoP6Text(tables, v.getUint32(slot, true));
}

/** One trophy row's switch-driven fields from a SET_19 row view (shared by
 *  the model build and the post-claim NetworkCB refresh @0x169892/@0x1698a0). */
function trophyRowFields({ tables, v, o, lay, id, getNewread, getGrade, getCounter, getRewardable, tiersOf }) {
  const row = {};
  const nr = getNewread(id) | 0;
  const achieved = nr !== 0; // GetChallengeNewRead != 0 @0x1693cc
  row.achieved = achieved;
  row.isNew = nr === 1; // FileData = 3 @0x169568
  row.grade = getGrade(id) | 0;
  row.counter = getCounter(id) | 0;
  row.rewardable = getRewardable(id) | 0;
  row.claimable = row.rewardable === 1; // bit6 TouchProc @0x165e20, set @0x16957c
  if (achieved) {
    row.name = getRoP6Text(tables, v.getUint32(o + lay.nameAt, true)); // title row-direct in Draw @0x167b00 ([r2])
    row.desc = getRoP6Text(tables, v.getUint32(o + lay.descAt, true)); // [r6,#4] -> +0x4c @0x169412-0x16942e
    const tiers = tiersOf(id);
    if (tiers) {
      const g = row.grade === 3 ? 2 : row.grade; // clamp @0x150dae (GetChallengeCnt)
      const live = tiers.map((t, gi) => [t, gi]).filter(([t]) => t !== -1);
      const next = g === 0 ? tiers[live[0][1]] : (tiers[Math.min(g, 2)] === -1 ? live[live.length - 1][0] : tiers[Math.min(g, 2)]);
      const max = live.length ? live[live.length - 1][0] : 0;
      row.next = next; row.max = max;
      row.cur = (next >= max && row.counter > next) ? next : row.counter; // clamp @0x16945c-62
      row.over9998 = next > 9998; // alt-format leg: `movw #0x270e` @0x16946a, `cmp` @0x16946e (dead on shipped data: tier max 597)
      row.points = 0;
      for (let t = Math.min(row.grade, 2); t <= 2; t += 1) { // cascade @0x1694ce-fa
        const th = tiers[t]; const pt = tierPointsOf(v, o, t);
        if ((t === 0 ? th > 0 : th >= 0) && pt > 0) { row.points = pt; break; }
      }
    } else {
      row.next = null; row.max = null; row.cur = row.counter; row.over9998 = false; row.points = 0;
    }
  } else {
    row.name = set07(tables, ROP6_COLLECTION_SET07.trophyLocked); // @0x16958e slot +0x7c
    row.desc = null; row.next = null; row.max = null; row.cur = 0; row.over9998 = false; row.points = 0;
  }
  return row;
}

/** Build the per-(mode, subtab) row lists from shipped sheets + switch pools.
 *  `sw` accessors (all optional; absent = honest offline-fresh zeros):
 *  getExtra(kind,id)->0..3, getNewread(id), getGrade(id), getCounter(id),
 *  getRewardable(id), tiers(id)->[t0,t1,t2]|null (SET_19 thresholds),
 *  setExtra(kind,id,v) / setNewread(id,v) (release writers; absent = refused).
 *  Row order = sheet order within each category (bucket push order, `__Init`;
 *  no sort call exists on the trophy/extra paths). */
export function roP6CollectionRowsModel({ tables, sw = {} } = {}) {
  needTables(tables);
  const getExtra = sw.getExtra ?? (() => 0);
  const getNewread = sw.getNewread ?? (() => 0);
  const getGrade = sw.getGrade ?? (() => 0);
  const getCounter = sw.getCounter ?? (() => 0);
  const getRewardable = sw.getRewardable ?? (() => 0);
  const tiersOf = sw.tiers ?? (() => null);
  const modes = ROP6_COLLECTION_MODES.map((m) => {
    const sh = sheetRows(tables, m.set);
    const lay = ROP6_COLLECTION_SHEETS[m.set];
    const v = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
    const subs = [];
    for (let s = 0; s < m.catCount; s += 1) subs.push({ sub: s, cat: m.catBase + s, name: set07(tables, m.subSlots[s]), rows: [] });
    for (let id = 0; id < sh.count; id += 1) {
      const o = id * lay.stride;
      const rel = v.getInt16(o + lay.catAt, true);
      if (rel < 0 || rel >= m.catCount) continue; // no shipped row falls here (asserted in tests)
      const row = { id, pos: subs[rel].rows.length };
      if (m.key === 'trophy') {
        Object.assign(row, trophyRowFields({ tables, v, o, lay, id, getNewread, getGrade, getCounter, getRewardable, tiersOf }));
      } else {
        const st = getExtra(m.kind, id) | 0; // GetSwitchExtra @0x150ad8
        row.state = st;
        row.unlocked = st !== 0; // cmp r0,#0 @0x16b94e/@0x16b510/@0x16b732
        row.isNew = st === 1; // FileData = 3 @0x16b9e2/@0x16b5a4
        if (row.unlocked) {
          row.name = getRoP6Text(tables, v.getUint32(o + lay.nameAt, true));
          if (m.key === 'ending') {
            row.desc = getRoP6Text(tables, v.getUint32(o + lay.descAt, true)); // row+8 @0x16b44e
            row.hint = getRoP6Text(tables, v.getUint32(o + lay.hintAt, true)); // row+12 @0x16b46c
            row.hasHint = row.hint.length > 0; // bit2 @0x16b48e
          } else if (m.key === 'artwork') {
            row.set = v.getInt16(o + lay.setAt, true); // LoadImgSet arg @0x169e82
            row.cut = v.getInt16(o + lay.cutAt, true); // +0x28 arg @0x169e98
          } else {
            row.soundId = v.getInt16(o + lay.sndAt, true); // ChPlaySound arg @0x169d34
          }
        } else {
          row.name = set07(tables, ROP6_COLLECTION_SET07.extraLocked); // +0x80 @0x16b95e/@0x16b520/@0x16b742
          row.desc = null; row.hint = null; row.hasHint = false;
        }
      }
      subs[rel].rows.push(row);
    }
    return { ...m, subs };
  });
  const total = { got: 0, total: 0 };
  for (const m of modes) {
    let got = 0; let totalN = 0;
    for (const s of m.subs) {
      for (const r of s.rows) {
        totalN += 1;
        if (m.key === 'trophy' ? r.achieved : r.unlocked) got += 1; // bucket+0x18 sums @0x16926a/@0x1690a8
      }
    }
    m.rate = roP6CollectionRate(got, totalN);
    m.rateText = roP6CollectionRateText(set07(tables, m.rateSlot), m.rate);
    total.got += got; total.total += totalN;
  }
  const totalRate = roP6CollectionRate(total.got, total.total);
  return {
    modes,
    tables, // retained for the claim refresh (SET_19 row bytes) + medal texts
    sw: { getExtra, getNewread, getGrade, getCounter, getRewardable, tiersOf },
    totalRate,
    totalRateText: roP6CollectionRateText(set07(tables, ROP6_COLLECTION_SET07.totalRate), totalRate),
    /** New-badge counts per mode (bucket+0x1a ==1 sums, `__GetNewItemCount_RangedCategory` @0x16a0cc). */
    newCounts: modes.map((m) => m.subs.reduce((n, s) => n + s.rows.filter((r) => r.isNew).length, 0)),
    subNewCounts: modes.map((m) => m.subs.map((s) => s.rows.filter((r) => r.isNew).length)),
  };
}

function tierPointsOf(v, o, t) {
  return v.getInt16(o + 0xa + t * 4, true); // +0xa/+0xe/+0x12 @0x1694d6/@0x1694ea/@0x1694fa
}

/** 100*got/total via truncating divide (`__aeabi_idiv` @0x169296), min 1% when
 *  got > 0 but the quotient is 0 (@0x16929a-0x1692bc). total = 0 yields 0%. */
export function roP6CollectionRate(got, total) {
  if (!(total > 0)) return { got, total, pct: 0 };
  let pct = Math.trunc((100 * got) / total);
  if (got > 0 && pct === 0) pct = 1;
  return { got, total, pct };
}

/** Fill the shipped `... 수집율 %d%% (%d/%d)` template (sprintf @0x1692da). */
export function roP6CollectionRateText(template, rate) {
  return template.replace('%d%%', `${rate.pct}%`).replace('%d', String(rate.got)).replace('%d', String(rate.total));
}

/** Drawable window over a subtab list: GetDrawItemIndex @0x19cd58 semantics
 *  (same ScrollContainer family as the episode list — AX-ui4 §3: signed
 *  first = trunc(scroll/pitch), exact-remainder -1, last clamped to count-1,
 *  y0 = first*pitch - scroll). `scroll` = [menu+0x624] px, clamped 0..max. */
export function rop6CollectionWindow(count, scroll, pitch, viewport) {
  const n = Math.max(0, Math.trunc(count) || 0);
  const max = Math.max(0, n * pitch - viewport); // maxScroll @0x19cd0c
  const sc = Math.min(Math.max(0, Math.trunc(scroll) || 0), max); // clamp @0x19cfe0
  if (n === 0) return { first: 0, last: -1, y0: 0, scroll: sc, max, count: 0 };
  const first = Math.trunc(sc / pitch); // signed idiv @0x19cd6e
  const span = sc + viewport;
  let last = Math.trunc(span / pitch);
  if (span % pitch === 0) last -= 1; // exact-remainder -1 @0x19cd8c-@0x19cd9e
  if (last > n - 1) last = n - 1; // count-1 clamp @0x19cda0-@0x19cdaa
  return { first, last, y0: first * pitch - sc, scroll: sc, max, count: n };
}

/** Row rect in form space: base origin + scrolled pitch stack (OnDraw loop
 *  `adds r5,r5,r7` @0x168894; origin members +0x788/+0x78c unread — the base
 *  panel origin stands in, flagged in the record). */
export function rop6CollectionRowRect(mode, index, win) {
  return { x: mode.base.x, y: mode.base.y + win.y0 + (index - win.first) * mode.pitch, w: mode.base.w, h: mode.pitch };
}

function clearCollectionPlayingOnExit(st, policy, site) {
  if (st.playing !== null && applyRoP6Patch(policy, 'ROP6-B21', site, { playingId: st.playing.id, mode: st.mode })) {
    st.playing = null;
    st.markShown = false;
  }
}

/** Mount the collection screen over a parsed form-21 + rows model. Taps are
 *  pure rect tests (the anchored Form 21 rects above); `at` also reports the form hit
 *  offset so hosts can cross-check against mountRoP6Screen(form).hitAt. */
export function mountRoP6CollectionScreen(form, model, opts = {}) {
  if (!form || form.formId !== ROP6_COLLECTION_FORM) {
    throw rop6UiError('bad-form', `collection mounts form 21, got ${form && form.formId}`);
  }
  if (!model || !Array.isArray(model.modes) || model.modes.length !== 4) {
    throw rop6UiError('bad-model', 'collection needs roP6CollectionRowsModel output');
  }
  const sw = opts.sw ?? {};
  const patchPolicy = policyOf(opts);
  const st = {
    mode: 0, // [menu+0x490]; default 0 = trophy (Create path; __ChangeMode(0) first leg)
    prevMode: 0, // mode before the last CHANGED tapMode (the sound enter/leave edge)
    modeChanged: false, // the last tapMode crossed modes (same-mode early-outs @0x16a676-78: no re-init, no restore)
    sub: 0, // [menu+0x494]; mode change reselects 0 (tail bl @0x16a6aa)
    scroll: 0, // [menu+0x624]
    artOpen: null, // m_pnlArtworkScreen shown with {mode,row,set,cut,age}
    artFade: null, // close fade-out {age} (Init(100,0,10) @0x165ff8; hide at 0 @0x16700c; input-unblocking)
    playing: null, // [menu+0x7f4] playing row {id,soundId} (ctor −1 @0x167534; set @0x169e74; cleared on mode-leave/cancel under ROP6-B21)
    markShown: false, // m_sgSoundPlayingMark @menu+0x214 (Show(1) @0x169d40 on play; hidden on stop @0x169f5c / restore @0x16a048 / init @0x16afde / disappear @0x16a0b2)
  };
  const cur = () => model.modes[st.mode];
  const sub = () => cur().subs[st.sub];
  const win = () => rop6CollectionWindow(sub().rows.length, st.scroll, cur().pitch, cur().base.h);

  function tapMode(x, y) {
    for (const m of model.modes) {
      if (inRect(m.touch, x, y)) {
        if (st.mode !== m.idx) {
          st.prevMode = st.mode; st.mode = m.idx; st.sub = 0; st.scroll = 0; st.artOpen = null;
          st.modeChanged = true;
          if (st.prevMode === 3) {
            st.markShown = false; // leaving sound: restore hides the mark (@0x16a048/@0x16a0b2)
            clearCollectionPlayingOnExit(st, patchPolicy, 'ui/collection.leaveSoundMode');
          }
        } else {
          st.modeChanged = false; // __ChangeMode same-mode early-out @0x16a676-78
        }
        return { kind: 'mode', mode: m.idx, key: m.key };
      }
    }
    return { kind: 'none', why: 'hit-elsewhere' };
  }
  function tapTab(x, y) {
    for (let t = 0; t < cur().catCount; t += 1) {
      if (inRect(ROP6_COLLECTION_TABTOUCH[t], x, y)) {
        if (st.sub !== t) { st.sub = t; st.scroll = 0; }
        return { kind: 'subtab', mode: st.mode, sub: t, cat: cur().catBase + t, rows: sub().rows.length };
      }
    }
    return { kind: 'none', why: 'hit-elsewhere' };
  }
  function tapRow(x, y) {
    if (st.artOpen) return { kind: 'none', why: 'artwork-open' }; // screen covers the list
    const m = cur();
    if (!inRect(m.base, x, y)) return { kind: 'none', why: 'hit-elsewhere' };
    const w = win();
    for (let i = w.first; i <= w.last; i += 1) {
      const rr = rop6CollectionRowRect(m, i, w);
      if (!inRect(rr, x, y)) continue;
      const row = sub().rows[i];
      const lx = x - rr.x; const ly = y - rr.y;
      if (m.key === 'trophy') {
        // Only the claim button is hit-tested (TouchProc @0x165da8 walks
        // [0x61c..0x620] and tests ONLY bit6 @0x165e20; the row body is
        // nothing). The button arms ⟺ rewardable==1 (@0x169576/@0x16957c).
        if (row.claimable && inRect(ROP6_COLLECTION_RECTS.claimBtn, lx, ly)) {
          return { kind: 'claim', id: row.id, qi: row.id, task: ROP6_COLLECTION_CLAIM_TASK, cite: '@0x165e20/@0x169a32' };
        }
        return { kind: 'none', why: 'trophy-body-untappable' };
      }
      if (m.key === 'ending') return { kind: 'none', why: 'ending-dummy-touch (@0x165b4c)' };
      if (!row.unlocked) return { kind: 'none', why: 'locked-row-no-button (@0x165c3a)' };
      if (!inRect(ROP6_COLLECTION_RECTS.viewBtn, lx, ly)) return { kind: 'none', why: 'row-body-untappable' };
      if (m.key === 'artwork') {
        st.artOpen = { mode: st.mode, sub: st.sub, index: i, id: row.id, set: row.set, cut: row.cut, age: 0 };
        st.artFade = null;
        return { kind: 'view-art', id: row.id, set: row.set, cut: row.cut, cite: '@0x169e88' };
      }
      // The row whose idx == [menu+0x7f4] shows the Stop clone (BuildData
      // @0x169b82-8e); its tap runs OnBtnAction_SoundStop @0x169f24.
      if (st.playing && st.playing.id === row.id) {
        return { kind: 'stop-sound', id: row.id, soundId: row.soundId, cite: '@0x169f24' };
      }
      return { kind: 'play-sound', id: row.id, soundId: row.soundId, cite: '@0x169d3c' };
    }
    return { kind: 'none', why: 'hit-elsewhere' };
  }
  const screen = {
    formId: ROP6_COLLECTION_FORM,
    state: st,
    model,
    mode: () => cur(),
    subtab: () => sub(),
    window: win,
    rowRect: (i) => rop6CollectionRowRect(cur(), i, win()),
    tapMode, tapTab, tapRow,
    tapCancel(x, y) {
      if (inRect(ROP6_COLLECTION_RECTS.cancel, x, y)) {
        clearCollectionPlayingOnExit(st, patchPolicy, 'ui/collection.tapCancel');
        return { kind: 'cancel', cite: '@0x16a448' };
      }
      return { kind: 'none', why: 'hit-elsewhere' };
    },
    tapArtwork(x, y) {
      if (!st.artOpen) return { kind: 'none', why: 'artwork-closed' };
      if (inRect(ROP6_COLLECTION_RECTS.artworkScreen, x, y)) {
        // The 99-unit guard: int(elapsed+0.5) > 99 @0x165fbe-@0x165fe0 with
        // +10/draw from Init(0,100,10) — fewer than 10 draws swallow the tap.
        if ((st.artOpen.age | 0) < ROP6_COLLECTION_ART_GUARD_DRAWS) {
          return { kind: 'none', why: 'artwork-guard-99 (@0x165fde)', age: st.artOpen.age | 0 };
        }
        const was = st.artOpen; st.artOpen = null;
        st.artFade = { age: 0, set: was.set, cut: was.cut }; // fade-out Init(100,0,10) @0x165ff8
        return { kind: 'close-art', was, cite: '@0x165fec' };
      }
      return { kind: 'none', why: 'hit-elsewhere' };
    },
    /** Advance the artwork DeltaFrame ages by n draws (hosts call once per
     *  frame while art is open/fading; open fades 0→100, close 100→0). */
    stepArt(n = 1) {
      const k = Math.max(0, Math.trunc(n) || 0);
      if (st.artOpen) st.artOpen.age = Math.min(ROP6_COLLECTION_ART_GUARD_DRAWS, (st.artOpen.age | 0) + k);
      if (st.artFade) {
        st.artFade.age += k;
        if (st.artFade.age >= ROP6_COLLECTION_ART_GUARD_DRAWS) st.artFade = null; // elapsed 0 → hide @0x16700c
      }
      return { open: st.artOpen ? { ...st.artOpen } : null, fading: st.artFade ? { ...st.artFade } : null };
    },
    scrollTo(px) {
      const w = rop6CollectionWindow(sub().rows.length, px, cur().pitch, cur().base.h);
      st.scroll = w.scroll;
      return w;
    },
    scrollBy(dy) {
      const w = rop6CollectionWindow(sub().rows.length, st.scroll + (dy | 0), cur().pitch, cur().base.h);
      st.scroll = w.scroll;
      return w;
    },
    /** Mirror `__ReleaseNewFlag_SelectedCategory` over rows [first..last] of
     *  the CURRENT subtab: returns the writes the host must persist. */
    releaseNew(first, last) {
      const rows = sub().rows;
      const writes = [];
      const lo = Math.max(0, first | 0); const hi = Math.min(rows.length - 1, last | 0);
      for (let i = lo; i <= hi; i += 1) {
        if (!rows[i].isNew) continue;
        if (cur().key === 'trophy') {
          if (typeof sw.setNewread === 'function') { sw.setNewread(rows[i].id, 2); writes.push({ id: rows[i].id, to: 2 }); } // @0x16a2bc
          else return { refusal: 'rop6-collection-release-needs-host', mode: cur().key, cite: '@0x16a2bc' };
        } else {
          if (typeof sw.setExtra === 'function') { sw.setExtra(cur().kind, rows[i].id, 2); writes.push({ kind: cur().kind, id: rows[i].id, to: 2 }); } // @0x16a2aa/@0x16a2da/@0x16a280
          else return { refusal: 'rop6-collection-release-needs-host', mode: cur().key, cite: '@0x16a2aa' };
        }
        rows[i].isNew = false;
      }
      if (writes.length > 0) {
        if (Array.isArray(model.subNewCounts) && Array.isArray(model.subNewCounts[st.mode])) {
          model.subNewCounts[st.mode][st.sub] = rows.filter((r) => r.isNew).length;
        }
        if (Array.isArray(model.newCounts)) {
          model.newCounts[st.mode] = cur().subs.reduce((n, s) => n + s.rows.filter((r) => r.isNew).length, 0);
        }
      }
      return { writes };
    },
  };
  COLLECTION_SCREEN_POLICY.set(screen, patchPolicy);
  return screen;
}

/** The NetworkCB @0x16986c medal dispatch from a refreshed row's grade:
 *  bit4 (grade 3) → r5=2 @0x16993e, bit3 (grade 2) → r5=1 @0x169954,
 *  bit2 (grade 1) → r5=0 @0x16992a, none → r5=0xff @0x1698b6 (→ −1 via
 *  `sxtb` @0x16990c). Returns the ShowPopup_Medal @0x18f910 grade + the
 *  grade-NAME slot (r8 source; none = −1, the "" at 0x7b15ec). */
export function rop6CollectionMedalForGrade(grade) {
  const g = grade | 0;
  if (g >= 3) return { grade: 2, slot: ROP6_COLLECTION_MEDAL_SLOTS.gold, path: 'gold' };
  if (g === 2) return { grade: 1, slot: ROP6_COLLECTION_MEDAL_SLOTS.silver, path: 'silver' };
  if (g === 1) return { grade: 0, slot: ROP6_COLLECTION_MEDAL_SLOTS.bronze, path: 'bronze' };
  return { grade: -1, slot: ROP6_COLLECTION_MEDAL_SLOTS.none, path: 'none' };
}

/** Device-shaped sprintf for the medal buffers: first `%s` ← string, first
 *  `%d` ← int (the shipped templates carry exactly one of each at most). */
export function roP6CollectionSprintfMedal(template, s, d) {
  let out = String(template);
  if (typeof s === 'string') out = out.replace('%s', s);
  if (d !== undefined) out = out.replace('%d', String(d | 0));
  return out;
}

/** Re-read one trophy row's switch-driven fields after a T42 exchange (the
 *  NetworkCB refresh: `__SetTrophyFileData` @0x16938c + `__BuildData_TrophyFile`
 *  @0x1695e8). Mutates the row in place; returns it (or a refusal when the
 *  row id is unknown). Grades/rewardable only move if the server's response
 *  legs wrote them — the bridge echo carries result_point only, so a claim
 *  normally refreshes to the same values (AV24 §2). */
export function refreshRoP6CollectionTrophyRow(model, id) {
  const m = model && Array.isArray(model.modes) ? model.modes[0] : null;
  if (!m || m.key !== 'trophy' || !model.tables || !model.sw) {
    return { refusal: 'rop6-collection-refresh-hostless', cite: '@0x169892' };
  }
  let row = null;
  for (const s of m.subs) { const f = s.rows.find((r) => r.id === id); if (f) { row = f; break; } }
  if (!row) return { refusal: `rop6-collection-refresh-unknown:${String(id)}`, cite: '@0x169892' };
  const key = 'SET_19';
  const sh = model.tables.sheets[key];
  const lay = ROP6_COLLECTION_SHEETS[19];
  const v = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
  const o = id * lay.stride;
  Object.assign(row, trophyRowFields({
    tables: model.tables, v, o, lay, id,
    getNewread: model.sw.getNewread, getGrade: model.sw.getGrade,
    getCounter: model.sw.getCounter, getRewardable: model.sw.getRewardable,
    tiersOf: model.sw.tiersOf,
  }));
  return { row };
}

/** Execute one collection intent's side effects against host handles.
 *  `hosts` = {audio?, net?, loadImage?}: audio = the CE sound controller
 *  (enterSoundMode/previewSound/stopPreview/leaveSoundMode @0x168d78/
 *  @0x169d00-3c/@0x169f58/@0x169ff4), net = EA's createRoP6Net handle
 *  (start(42,{args:{qi}}) = StartNetwork(0x2a) @0x169a32), loadImage =
 *  (set, cut) => {w,h,rgba} (LoadImgSet @0x169e88). Missing handles refuse
 *  BY NAME and never throw; the screen state still updates (the device acts
 *  before the verbs run). Always async (view-art loads); outcomes:
 *  - mode: {entered:bool, left:bool} (+ audio enter/leave on the 3-edge)
 *  - play-sound: {previewed:id} (+ sets playing/mark)
 *  - stop-sound: {stopped:id} (+ clears playing/mark)
 *  - view-art: {loaded:{set,cut,w,h,opaquePx}} | {refusal}
 *  - claim: {sent, exchange, medal:{kind:'medal',grade,gradeName,body,title,id}|null}
 *  - cancel/close-art/subtab/none: {noop:true} (+ audio leave on cancel-in-3)
 */
function routeCollectionModeIntent(st, intent, hosts, policy) {
  if (!st.modeChanged) return { entered: false, left: false }; // same-mode: early-out @0x16a676-78
  st.modeChanged = false;
  const entered = intent.mode === 3 && st.prevMode !== 3;
  const left = intent.mode !== 3 && st.prevMode === 3;
  if (entered) {
    if (!hosts.audio || typeof hosts.audio.enterSoundMode !== 'function') {
      return { entered: true, left: false, refusal: 'rop6-collection-audio-hostless', cite: '@0x168d78' };
    }
    hosts.audio.enterSoundMode(); // snapshot BGM0/FX0 + ChStopAll @0x168d78-9e
  }
  if (left) {
    clearCollectionPlayingOnExit(st, policy, 'ui/collection.routeLeaveSoundMode');
    if (!hosts.audio || typeof hosts.audio.leaveSoundMode !== 'function') {
      return { entered: false, left: true, refusal: 'rop6-collection-audio-hostless', cite: '@0x169ff4' };
    }
    hosts.audio.leaveSoundMode(); // ChStopAll + backup restore @0x169ff4-46 (@0x16a74e)
  }
  return { entered, left };
}

function routeCollectionCancelIntent(st, hosts, policy) {
  clearCollectionPlayingOnExit(st, policy, 'ui/collection.routeCancel');
  if (st.mode !== 3) return { noop: true };
  st.markShown = false; // restore hides the mark (ShowMenu(false)+mode3 → @0x16a8fc)
  if (!hosts.audio || typeof hosts.audio.leaveSoundMode !== 'function') {
    return { noop: true, refusal: 'rop6-collection-audio-hostless', cite: '@0x169ff4' };
  }
  hosts.audio.leaveSoundMode(); // @0x169ff4-46 via ShowMenu @0x16a8fc
  return { noop: true, restored: true };
}

function routeCollectionSoundIntent(st, intent, hosts) {
  if (intent.kind === 'play-sound') {
    if (!hosts.audio || typeof hosts.audio.previewSound !== 'function') {
      return { refusal: 'rop6-collection-audio-hostless', cite: '@0x169d3c' };
    }
    hosts.audio.previewSound(intent.soundId); // ChStopSound + ChSetVol + ChPlaySound @0x169d00-3c
    st.playing = { id: intent.id, soundId: intent.soundId }; // [menu+0x7f4] store @0x169e74
    st.markShown = true; // Show(1) @0x169d40
    return { previewed: intent.id, soundId: intent.soundId };
  }
  if (!hosts.audio || typeof hosts.audio.stopPreview !== 'function') {
    return { refusal: 'rop6-collection-audio-hostless', cite: '@0x169f58' };
  }
  hosts.audio.stopPreview(); // ChStopSound(0,0) @0x169f58 (bounds-checked row @0x169f34-48)
  st.playing = null; // clear [menu+0x7f4] @0x169fdc
  st.markShown = false; // Show(0) @0x169f5c
  return { stopped: intent.id };
}

async function routeCollectionArtIntent(intent, hosts) {
  if (typeof hosts.loadImage !== 'function') {
    return { refusal: 'rop6-collection-art-no-loader', cite: '@0x169e88' };
  }
  let img;
  try {
    img = await hosts.loadImage(intent.set, intent.cut);
  } catch (err) {
    return { refusal: `rop6-collection-art-missing:${intent.set}/${intent.cut}:${err && err.message}` };
  }
  if (!img || !img.rgba) return { refusal: `rop6-collection-art-blank:${intent.set}/${intent.cut}` };
  let opaque = 0;
  for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaque += 1;
  if (!(opaque > 0)) return { refusal: `rop6-collection-art-blank:${intent.set}/${intent.cut}` };
  return { loaded: { set: intent.set, cut: intent.cut, w: img.w, h: img.h, opaquePx: opaque } };
}

function routeCollectionClaimIntent(screen, intent, hosts) {
  if (!hosts.net || typeof hosts.net.start !== 'function') {
    return { refusal: 'rop6-collection-claim-hostless', cite: '@0x169a32' };
  }
  const exchange = hosts.net.start(ROP6_COLLECTION_CLAIM_TASK, {
    args: { qi: intent.qi }, cb: 'collection',
  });
  if (!exchange || exchange.result !== 0) return { sent: true, exchange, medal: null };
  const ref = refreshRoP6CollectionTrophyRow(screen.model, intent.id);
  if (ref.refusal) return { sent: true, exchange, medal: null, refreshRefusal: ref.refusal };
  const path = rop6CollectionMedalForGrade(ref.row.grade);
  const sh7 = screen.model.tables.sheets.SET_07;
  const v7 = new DataView(sh7.rows.buffer, sh7.rows.byteOffset, sh7.rows.byteLength);
  const textAt = (slot) => getRoP6Text(screen.model.tables, v7.getUint32(slot, true));
  // r8 = grade name on medal paths, "" on the none path (0x7b15ec); the two
  // sprintf buffers (@0x1698d8-8e body, @0x1698fc-904 title) format it in.
  const gradeName = path.slot >= 0 ? textAt(path.slot) : '';
  const body = roP6CollectionSprintfMedal(textAt(ROP6_COLLECTION_MEDAL_BODY_SLOT), gradeName);
  const title = roP6CollectionSprintfMedal(textAt(ROP6_COLLECTION_MEDAL_TITLE_SLOT), gradeName, ref.row.points);
  return { sent: true, exchange, medal: { kind: 'medal', id: intent.id, grade: path.grade, gradeName, body, title, cite: '@0x169916' } };
}

export async function routeRoP6CollectionIntent(screen, intent, hosts = {}) {
  const st = screen.state;
  const policy = policyOf(hosts) ?? COLLECTION_SCREEN_POLICY.get(screen) ?? null;
  if (!intent || intent.kind === 'none') return { noop: true };
  if (intent.kind === 'mode') return routeCollectionModeIntent(st, intent, hosts, policy);
  if (intent.kind === 'play-sound' || intent.kind === 'stop-sound') return routeCollectionSoundIntent(st, intent, hosts);
  if (intent.kind === 'view-art') return routeCollectionArtIntent(intent, hosts);
  if (intent.kind === 'claim') return routeCollectionClaimIntent(screen, intent, hosts);
  if (intent.kind === 'cancel') return routeCollectionCancelIntent(st, hosts, policy);
  return { noop: true };
}
