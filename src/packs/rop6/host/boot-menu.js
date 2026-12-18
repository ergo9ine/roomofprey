// Pack 6 play-loop menu lane: episode start, hub feeds, inventory verbs
// and goal/hint reads, moved out of the play-loop factory onto `rt`.
import { getRoP6Text } from '../core/tables.js';
import { rop6ContinueStamp } from '../core/save.js';
import { roP6SaveLoadCreateArg } from '../ui/save-load.js';
import { ROP6_OPTION_BYTE_INDEX } from '../ui/options.js';


/** [p6-AS step 7] H-AX8: the InGameMenu Create [0x1bc] arg for the mode-0
 *  available gate (Init @0x178cc0-@0x178cce). The scene entry passes the
 *  save-lock byte (LoadIngameState @0x1776e2); choice/inven entries take
 *  their documented shape. Default 'scene' = the loop's own menu opens. */
function rop6LoopMenuCreateArg(rt, { openedFrom = 'scene', invenType = 0 } = {}) {
  return roP6SaveLoadCreateArg({ openedFrom, saveLocked: rt.saveLocked, invenType });
}
// ---- [p6-AS step 7] H-AX8/H-CI4: the router + hub loop-dep surface ----
/** H-CE4 read side: the live 9-byte Opt payload (a COPY — the router seeds
 *  rows from it; writes go through saveOpt). Fresh [1,1,0,1,50,60,100,0,0]
 *  (SetOptDefVal(-1) + @0x153284-8c). */
function rop6LoopOption9(rt) {
  return Uint8Array.from(rt.session.gameSwitch.option);
}
/** H-CB1 read side: the live 63-byte summary pool + the max-episode word
 *  (GS+0x32966 / s16[GS+8] — GetSwitchSummary @0x152698 /
 *  SetMaxEpisodeIdxForSummary @0x1507b4). The pool is the LIVE array
 *  (loop-owned; the UI reads, never writes, it). */
function rop6LoopSummaryPool(rt) {
  return { pool: rt.session.gameSwitch.summaryBits, maxEpi: rt.session.gameSwitch.summaryMaxEpi | 0 };
}
/** H-CC2 read side: the collection switch bundle (loop H-CC2 — absent =
 *  honest zeros inside the model). Writers persist through the save. */
function rop6LoopCollectionSw(rt) {
  const gs = rt.session.gameSwitch;
  return {
    getExtra: (kind, id) => gs.getSwitchExtra(kind, id, rt.extraCounts), // @0x150ad8
    getNewread: (id) => gs.getChallengeNewread(id), // GetChallengeNewRead @0x150f48
    getGrade: (id) => gs.getChallengeGrade(id), // @0x150d3c
    getCounter: (id) => gs.getChallengeCounter(id), // GetChallengeCnt @0x150d80 counter out
    getRewardable: (id) => gs.getChallRewardable(id), // @0x1510f4
    tiers: (id) => rt.challengeTiers(id), // SET_19 row-live (the boot seam; null = sheet absent)
    setNewread: (id, v) => gs.setChallengeNewread(id, v), // @0x150f78 (the tbb @0x16a248 release write v=2)
    setExtra: (kind, id, v) => gs.setSwitchExtra(kind, id, v, rt.extraCounts), // @0x1513e0
  };
}
/** [p6-SF2] XS-G8: drain the host toast queue ({ pops: [{id}],
 *  posts: [{id, posted:false, refusal}] }); the drain clears both. The
 *  host paints one stand-in strip per pop (the device's ExtraPop draw
 *  leg); progress text reads the live collectionSw feeds. */
function rop6LoopChallengeQueue(rt) {
  const out = { pops: rt.challengePending.pops, posts: rt.challengePending.posts };
  rt.challengePending = { pops: [], posts: [] };
  return out;
}
/** H-CD2 shape: the mission adapter input (bindRoP6MissionInputs takes it
 *  whole; locationText stays null — no source mapped, `host:locationText`
 *  refuses inside the adapter by design). */
function rop6LoopMissionDeps(rt) {
  return {
    tables: rt.tables ?? null,
    epi: rt.epiNum(),
    goalStateOf: (g) => rt.getGoalState(g),
    hintStateOf: (gi) => rt.session.gameSwitch.getHintStateByGetIdx(gi),
    hintNewOf: (gi) => rt.session.gameSwitch.getHintNewByGetIdx(gi),
    bigGoalIdxOf: (e) => rt.bigGoalIdx(e),
    smallSlots: rt.session.gameSwitch.smallGoalSlots(),
    hintSlots: rt.session.gameSwitch.hintSlots(),
    locationText: null,
  };
}
/** H-AX8: the full router deps object (forms stay app-owned — the loop
 *  holds no parsed forms; the app spreads these under its forms). */
function rop6LoopSurfaceDeps(rt) {
  const sum = rt.summaryPool();
  return {
    tables: rt.tables ?? null,
    patchPolicy: rt.patchPolicy,
    createArg: rt.menuCreateArg(),
    pool: sum.pool,
    maxEpi: sum.maxEpi,
    sw: rt.collectionSw(),
    mission: rt.missionDeps(),
    option9: rt.option9(),
    // [ServerData+0x2e5] screenRate: the OptionMenu List2 gate. Live play
    // arms it in netLogin even when the account session (loggedIn) is off.
    serverFullview: Boolean(rt.net?.sd?.screenRate),
    costume: {
      wear: Array.from(rt.session.gameSwitch.costume.wear),
      buy: Array.from(rt.session.gameSwitch.costume.buy),
      charCount: rt.session.gameSwitch.costume.wear.length / 2,
      // [p6-J2] the parsed costume.png catalogue (setCostumeCatalog) for the
      // CharacterMenu strip rows (mountRoP6CostumeScreen listing art); null
      // until the host attaches it — the mount keeps its chrome-only shape.
      catalog: rt.costumeCatalog,
      // (the app builds the UI store from these; the GS+0x344 2-bit owned
      // pool has no port carrier — server grants only, fresh-zero honest)
    },
  };
}
/** H-CI4: the hub feeds over LIVE state for episode `epi` (save epi, else
 *  0 — the epi-0-row-without-save precedent @0x1918e8). summaryValid =
 *  SummaryMenu::IsExistVaildItem @0x1565e8 (any GetSwitchSummary @0x152698
 *  over SET_18); collectionValid = CollectionMenu::IsExistValidItem
 *  @0x16714c (any GetSwitchExtra(2,i) @0x150ad8 over SET_22); collNew =
 *  CollectionMenu::GetNewItemCount @0x16704c (newread==1 over SET_19 +
 *  extra(kind,.)==1 over SET_20/21/22 @0x16707a/@0x1670ae/@0x1670e0);
 *  rate = the AX H-CC4 predicates (SET_14 s16+2==epi / SET_20 s16+16==epi
 *  kind 0 / SET_21 s16+2==epi kind 1 / SET_22 s16+10==epi kind 2, extra!=0
 *  unlocked). [p6-HUB] G2: the hub character rule is DERIVED on THEATER
 *  (HUB1 §2), retiring `rop6-charprofile-opaque-k` for the twin + badge:
 *  characterValid = CharacterMenu::IsExistValidItem @0x1d302d = any
 *  GetSwitchChar(i) @0x1a29a4 != 0 over GetXlsCount(13); charNew =
 *  CharacterMenu::GetNewItemCount @0x1d2fcd = count of
 *  GetSwitchCharProfile(i) @0x1a27c4 == 1 over GetXlsCount(14). The
 *  writer chain is op106 @0x19bb2a -> SetSwitchCharProfile @0x1a27f0 ->
 *  SetSwitchChar @0x1a23fc @0x1a285c (already landed). What stays
 *  refused is ONLY the rate's char-owned half (`charOwnedRefused` —
 *  GetCharInfoCount_byEpsoide @0x1d3070 unmapped), so played saves
 *  under-report the rate until CC derives it. */
function rop6MainmenuAnySet(sheet, test) {
  if (!sheet) return false;
  for (let i = 0; i < sheet.count; i += 1) {
    if (test(i)) return true;
  }
  return false;
}

function rop6MainmenuCharStats(gs) {
  const charCount = Number.isInteger(gs.charCount) ? gs.charCount : 0;
  let characterValid = false;
  for (let i = 0; i < charCount; i += 1) {
    if (gs.getSwitchChar(i) !== 0) { characterValid = true; break; }
  }
  let charNew = 0;
  const profileCount = Number.isInteger(gs.profileCount) ? gs.profileCount : 0;
  for (let i = 0; i < profileCount; i += 1) {
    if (gs.getSwitchCharProfile(i) === 1) charNew += 1;
  }
  return { characterValid, charNew };
}

function rop6ExtraNewCount(rt, gs, s, kind) {
  if (!s) return 0;
  let n = 0;
  for (let i = 0; i < s.count; i += 1) if (gs.getSwitchExtra(kind, i, rt.extraCounts) === 1) n += 1;
  return n;
}

function rop6MainmenuCollNew(rt, gs, s19, s20, s21, s22) {
  let collNew = 0;
  if (s19) {
    for (let i = 0; i < s19.count; i += 1) if (gs.getChallengeNewread(i) === 1) collNew += 1;
  }
  collNew += rop6ExtraNewCount(rt, gs, s20, 0) + rop6ExtraNewCount(rt, gs, s21, 1) + rop6ExtraNewCount(rt, gs, s22, 2);
  return collNew;
}

function rop6MainmenuCollRate(rt, gs, epiN, s20, s21, s22) {
  const acc = { collOwned: 0, collTotal: 0 };
  const legs = [[s20, 16, 0], [s21, 2, 1], [s22, 10, 2]];
  for (const [s, epiAt, kind] of legs) {
    if (!s) continue;
    const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
    for (let i = 0; i < s.count; i += 1) {
      if (dv.getInt16(i * s.stride + epiAt, true) !== epiN) continue;
      acc.collTotal += 1;
      if (gs.getSwitchExtra(kind, i, rt.extraCounts) !== 0) acc.collOwned += 1;
    }
  }
  return acc;
}

function rop6LoopMainmenuFeeds(rt, epi) {
  const gs = rt.session.gameSwitch;
  const epiN = Number.isInteger(epi) && epi >= 0 ? epi : 0;
  const s18 = rt.tables?.sheets?.SET_18 ?? null;
  const s19 = rt.tables?.sheets?.SET_19 ?? null;
  const s20 = rt.tables?.sheets?.SET_20 ?? null;
  const s21 = rt.tables?.sheets?.SET_21 ?? null;
  const s22 = rt.tables?.sheets?.SET_22 ?? null;
  const summaryValid = rop6MainmenuAnySet(s18, (i) => gs.getSwitchSummary(i, s18.count) !== 0);
  const collectionValid = rop6MainmenuAnySet(s22, (i) => gs.getSwitchExtra(2, i, rt.extraCounts) !== 0);
  const charStats = rop6MainmenuCharStats(gs);
  const collNew = rop6MainmenuCollNew(rt, gs, s19, s20, s21, s22);
  // PG6-26: per-episode owned & total character count via SET_14 + GetSwitchCharProfile (@0x1d3071).
  const { charOwned, charTotal } = rt.rop6CharMenuCounts(rt.tables, gs, epiN);
  const collRate = rop6MainmenuCollRate(rt, gs, epiN, s20, s21, s22);
  return {
    summaryValid,
    characterValid: charStats.characterValid,
    collectionValid,
    charNew: charStats.charNew,
    collNew,
    rate: { owned: charOwned + collRate.collOwned, total: charTotal + collRate.collTotal, charOwned, charTotal, collOwned: collRate.collOwned, collTotal: collRate.collTotal },
  };
}
/** H-CI3 / [P6-C08] MainMenu::__Init @0x1e2fc4: GetLastSaveEpiNumAndClear @0x1e33c2; present 0 -> the Continue
 *  button [0x130] Show(0) (beq.w @0x1e33ca -> @0x1e35e4-0x1e35e8). Else the line is epi+1 and the stamp of the
 *  record's ms clock (int64 /= 1000 @0x1e33da-0x1e33f4, localtime @0x1e33fa), and [0x2dc] = epi @0x1e34e2.
 *  The record is the LIVE store's (set at boot by LoadLastDSaveInfo, by every landed slot-4 write, cleared by
 *  SetSwitchClear), never a storage re-read. */
function rop6LoopContinueSave(rt) {
  const r = rt.session.gameSwitch.getLastSaveEpiNumAndClear();
  if (!r.present) return null;
  const ts = Number.isFinite(r.ts) ? r.ts : null;
  return { epi: r.epi, stamp: ts === null ? '' : rop6ContinueStamp(ts), savedAtMs: ts, clear: r.clear };
}
/** THE EPIGOAL TABLE — FOUND AND DECODED (trap #3 discipline: local writer
 *  first). `Map::SetCurActiveMapIdxByEpiGoalIdx(bool,char,int,int) @0x176408`
 *  indexes a table at `[[GOT@0x176458-resolved manager] + 0x3c]` with stride
 *  20 (`add.w r3,r3,r3,lsl#2` @0x176412 = 5*idx, `add.w r1,r1,r3,lsl#2`
 *  @0x17641e = +20*idx) and arms `Map+0x18` with the record word +8
 *  (`ldr r3,[r3,#8]` @0x176422, `str r3,[r0,#0x18]` @0x176424), also writing
 *  Map+8 = 0 @0x176428 and Map+0xc = -1 @0x176432; the false leg @0x176438-
 *  @0x17643c stores -1. The manager field 0x3c is the GameUtilXls cache slot
 *  of ENUM 16 (LoadXlsData tbh @0x192632 field map — tables.js
 *  ROP6_XLSX_ENUM_FIELDS: `16: { set: 16, field: 0x3c }`), so the table is
 *  the shipped sheet **SET_16: 278 rows x 20 bytes**, col0 a pool string
 *  (the goal label), word +8 the first-script id ON TYPE-0 ROWS ([p6-AS]
 *  H-AQ3: byte@+4 is the row type per GetGoalType @0x152ba4/@0x152bd0; 94
 *  type-0 rows carry the 1010..1103 ladder, 184 type-1 rows carry small-goal
 *  ordinals and are refused on the fire path) — rows 0..5 read 1010..1015
 *  (the prologue beats the playthrough already runs), row 0 = the New Game
 *  arm THE PORT OBSERVED: AC §4 started block 1010 by caller name; this is
 *  where the engine actually gets it. The method's only direct caller is
 *  `IngameMain::StartGame @0x177824` (xref of @0x176408 = 1; blx legs stay
 *  named, trap #2) — @0x17781a-22 passes r1=arg2(enable), r3=arg4(goalIdx)
 *  with r5=arg3 unbounded-checked inside the callee, and the episode leg
 *  @0x177832/@0x17783a-42 gates GetEpisodeType @0x14fe48 != 1 before
 *  SetCurEpisodeIdx @0x177842 ([GS+6] — restored by LoadKData @0x151978;
 *  fresh -1 @0x1507a0). StartGame then Loads (@0x177808 bl 0x19c920) and
 *  tails SetIngameState(5) @0x17780e-14 -> LoadIngameState case 5 @0x177638
 *  -> Map::ShowField -> RunMapFirstScript, which takes the slot >= 0 leg
 *  @0x177a42-44 = `RunEventScript(slot, 1)` — the armed id fires RAW. */
function rop6LoopEpiGoalRow(rt, goalIdx) {
  const sheet = rt.tables?.sheets?.SET_16;
  if (!sheet) return { refusal: 'rop6-epigoal-sheet-absent (SET_16 not staged)' };
  if (!Number.isInteger(goalIdx) || goalIdx < 0 || goalIdx >= sheet.count) {
    // @0x176408 has NO bounds check (the engine trusts its caller); the port
    // refuses rather than index past the 278 x 20B rows.
    return { refusal: `rop6-epigoal-idx-${String(goalIdx)} (SET_16 rows 0..${sheet.count - 1})` };
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + goalIdx * sheet.stride, sheet.stride);
  let goalText = null;
  try {
    goalText = getRoP6Text(rt.tables, dv.getUint32(0, true)); // col0 pool string
  } catch {
    goalText = null; // the string lane refuses by shape; the ARM only needs word +8
  }
  return {
    goalIdx,
    text: goalText,
    // [p6-AS] H-AQ3: the row TYPE (byte@+4, `GameSwitch::GetGoalType @0x152ba4`:
    // `ldrb r0,[r4,#4] @0x152bd0` + `sxtb @0x152bd2`, bounds `blt @0x152bbc`).
    // type 0 (94 rows) = word+8 IS the first-script id (the 1010..1103 ladder);
    // type 1 (184 rows) = word+8 is a SMALL-GOAL ordinal (1..43), never a block
    // id — startEpisode's fire path refuses those BY NAME (the @0x176422 lane
    // checks nothing, so the discipline is caller-side).
    type: dv.getInt8(4),
    firstScript: dv.getInt32(8, true), // the @0x176422 word (a block id ONLY when type == 0)
    c4: dv.getInt32(4, true),
    c12: dv.getInt32(12, true),
    serial: dv.getUint32(16, true),
  };
}
/** SET_15 row read for the false arm + the episode type word.
 *  `Map::SetCurActiveMapIdxByEpiGoalIdx` @0x176440 (`rsb r2,r2,r2 lsl#3` =
 *  7 words + `add r2,r3,r2 lsl#2` = stride 28 over manager field 0x38 =
 *  enum 15 @0x192632) takes the row's s16@+0x14 (`ldrsh r2,[r2,#0x14]`
 *  @0x17644e) into Map+8 — the HUB MAP of that episode (rows 0..5 =
 *  1,31,69,170,245,322 measured from the shipped sheet). The type word
 *  s16@+0 is what `GetEpisodeType @0x14fe48` reads (`rsb r2,r1,r1 lsl#3` *4
 *  @0x14fe4a-@0x14fe58, row stride 28 again) before its runtime override
 *  leg (@0x14fbe0 object -> byte +0x10 — the port models the SHEET word;
 *  the override is named here, never fed). Never throws. */
function rop6LoopEpiHubMap(rt, epi) {
  const s15 = rt.tables?.sheets?.SET_15;
  if (!s15) return { refusal: 'rop6-epihub-sheet-absent (SET_15 not staged)' };
  if (!Number.isInteger(epi) || epi < 0 || epi >= s15.count) {
    // @0x176440 has no bounds check; the port refuses out-of-table rows.
    return { refusal: `rop6-epihub-idx-${String(epi)} (SET_15 rows 0..${s15.count - 1})` };
  }
  const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset + epi * s15.stride, s15.stride);
  return { map: dv.getInt16(0x14, true), type: dv.getInt16(0x00, true) };
}
/** THE STARTGAME LANE, re-read from its own bytes this round —
 *  `IngameMain::StartGame(bool r1, bool r2, int r3, int r4) @0x177784`
 *  (size 228; callers EpisodeMenu::OnSpriteEnd_CheckClose @0x188216/@0x188270
 *  and MainMenu::OnSpriteEnd_CheckClose @0x19107c):
 *   - @0x1777b0-@0x1777c2: `0 < r3 < count(SET_15)` (count bl @0x19229c r1=#0xf)
 *     -> episode leg @0x17782a: `GetEpisodeType(r3) @0x14fe48 != 1` ->
 *     `SetCurEpisodeIdx(r3) @0x15079c` ([GS+6]).
 *   - @0x1777c4/@0x177818: r1 != 0 -> `Map::SetCurActiveMapIdxByEpiGoalIdx(r2, r3, r4)`
 *     @0x176408: ENABLE (r2 != 0 @0x17640e) -> Map+0x18 = SET_16[r4].word+8
 *     (@0x176412-@0x176424, TRUE arm), Map+8 = 0 (@0x176428), Map+0xc = -1
 *     (@0x176432, slot [0x93d118] = Singleton<Map>::_pInstance 0x9538c0
 *     read this round — the salvage's 0x9538c8 was 8 high);
 *     DISABLE -> Map+0x18 = -1 (@0x176438-@0x17643c), Map+8 = SET_15[r3].s16@0x14
 *     (@0x176440-@0x17644e), Map+0xc = -1 (@0x176452 joins the @0x176426 tail).
 *   - @0x1777c8-@0x1777f4 (joins from BOTH legs): `0 < r3 < count` ->
 *     [IngameMain+0x16] = |GetEpisodeType(r3) - 1| (rsbs/adc @0x1777e8-
 *     @0x1777f0, `strb` @0x1777f4 — trap-#1 pair read through its tail).
 *   - @0x1777f6-@0x177814: `GameUtilSave::Load(!r1, -1, -1) @0x19c920` (tbb
 *     @0x19c928; r1!=0 case 0 -> Load(0,0) tail b.w @0x19c730 — the native
 *     SLOT file I/O; the port's analogue is the store the host already
 *     restored, modelled as a named no-op) then tail `SetIngameState(5)`
 *     @0x177814 -> ShowField -> RunMapFirstScript fires the armed slot RAW
 *     (@0x177a42-@0x177a44) or the band (@0x177a70-@0x177a74).
 * Menu-row facts (what the UI lane taps against this lane, each cited):
 * CONTINUE @0x187230 and NEW-START @0x1877ec pass goalIdx -1 with enable 0
 * (@0x18724e/@0x187256, @0x187806/@0x187816 — the FALSE arm: hub map from
 * SET_15, slot -1, the ShowField band plays the hub); the mission-row tap
 * @0x188d10 passes the ROW INDEX (`(item+8 − [[mgr]+0x3c]) / 20`: subs
 * @0x188d48, umull magic 0xCCCCCCCD @0x188d28/@0x188d2e, umull @0x188d4a,
 * lsrs #4 @0x188d4e, str [r4,#0x268] @0x188d50 — the salvage's /12 was
 * wrong; AP-ui3 §1.1's /20 re-verified this round) with enable 1 — the
 * TRUE arm; and `GetBigGoalIdxByEpiNum`
 * @0x1507d8 feeds menu+0x250 (@0x18ae5e) for the display, NOT the StartGame
 * argument. Signature kept EXACTLY as the UI lane wires it; `episode`/`goal`
 * ride as aliases of `epiNum`/`goalIdx`. Never throws. */
function rop6StartEpisodeReset(rt) {
  rt.fieldHold = null; // [p6-AS] a menu entry is a new scene, never the last one's wait
  rt.selectClose = null; // [P6-C03] an episode entry drops any close in flight
  rt.talentUiStop = null; // [p6-TL] …and clears the talent no-form stop
  rt.talentSceneOpened = false; // [p6-TL]
  rt.timer.init(-1); rt.timerHud = false; // [p6-CT] an episode entry is a fresh IngameMain::Init @0x1c8692 -> IngameEvent -> EventTimer ctor -> InitTimer(-1) @0x1b38e2
  rt.coverLane.reset(); rt.coverNudgePending = null; rt.rop6ResetDefOffsetLockIfPatched(rt.session, rt.patchPolicy); // [p6-FA]/[p6-FAN]/ROP6-B03
}

function rop6StartEpisodeArmEpi(rt, out, epiNum) {
  if (!Number.isInteger(epiNum) || epiNum < 0 || epiNum > 0xc7) {
    return 'rop6-startgame-epinum-' + String(epiNum) + ' (the [GS+6] consumer guards 0..0xc7 @0x1485b4->@0x152e70)';
  }
  // [p6-AO round 10 step b] AX handoff: the @0x17782a leg — a KNOWN
  // type-1 (side) episode skips SetCurEpisodeIdx (GetEpisodeType(r3)
  // @0x14fe48 == 1 -> beq @0x177838 past the @0x15079c call), so [GS+6]
  // keeps its old value. The port reads the same SHEET word (SET_15
  // s16@+0, stride 28 @0x14fe4a-58; measured epi 0-5 = 0 main, 6-23 = 1
  // side); the runtime override leg (@0x14fbe0 object -> s8 +0x10
  // @0x14fe66, null-offline) stays unfed. Unknown type (sheet absent /
  // out-of-table) keeps the caller-armed set — the handoff names only
  // the known type-1 skip. out.epiNum still names the entry (lastStart
  // + the scene tripwire below); the skip is explicit on the result.
  out.epiNum = epiNum;
  out.epiType1Skip = false;
  const epiTypeRow = rt.epiHubMap(epiNum);
  if (!epiTypeRow.refusal && epiTypeRow.type === 1) out.epiType1Skip = true;
  else rt.session.setCurEpisodeIdx(epiNum); // [p6-AJ] host-armed epi word ([GS+6] i16 @0x15079c)
  return null;
}

function rop6StartEpisodeGoalFalseArm(rt, out, epiNum) {
  // enable 0's arm value is -1 (@0x187816) — armMapFirstScript(-1) is
  // the false leg; fall through to the epiHubMap lane below.
  if (epiNum === null) return { ...out, refusal: 'rop6-startgame-goal-minus-one-needs-epi (the false arm @0x176440 indexes SET_15 by r3 — no episode named)' };
  const hm = rt.epiHubMap(epiNum);
  if (hm?.refusal) return { ...out, refusal: hm.refusal };
  out.hubMap = hm.map;
  const ar = rt.session.armMapFirstScript(-1); // @0x17643c
  if (ar.refusal) return { ...out, refusal: ar.refusal };
  rt.lastMap = hm.map; rt.lastStart = { epiNum, goalIdx: null }; rt.chases = 0; // [p6-AS step 8]
  out.newGame = rt.newGameLoad(); // [P6-C02] U1: StartGame(1, 0, epi, -1) -> Load(0) @0x1c8ed4
  return out;
}

function rop6StartEpisodeGoalRow(rt, out, goalIdx) {
  const row = rt.epiGoalRow(goalIdx);
  if (row.refusal) return { ...out, refusal: row.refusal };
  // [p6-AS] H-AQ3: the FIRE path takes ONLY type-0 rows. The @0x176422 lane
  // arms word+8 with NO type or bounds check, so a type-1 row would fire
  // its small-goal ordinal (1..43) RAW through RunMapFirstScript @0x177a44
  // — the discipline is caller-side (AQ-gate5 §1c), and this verb is the
  // caller. A mission-row tap can only ever name a row the episode menu
  // bound from the type-0 vector (@0x18bd76-@0x18bd86 pushes guarded by
  // the ldrsh/cmp/beq gate @0x18bda2-ac — [p6-AS step 3] widened per gate
  // AV1l: the gate sits AFTER the push window; AP-ui3 §1.1), so a type-1
  // goalIdx here is refused BY NAME, never fired.
  // (This supersedes the salvage's uniform-reader reading: byte@+4 IS a
  // type per GetGoalType @0x152ba4, re-read this round at @0x152bd0.)
  if (row.type !== 0) {
    return { ...out, refusal: 'rop6-startgame-goal-type1:' + goalIdx + ' (SET_16 row type ' + row.type + ' @0x152bd0 — word+8 = ' + row.firstScript + ' is a small-goal ordinal, not a block id; the fire lane @0x176422 checks nothing)' };
  }
  out.goal = row;
  const ar = rt.session.armMapFirstScript(row.firstScript); // the TRUE arm @0x176424
  if (ar.refusal) return { ...out, refusal: ar.refusal };
  out.hubMap = 0; // Map+8 = 0 @0x176428 on the enable leg
  rt.lastMap = 0;
  out.newGame = rt.newGameLoad(); // [P6-C02] U1: StartGame(1, 1, epi, row) -> Load(0) @0x1c8ed4
  return null;
}

function rop6StartEpisodeContinueLane(rt, out, epiNum) {
  // The CONTINUE lane with only the episode named (app's ?episode=E): the
  // false arm of the callee — hub map from SET_15, slot back to -1.
  const hm = rt.epiHubMap(epiNum);
  if (hm.refusal) return;
  out.hubMap = hm.map;
  rt.lastMap = hm.map;
  rt.session.armMapFirstScript(-1); // @0x17643c — idempotent for a fresh slot
}

function rop6StartEpisodeTail(rt, out, epiNum, goalIdx) {
  if (out.epiNum !== null || out.goal !== null || out.hubMap !== null) {
    // [p6-AO] StartGame's SetIngameState(5) tail (@0x17780e-@0x177814)
    // begins a NEW in-game scene (LoadIngameState @0x177610 -> the case-5
    // ShowField leg) — the port's cross-budget tripwire is PER SCENE: it
    // exists to stop a self-referencing select band (the engine's own
    // re-entry gate @0x1779ca-@0x1779d2 refuses a second running id), and
    // a menu entry is a discrete player action, not spin. A hub cycling
    // WITHOUT the menu still trips it BY NAME.
    rt.chases = 0;
  }
  // [p6-AS step 8] the last ladder-row entry feeds T34's c_ms_i (the
  // cleared goal; -1 when the entry named no row).
  if (out.goal !== null || out.epiNum !== null) {
    rt.lastStart = {
      epiNum: out.epiNum !== null ? out.epiNum : (Number.isInteger(epiNum) ? epiNum : rt.lastStart.epiNum),
      goalIdx: out.goal !== null ? goalIdx : null,
    };
  }
}

function rop6LoopStartEpisode(rt, { epiNum = null, goalIdx = null, episode = null, goal = null } = {}) {
  // [p6-AS] the aliases ARE wired (the salvage parsed them but never read
  // them — a caller passing {episode, goal} silently armed nothing; the
  // canonical names win when both are present). Signature unchanged.
  if (epiNum === null && episode !== null) epiNum = episode;
  if (goalIdx === null && goal !== null) goalIdx = goal;
  const out = { epiNum: null, goal: null, hubMap: null, refusal: null };
  rop6StartEpisodeReset(rt);
  // [p6-AS step 4] NO (offset,lock) reset here — SETTLED from the bytes (gate
  // AV3a DEFECT 1): NO scene/menu/chapter path stores [Event+4]/[Event+8]
  // (StartGame @0x177784, goal arm @0x176408, IngameClose @0x15e13c, ExitEvent
  // @0x15f324, ChangeMap @0x15f2f8, RunMapFirstScript @0x177a28, RunEventScript
  // @0x17799c+tail @0x177964, LoadIngameState case-5, Load @0x19c920 — every
  // one verified storeless; SetScriptOffset's 4 bl-callers + the creation
  // init @0x177002 are the COMPLETE writer set, closed by segment sweep).
  // Chapters self-clear via op74 (the ONLY unlock writer); a mid-lock
  // abandon poisons later band-fires ON DEVICE TOO. A reset here would
  // DIVERGE. Walks must start rows from fresh sessions or play through
  // each chapter's unlock (row 119's sits at 68008, behind its belt exit).
  // [p6-BB] H-BB4: writer set independently closed: xref SetScriptOffset
  // @0x176460 = 4 bl (op73 @0x14a3f8 / op74 @0x14a384 / ShowSubField
  // @0x1764be / ShowField @0x177ad4) + creation init @0x176ff6-@0x177002
  // (r2=0 -> strb [Event+8]); StartGame/RunMapFirstScript/ChangeMap/
  // IngameClose/Load storeless — BB-belts.md Section 6.
  if (epiNum !== null) {
    const refusal = rop6StartEpisodeArmEpi(rt, out, epiNum);
    if (refusal) return { ...out, refusal };
  }
  if (goalIdx !== null) {
    if (goalIdx === -1) return rop6StartEpisodeGoalFalseArm(rt, out, epiNum);
    const refused = rop6StartEpisodeGoalRow(rt, out, goalIdx);
    if (refused) return refused;
  } else if (epiNum !== null) {
    rop6StartEpisodeContinueLane(rt, out, epiNum);
  }
  rop6StartEpisodeTail(rt, out, epiNum, goalIdx);
  return out;
}
/** The per-episode CONTINUE pointer — GameSwitch::GetBigGoalIdxByEpiNum
 *  @0x1507d8 (fresh 0 -> SET_16[0] = 1010; see save.js's proof block). */
function rop6LoopBigGoalIdx(rt, epi) {
  return rt.session.getBigGoalIdxByEpiNum(epi);
}
/** [p6-AS] H-AX1: the clear-pool read for host screens
 *  (GetClearGoalState @0x152458 — guards -> -1, read-only, no auto-win). */
function rop6LoopGetClearGoalState(rt, goalIdx) {
  return rt.session.getClearGoalState(goalIdx);
}
/** [p6-AS step 11] H-AX11: the ScreenRate gate bytes for the title
 *  StateCheck leg (`TitleMenu::OnSpriteEnd_StateCheck @0x17e0e9`):
 *  chosen = option[rateGate] = GS+0x329dd (cmp/bne @0x17e11c-1e),
 *  fullview = option[fullview] = GS+0x329dc (the `__Init @0x178215`
 *  pre-select), serverFlag = the T4 result_switch flag
 *  ([ServerData+0x2e5] @0x198694; 1 after netLogin on the bridge —
 *  AV27 §2). Read-only; the decision stores through saveOpt. */
function rop6LoopScreenRateGate(rt) {
  const o = rt.session.gameSwitch.option;
  return {
    chosen: o[ROP6_OPTION_BYTE_INDEX.rateGate] | 0,
    fullview: o[ROP6_OPTION_BYTE_INDEX.fullview] | 0,
    serverFlag: rt.net.sd.screenRate | 0,
  };
}
// [p6-AS step 6] H-CD2 anchor B: the mission-lane reads over the LIVE
// session (sole consumer = the mission screen via bindRoP6MissionInputs).
// getGoalState = @0x1523e0 over the @0x31374 pool; slots are positional
// s16 lists (7 @GS+0x31b00 / 100 @GS+0x31952); hint state/new read by
// GETIDX (@0x1524b0/@0x15253c); setHintReadByGetIdx clears the @0x1ab1
// bit (@0x1524f4); epiNum = the [GS+6] word.
function rop6LoopGetGoalState(rt, idx) { return rt.session.getGoalState(idx); }
function rop6LoopSmallGoalSlots(rt) { return rt.session.smallGoalSlots(); }
function rop6LoopHintSlots(rt) { return rt.session.hintSlots(); }
function rop6LoopGetHintStateByGetIdx(rt, i) { return rt.session.getHintStateByGetIdx(i); }
function rop6LoopGetHintNewByGetIdx(rt, i) { return rt.session.getHintNewByGetIdx(i); }
function rop6LoopSetHintReadByGetIdx(rt, hintId) { return rt.session.setHintReadByGetIdx(hintId); }
function rop6LoopEpiNum(rt) { return rt.session.gameSwitch.epiNum | 0; }
// [p6-AS step 6] H-CE2: saveOpt writes the option screen's 9 bytes to the
// Opt lane (gs.option — SaveOption @0x152f1d order) and persists the whole
// store (the device's Save(3,-1,-1) @0x19c838 on PopupCB_ExitToMainMenu
// @0x17a412 / __Disappear @0x17a44c). Shape-checked, never throws.
function rop6LoopSaveOpt(rt, bytes) {
  const b = bytes instanceof Uint8Array ? bytes : (Array.isArray(bytes) ? Uint8Array.from(bytes) : null);
  if (!b || b.length !== 9 || ![...b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) {
    return { saved: false, refusal: `rop6-saveopt-bytes-${b ? b.length : 'none'} (want 9 u8 — the Opt payload order @0x152f1d)` };
  }
  rt.session.gameSwitch.option.set(b);
  rt.rop6SyncAudioVib(rt.audio, rt.session.gameSwitch);
  return rt.doSave({ via: 'opt', saveCase: 3 }); // [P6-C01] Save(3,-1,-1) @0x1cb9e6: A{opt} only, the D checkpoint is untouched
}
// ---- [p6-AO] the in-game MENU verbs (the UI lane's wiring contract) ----
/** Arm the close mode (SetIngameCloseMot @0x15e504): 0 item, 1 back,
 *  2 talk, 4 menu (the four HUD buttons @0x15e69e/@0x15e692/@0x15e686/
 *  @0x15e6b6); a scene-armed script uses 3 (@0x177a18). */
function rop6LoopOpenIngameMenu(rt, mot) {
  const holdStop = rt.heldVerbRefusal('menu'); // [P6-C04]
  if (holdStop) return { armed: false, ...holdStop };
  const r = rt.session.openIngameMenu(mot);
  if (r && r.armed) { rt.timer.pauseAll(true, rt.frame); rt.timerHud = false; } // [p6-CT] SetIngameCloseMot -> PauseAllTimer(1) @0x1af398 (past the -1 gate @0x1af388-@0x1af38c)
  return r;
}
/** IngameGame::IngameClose @0x15e13c — what closing the in-game menu does
 *  to a running scene: mode 2 fires the op196-armed mission code through
 *  the band lane (@0x15e1a0 -> @0x177990), mode 0/4 answer the engine's
 *  state transitions, mode 1 fires the op127-armed BACK script
 *  ([Event+0x10]; -1 = the fresh word @0x17700a skips) — [p6-HT] T
 *  IngameClose @0x1aefb4 mode-1 leg @0x1aeff8-@0x1af006 — and mode 3
 *  resumes the running scene in place. The fired id chases at the next
 *  tick's event scan (the `menu-fire` leg), exactly like a verdict. */
function rop6LoopCloseIngameMenu(rt) {
  // [P6-C04] a close armed BEFORE the hold must not dispatch during it (mode 1/2 would fire
  // [Event+0x10] / headSeq ahead of the owed band). Refused BY NAME and side-effect free:
  // the mot stays armed. The device cannot reach this state: the HUD form exists only in
  // IngameMain state 0 (MakeIngameForm @0x1c8c80) and the ChangeMap arm is dispatched only
  // in state 1 (IngameMain::Run `cmp r3,#1; bne` @0x1c7756-58). Nothing armed (-1): the
  // default leg, unchanged.
  const mot = rt.session.menuState().mot;
  const holdStop = mot !== -1 ? rt.heldVerbRefusal('menu-close') : null;
  if (holdStop) return { mode: null, fired: null, state: null, mot, ...holdStop };
  return rt.session.closeIngameMenu();
}
// ---- [p6-AS step 7] H-CH2: the inventory verbs (the UI lane's wiring
// contract: the session guards+arms+computes the band-added `fired`, the
// loop chases it through chaseCross exactly like a field tap) ----
/** InvenGame::SetState(7) use leg — fires u32 SET_11[slot]+8 unless -1
 *  (@0x1596be/@0x1596ee). `script` rides the `rop6-inven-use` intent. */
function rop6LoopInvenUse(rt, slot, script) {
  const holdStop = rt.heldVerbRefusal('inven-use'); // [P6-C04]
  if (holdStop) return { fired: null, ...holdStop };
  const r = rt.session.invenUse(slot, script);
  if (r.fired === null || r.fired === undefined) return r;
  rt.chaseCross(r.fired, `inven-use:${slot}`);
  return { ...r, block: r.fired, frame: rt.frame };
}
/** InvenGame::SetState(7) pass leg — fires u32 SET_11[slot]+0xc unless
 *  -1 (@0x15973c/@0x1596ee). `script` + `charSlot` ride the
 *  `rop6-inven-pass` intent ([p6-AO round 10 step b] CH handoff: the slot
 *  feeds PassItem's [Item+0x28]=GetPassCharIndex(N) @0x15985a-62). */
function rop6LoopInvenPass(rt, slot, script, charSlot) {
  const holdStop = rt.heldVerbRefusal('inven-pass'); // [P6-C04]
  if (holdStop) return { fired: null, ...holdStop };
  const r = rt.session.invenPass(slot, script, charSlot);
  if (r.fired === null || r.fired === undefined) return r;
  rt.chaseCross(r.fired, `inven-pass:${slot}`);
  return { ...r, block: r.fired, frame: rt.frame };
}
/** InvenGame::AddItem(from,to) @0x1599ee — merge with the rc dispatch
 *  (rc -1: fail popup intent; rc 0: direct fire chased at once; rc>0:
 *  ItemPop shown, script fires on invenMergePopClose). Drives the
 *  `rop6-inven-add` intent (tap + drag agree on {from, to}). */
function rop6LoopInvenMerge(rt, from, to) {
  const holdStop = rt.heldVerbRefusal('inven-merge'); // [P6-C04]
  if (holdStop) return { fired: null, ...holdStop };
  const r = rt.session.invenMerge(from, to);
  if (r.fired === null || r.fired === undefined) return r;
  rt.chaseCross(r.fired, `inven-merge:${from}+${to}`);
  return { ...r, block: r.fired, frame: rt.frame };
}
/** The SetState(5) equivalent — fires the pending [0x4b4] merge script
 *  (the host calls it when the ItemPop closes; sticky like the device). */
function rop6LoopInvenMergePopClose(rt) {
  const holdStop = rt.heldVerbRefusal('inven-merge-pop'); // [P6-C04]
  if (holdStop) return { fired: null, ...holdStop };
  const r = rt.session.invenMergePopClose();
  if (r.fired === null || r.fired === undefined) return r;
  rt.chaseCross(r.fired, 'inven-merge-pop');
  return { ...r, block: r.fired, frame: rt.frame };
}
/** GoGame -> SetState(7) [0x476]==0 leg (T @0x1aa268-72: [0x29]=0,
 *  [0x2a]=0xff; O @0x159404-18 — AV52 D3) + the host's SetIngameState(0)
 *  scene leg. Drives the `rop6-inven-close` intent. */
function rop6LoopInvenClose(rt) {
  return rt.session.invenClose();
}
/** [p6-AS step 7] H-CH1/H-CH3: the HUD/inven host inputs over the LIVE
 *  item state (feed showRoP6Hud: gotCount/useArmed/armedSlot/armedItem;
 *  talkScript = [GS+0x330] headSeq, the REAL TalkBut gate singleton —
 *  GOT 0x93cfac -> GameSwitch @0x9537e0, `ldr [r2,#0x330]` @0x15e3a6).
 *  [p6-AO round 10] backFlag is LIVE (rop6-hud-back-singleton CLOSED):
 *  [Event+0x10] @0x9538b0 (GOT 0x93d124; literal 0xffffd588 @0x15e180)
 *  is op127's word (fresh -1 @0x17700a; writer @0x14b006, 379 shipped).
 *  [p6-HT] SETTLED on the THEATER blob (the old "BackBut -> mot 3" note
 *  read the sprite-end's CheckCloseMot ARGUMENT as the close MODE): the
 *  BACK TAP is the only arm of IngameClose mode 1 — _sgBackBut__OnAction
 *  @0x1af508 `movs r1,#1` @0x1af50a -> SetIngameCloseMot @0x1af37c, which
 *  stores the mode `strb r6,[r4,#0x114]` @0x1af3a2 (the other callers pass
 *  2 Talk @0x1af4fe, 0 Item @0x1af516, 4 Menu @0x1af52e, and 3 from the
 *  RunEventScript tail @0x1c9002-08). [0x11c] is a SEPARATE selector of
 *  which sprite-end completes the close: 1 while MenuBut (+0xa8) shows
 *  (r3=1 @0x1af3a0, bpl @0x1af3ae, strb @0x1af3ce), else 2 (ItemBut
 *  +0xbc), else 3 (BackBut +0xdc), else 0 + IngameClose at once
 *  @0x1af4c2-ca. So a Back tap closes on _sgMenuBut__OnSpriteEnd ->
 *  CheckCloseMot(1) @0x1af748 -> IngameClose @0x1aefb4 -> `ldrb
 *  [r0,#0x114]`=1 -> RunEventScript([Singleton<Event>+0x10],0)
 *  @0x1aeff8-@0x1af006 (slot 0x9ef80c -> _pInstance @0xa06918, the SAME
 *  word op127's T case writes: `str r2,[r3,#0x10]` @0x19b776). Mode 3
 *  (RunSavedScriptNum) is armed only by that RunEventScript tail. vm.js's
 *  "_sgBackBut__OnAction -> 1" is the right side. */
function rop6LoopHudInputs(rt) {
  return rt.rop6BuildHudInputs(rt.session, rt.tables);
}
/** [p6-AS step 7] H-CH1: the HUD toggle store ([Item+0x29] = button^1,
 *  ChangeItemToggleBut @0x15e44c @0x15e45e-60). The host routes the
 *  `rop6-hud-toggle` intent here with (open ? 0 : 1). */
function rop6LoopSetItemUseFlag(rt, button) {
  return rt.session.setItemUseFlag(button);
}
export function rop6RegisterMenuRt(rt) {
  rt.menuCreateArg = (...args) => rop6LoopMenuCreateArg(rt, ...args);
  rt.option9 = (...args) => rop6LoopOption9(rt, ...args);
  rt.summaryPool = (...args) => rop6LoopSummaryPool(rt, ...args);
  rt.collectionSw = (...args) => rop6LoopCollectionSw(rt, ...args);
  rt.challengeQueue = (...args) => rop6LoopChallengeQueue(rt, ...args);
  rt.missionDeps = (...args) => rop6LoopMissionDeps(rt, ...args);
  rt.surfaceDeps = (...args) => rop6LoopSurfaceDeps(rt, ...args);
  rt.mainmenuFeeds = (...args) => rop6LoopMainmenuFeeds(rt, ...args);
  rt.continueSave = (...args) => rop6LoopContinueSave(rt, ...args);
  rt.epiGoalRow = (...args) => rop6LoopEpiGoalRow(rt, ...args);
  rt.epiHubMap = (...args) => rop6LoopEpiHubMap(rt, ...args);
  rt.startEpisode = (...args) => rop6LoopStartEpisode(rt, ...args);
  rt.bigGoalIdx = (...args) => rop6LoopBigGoalIdx(rt, ...args);
  rt.getClearGoalState = (...args) => rop6LoopGetClearGoalState(rt, ...args);
  rt.screenRateGate = (...args) => rop6LoopScreenRateGate(rt, ...args);
  rt.getGoalState = (...args) => rop6LoopGetGoalState(rt, ...args);
  rt.smallGoalSlots = (...args) => rop6LoopSmallGoalSlots(rt, ...args);
  rt.hintSlots = (...args) => rop6LoopHintSlots(rt, ...args);
  rt.getHintStateByGetIdx = (...args) => rop6LoopGetHintStateByGetIdx(rt, ...args);
  rt.getHintNewByGetIdx = (...args) => rop6LoopGetHintNewByGetIdx(rt, ...args);
  rt.setHintReadByGetIdx = (...args) => rop6LoopSetHintReadByGetIdx(rt, ...args);
  rt.epiNum = (...args) => rop6LoopEpiNum(rt, ...args);
  rt.saveOpt = (...args) => rop6LoopSaveOpt(rt, ...args);
  rt.openIngameMenu = (...args) => rop6LoopOpenIngameMenu(rt, ...args);
  rt.closeIngameMenu = (...args) => rop6LoopCloseIngameMenu(rt, ...args);
  rt.invenUse = (...args) => rop6LoopInvenUse(rt, ...args);
  rt.invenPass = (...args) => rop6LoopInvenPass(rt, ...args);
  rt.invenMerge = (...args) => rop6LoopInvenMerge(rt, ...args);
  rt.invenMergePopClose = (...args) => rop6LoopInvenMergePopClose(rt, ...args);
  rt.invenClose = (...args) => rop6LoopInvenClose(rt, ...args);
  rt.hudInputs = (...args) => rop6LoopHudInputs(rt, ...args);
  rt.setItemUseFlag = (...args) => rop6LoopSetItemUseFlag(rt, ...args);
}
