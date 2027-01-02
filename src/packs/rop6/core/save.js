/** RoP6 (회색도시 2) save model: the GameSwitch flag store + the eleven save
 *  lanes + the byte-exact D/A round trip. This is the thing that decides
 *  whether the port can be played offline.
 *
 * PURE model. Every offset/size/bit-math below is re-derived from the pack-6
 * guest bytes, NOT inherited from pack 5:
 *   bin = .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32
 * Every address is a THUMB guest vaddr (function symbols carry +1). The
 * disassembly reads that produced these tables are cited per field.
 *
 * THE LOAD-BEARING DISCOVERY (pack-5's whole offline story, re-anchored here):
 * the event bit table lives in the local GameSwitch store, the script writes
 * it, and the D-lane save copies it VERBATIM. The full loop, each leg proven in
 * pack-6 bytes:
 *   script write : GameScript::SetThreadFunc op handler ->
 *                  GameSwitch::SetSwitchEvent (this+0x32070 on T @0x1a1782-86;
 *                  O +0x3206c @0x150a0a-0e).
 *   store        : bits at GS + 0x32070, 0x4e3 = 1251 B = 10,008 bits
 *                  (same SIZE as pack 5, at a NEW offset; O +0x3206c).
 *   save         : GameSwitch::SaveDData does memcpy(out+6, GS+0x32070, 0x4e3)
 *                  (movw @0x1a491c; O @0x153b14) -- verbatim.
 *   load         : GameSwitch::LoadDData memcpy(GS+0x32070, out+6, 0x4e3)
 *                  (T dst r8+0x70 len 0x4e3 @0x1a4f92-9a) -- the mirror.
 *   script read  : GameScript::CheckEvent+0x22 @0x148472 -> GameSwitch::
 *                  GetSwitchEvent @0x150a25 (its ONLY xref).
 * Chapter-clear is local too: GameScript::SetSwitchClear @0x1485a0 calls only
 * GameSwitch::SetEpiState @0x152e70 + GameUtilSave::Save/DeleteDFile +
 * SetLastSaveEpiNumAndClear -- no ServerData call anywhere in the path.
 * [P6-C08] THEATER SetSwitchClear @0x198c64: SetEpiState @0x198c80, Save(0) @0x198c96, T34 @0x198c9e, DeleteDFile(s16 epi,false) @0x198cae, SetLastSaveEpiNumAndClear(0,-1,0,0) @0x198cd2 — boot.js chapterClear + removeEpisodeCheckpoint.
 *
 * BIT MATH (GetBitSwitch @0x150190 / SetBitSwitch @0x1501b8) -- DIFFERS from
 * pack 5 and had to be re-derived: byte = id >> 3, and the bit sits
 * MSB-FIRST inside the byte: mask = 1 << (7 - (id & 7))  (pack 5 used id & 7).
 * SetSwitchEvent normalises (value > 0 ? 1 : 0) via `ite le / movle #0 /
 * movgt #1` @0x150a14-1a, then SetBitSwitch sets iff value == 1 (`cmp r3,#1;
 * beq <set>` @0x1501c6) -- so set for value > 0, clear for value <= 0.
 *
 * THE ELEVEN LANES. Round 1 counted eleven GameUtilSave save *methods*; read
 * against the bytes they are TWO files plus a dispatcher:
 *   D file  : SaveDFile/LoadDFile -> GameUtilSave::SaveDData @0x19bd39 ->
 *             GameSwitch::SaveDData @0x153ad5 (the event-bit payload) + a
 *             GameUtilSave sound/name header + a script tail (opaque here).
 *   A file  : SaveAData/LoadAData @0x19c604/0x19c731 -> ONE file of eight
 *             flag-prefixed sub-slots (FindSfAOffset @0x19bbb8), dispatched by
 *             a tbb @0x19c684 in slot order:
 *               0 Opt        1 Agree      2 PopupTuto  3 K
 *               4 LastDSave  5 Challenge  6 Tutorial   7 Costume
 *   E lane  : the "E" in Round 1's list is the mangled `Save(char,char,char)` /
 *             `Load(char,char,char)` @0x19c839/0x19c921 -- the TOP-LEVEL
 *             dispatcher (a tbb over type 0..9 that fans out to SaveDFile and
 *             SaveAData), NOT a payload store. The C-main "E lane" label is a
 *             misread of `_ZN12GameUtilSave4SaveEaaa`; there is no E payload.
 * So the eight payload lanes the job lists (Opt, Agree, PopupTuto, K,
 * LastDSaveInfo, Challenge, Tutorial, Costume) are the A file; A and D are the
 * two files; E is the dispatcher. That is what the eleven "lanes" collapse to.
 *
 * FILE FRAMING. GetFileName @0x19b8cd builds names for kind {0=A,1=D,...}
 * (kind 0 -> a 6-byte "a" stem; kind 1 -> a formatted name; both malloc 0xc8).
 * Each D slot = a 0x30-byte header (InitSaveDDataSwitch @0x19baf1) + the D
 * payload; FindSfDOffset @0x19bb25 walks a per-slot size array;
 * GetSfDSize @0x19bad8 = GameSwitch::GetDFileSize + 0x1a0. Every file write is
 * dead while the GameUtilSave singleton byte +0x36 != 0 (Save @0x19c83e,
 * SaveDData @0x19bd44, SaveAData @0x19c60a). The port's storage layer must
 * respect ROP6_SAVE_DISABLE_OFF.
 *
 * [P6-C09] ONE D FILE PER EPISODE (THEATER guest libmyst2.theater.5579f076,
 * file offset = vaddr). `GameUtilSave::GetNewFileName(1, epi)` @0x1ef81c =
 * sprintf("%s%03d", "d_", epi) (literals @0x85bb8c/@0x85bb94; `blx 0x148434`
 * = the `sprintf` PLT stub, GOT 0x9f2b84), so the D file of episode 12 is
 * "d_012" and episode -1 is "d_-01"; the A file is the single "a" @0x85bb88.
 * `Save` case 0 @0x1f0c82 writes `SaveDFile(11, ldrsb [GS+0xa])` (@0x1f0c86-92)
 * -- the K-lane episode word SaveKData stores @0x1a251a names the episode of
 * the D file written in the same call. `IsExistContinueFile(epi)` @0x1efbcc
 * tests ONE episode's file (EpisodeMenu::NetCB_CheckEpisode @0x1dcdba, per
 * row). `Load` case 1 @0x1f0dd2 = InitNonSaveGameData, LoadAData(3) (K ->
 * [GS+0xa]), `SetCurEpisodeIdx(epi)` when epi != -1, then LoadDFile(11,
 * ldrsb [GS+0xa]) @0x1f0dfe-08; EpisodeMenu Continue passes the selected row
 * (@0x1d99fe), MainMenu Continue / in-game Load pass -1 (@0x1e2d3a /
 * @0x1c9dfe) = the K-lane episode. LoadDData @0x1f0260 restores, in order,
 * the GameSwitch payload (@0x1f035c), script bank, timer, Map, Item span and
 * effects. No D file is read at boot (only Load 8/5/9/6).
 * Port layout: the envelope key `roomofprey6.save` is format
 * `roomofprey6.save/2` = the shared A lanes + K carries at top level and
 * `dFiles: { d_%03d: { savedAtMs, d, vm, vmFormat, inv?, map?, vars?, legacy? } }`
 * (ROP6_D_RECORD_KEYS are one D file's contents). A format-1 envelope (the
 * former single slot) is migrated at READ time to the file of its K-lane
 * episode with `legacy: 1`, and persisted by the next write.
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

function resolveSavePolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

const fail = (msg) => {
  throw new Error(`rop6 save: ${msg}`);
};

/** Guest vaddrs in libmyst2.original.4a6c17d3.arm32 (all cited in the report). */
export const ROP6_GS_ADDR = Object.freeze({
  pInstance: 0x9537e0, // Singleton<GameSwitch>::_pInstance
  setSwitchEvent: 0x150a09,
  getSwitchEvent: 0x150a25,
  getBitSwitch: 0x150190,
  setBitSwitch: 0x1501b8,
  initSaveDGameData: 0x15354d,
  saveDData: 0x153ad5,
  loadDData: 0x154149,
  getDFileSize: 0x153c51,
  saveMapSetData: 0x1539c1,
  loadMapSetData: 0x153fdd,
  getSaveMapSetDataSize: 0x153c2d,
  saveCharPosition: 0x151cd5,
  loadCharPosition: 0x151d1d,
  getCharPositionSaveSize: 0x151c81,
  setCurMap: 0x153f35,
  saveOption: 0x152f1d,
  saveKData: 0x15179d,
  setSwitchClear: 0x1485a1,
  setEpiState: 0x152e71,
  // [p6-AJ] the epi lane + the challenge counter (all re-read THIS round from
  // this build — pack 5 addresses not trusted):
  setCurEpisodeIdx: 0x15079c, // `strh r1,[r0,#6]; bx lr` — [GS+6] i16
  initSaveCompareDGameData: 0x1507a0, // fresh [GS+6] = -1 (mov.w r1,#-1; b.w #0x15079c)
  getEpiState: 0x152c88, // guard cmp #0xc7 / bhi -1 @0x152c8c, tail b.w Get2BitSwitch(FL) @0x150204
  get2BitSecure: 0x150204,
  set2BitSecure: 0x150238, // value byte at entry+0x10 @0x150266, guard byte +0x11 @0x150272
  saveChallengeData: 0x150430, // 6 legs; leg2 0x320 @GS+0x31ca4 = the medal COUNTER array
  addChallengeCnt: 0x151194, // word @GS+0x31ca4+4*id: add.w #0xc600/add.w #0x128 @0x1511ba/@0x1511c0, lsl#2 @0x1511c4, [r3,#4] @0x1511c8
  loadKData: 0x151939, // its @0x151978 `bl #0x15079c` restores [GS+6] from the K leg
  saveKDataEpiLeg: 0x1517ca, // `ldrsh r1,[r6,#6]` -> Int32ToByte_LE @0x1517ce
});

/** File gate byte (GameUtilSave singleton +0x36): != 0 disables every write. */
export const ROP6_SAVE_DISABLE_OFF = 0x36;

/** Event bit table: GS + ROP6_GS_EVENT_OFF, ROP6_GS_EVENT_BYTES long. */
export const ROP6_GS_EVENT_OFF = 0x3206c; // O-anchored proof value (the save tests pin O bytes); the device (T) uses +0x32070 — documentary either way, port pools are port-relative
export const ROP6_GS_EVENT_BYTES = 0x4e3; // 1251 bytes
export const ROP6_GS_EVENT_BITS = ROP6_GS_EVENT_BYTES * 8; // 10,008

/** Byte/bit placement, faithful to GetBitSwitch @0x150190 / SetBitSwitch @0x1501b8. */
export function rop6EventBitLoc(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP6_GS_EVENT_BITS) {
    fail(`rop6-switchevent-id-oob:${String(id)} (want 0..${ROP6_GS_EVENT_BITS - 1})`);
  }
  return { byte: id >> 3, mask: 1 << (7 - (id & 7)) }; // MSB-first within byte
}

/**
 * [p6-AJ] THE EPI LANE — where the engine keeps it, and where it does NOT.
 *
 * The episode NUMBER is the i16 at GS+0xa (`strh r1,[r0,#0xa]` T @0x1a1510;
 * O +6 @0x15079c), fresh -1 (InitSaveCompareDGameData), PERSISTED by K-lane
 * leg 2 and restored by LoadKData's `bl SetCurEpisodeIdx`.
 *
 * The episode STATE is a 2-bit entry on the FLSecureVal lane:
 * base GS+0x32554 (T GetEpiState @0x1a3a8a-92; O +0x32550 @0x152c8e-92,
 * tail b.w Get2BitSwitch(FL)). Entry geometry from the store
 * itself: 20 bytes per 4 ids (`adds r6,r2,#3; ands; asrs r6,#2` @0x15023c-4c,
 * `add r6,r6,r6,lsl#2` @0x150252, `lsls r6,#2` @0x15025e), the VALUE byte at
 * entry+0x10 (@0x150266 `ldrb r3,[r5,#0x10]`), a guard byte at +0x11 (@0x150272
 * `ldrsb.w r3,[r5,#0x11]`). Bit order is MSB-FIRST within the value byte —
 * `rsb #3; lsl #1` @0x150146-4a (raw getter) and @0x150220-28 (secure getter),
 * so id%4=0 occupies bits 7:6 — the same reversed-vs-pack-5 discipline as the
 * event table (round 2's correction).
 *
 * THE ENGINE DOES NOT PERSIST [0x32550, 0x32938) — settled this round by
 * enumerating EVERY copy leg of both files: D's 15 legs tile exactly 0xa54 +
 * mapset + charpos and their event copy ENDS at GS+0x3254e (movw #0x4e3
 * @0x153b16, pinned in round 2); SaveKData @0x15179c's eleven legs are 2 i32
 * headers (@0x1517bc/@0x1517ce), 0x320@GS+0xc (@0x1517d8), 1 byte @GS+0x3254f
 * (@0x1517e8 movw #0x254f + @0x1517ec movt #3 -> @0x1517f6 `ldrb [r6,r2]`),
 * 0xbc@GS+0x31140, the char profile (@0x15181c bl @0x151714), 0x99@GS+0x31c0a
 * (@0x151822), 0x2ef@GS+0x31663 (@0x151836), 0x3f@GS+0x32966 (@0x151850),
 * 0x1a@GS+0x3294c (@0x15186c) and 0x186b@GS+0x329e4 (@0x15187e) — none covers
 * 0x32550..; SaveChallengeData @0x150430's six legs end at GS+0x3202a+0x33;
 * the remaining A sub-slots are fixed small payloads (9/4/3/13/51/4+16n, H
 * -save §2). A cleared chapter survives a native save only because the FOUR
 * server legs of SetEpiState's six-caller set (@0x199e76/@0x19a5de/@0x19a868/
 * @0x19a940 — X-screens2) re-deliver it at login. OFFLINE there is no re-delivery,
 * so the PORT carries the epi lane in its own envelope (the same precedent as
 * the position record: the engine persists no script PC either) — see
 * serializeRoP6Save's `epi` field. That is a PORT lane, never a native byte.
 */
export const ROP6_GS_EPI_NUM_OFF = 6; // O-anchored proof value (T +0xa @0x1a1510); documentary
export const ROP6_GS_EPI_STATE_OFF = 0x32550; // O-anchored proof value (T +0x32554 @0x1a3a8a); documentary
export const ROP6_EPI_ID_MAX = 0xc7; // both guards compare #0xc7 (@0x152c88/@0x152e70)
export const ROP6_EPI_STATE_BYTES = 50; // 200 ids x 2 bits, MSB-first pairs
export const ROP6_EPITAB_BYTES = 0x1a; // @T GS+0x32950 (O +0x3294c), LoadKData 0x1a B
export const ROP6_EPITAB_MAX = 0x1a; // @T SetEpiTab/GetEpiTab cmp #0x1a; bls/bhi (@0x1a3aa4/@0x1a3ac2)
export const ROP6_SWITCH_SELECT_MAX = 0x5db; // 500 choices * 3 rows - 1 (@T 0x1a2f64..0x1a30ae)
export const ROP6_SWITCH_SELECT_BYTES = 0xbc; // 188 B (@T Cur GS+0x31088 in DData, Bef GS+0x31144 in KData)
export const ROP6_MENU_LOCK_MAX = 4; // @T SetMenuLock/GetMenuLock cmp #4 (@0x1a39d8/@0x1a39f4)

function rop6Read1Bit(buf, idx) {
  return (buf[idx >> 3] >> (7 - (idx & 7))) & 1;
}

function rop6Write1Bit(buf, idx, val) {
  const byte = idx >> 3;
  const mask = 1 << (7 - (idx & 7));
  if (val) buf[byte] |= mask;
  else buf[byte] &= ~mask & 0xff;
}

function rop6SwitchSelectSlot(choiceId, row = null) {
  if (!Number.isInteger(choiceId)) return -1;
  if (row === null || row === undefined) {
    const flat = (choiceId << 16) >> 16;
    return flat >= 0 && flat <= ROP6_SWITCH_SELECT_MAX ? flat : -1;
  }
  if (!Number.isInteger(row) || row < 0 || row > 2) return -1;
  const id = (choiceId << 16) >> 16;
  const flat = id * 3 + ((row << 24) >> 24);
  return id >= 0 && flat >= 0 && flat <= ROP6_SWITCH_SELECT_MAX ? flat : -1;
}

/** Entry/value byte + bit mask for one epi id (the @0x150204 geometry). */
export function rop6EpiBitLoc(id) {
  if (!Number.isInteger(id) || id < 0 || id > ROP6_EPI_ID_MAX) {
    fail(`rop6-epistate-id-oob:${String(id)} (GetEpiState bhi @0x152c8c refuses outside 0..${ROP6_EPI_ID_MAX})`);
  }
  return { byte: id >> 2, mask: 3 << (6 - 2 * (id & 3)) };
}

/**
 * The challenge MEDAL COUNTER array rides the native A-challenge lane, leg 2:
 * SaveChallengeData @0x150450 copies 0x320 bytes from GS+0x31ca4 (`movw #0x1ca4;
 * movt #3`), and AddChallengeCnt @0x1511ba-cc addresses word id as
 * `add.w r3,r4,#0xc600; add.w r3,#0x128` (= id+0xc728) then
 * `add.w r3,r5,r3,lsl#2; ldr/str r2,[r3,#4]` = GS+0x31ca4 + 4*id — the
 * round-5/6 "GS+0xc6128" note mis-read those two immediates; the counters are
 * IN the save. Payload offset inside the challenge slot = 0x33 (leg 1) + 4*id.
 */
export const ROP6_CHALLENGE_CNT_OFF = 0x33;
export const ROP6_CHALLENGE_ITEMGOT_OFF = 0x3b9; // 953: the 0x7e @GS+0x31b0e leg's position (0x33+0x320+0x33+0x33 of preceding legs)
export const ROP6_CHALLENGE_ITEMMERGE_OFF = 0x437; // 1079: the 0x7e @GS+0x31b8c leg follows ItemGot (1079+126 = 1205 = 0x4b5, exact slot end)
export const ROP6_CHALLENGE_CNT_WORDS = 200; // 0x320 / 4
export const ROP6_CHALLENGE_ROWS = 99; // [p6-AS step 5] H-BE3: GetXlsCount(CHALLENGE field 0x13) @0x150c88 — the grade/2-bit guard total (ids 0..98; the counter leg alone spans 0..199)
/* [p6-AO] THE BIG-GOAL ARRAY — GameSwitch::GetBigGoalIdxByEpiNum @0x1507d8
 * (`.dynsym _ZN10GameSwitch21GetBigGoalIdxByEpiNumEi`, size 16):
 *   cmp r1,#0xc7 / itet ls / add r0,r0,r1 lsl#2 / (else mov r0,#-1) /
 *   ldr r0,[r0,#0xc] / bx lr  @0x1507d8-@0x1507e6 — the `ls` guard is
 *   UNSIGNED (trap #1 read with its legs: the itet's else leg returns -1 and
 *   the load runs only in-band). So the array is i32[200] at GS+0xc — the
 *   K-lane leg 3 (SaveKData copies 0x320 bytes @GS+0xc @0x1517d8; LoadKData
 *   mirrors it), natively PERSISTED. Fresh = bss zeros; the only local writer
 *   this scan found is InitCurBigGoal (below) + the K restore; the three
 *   readers are MissionMenu::__Init @0x170816, EpisodeMenu::__ChangeCurrentEpisode
 *   @0x18ae5a (stores the answer into menu+0x250 @0x18ae5e) and
 *   GameUtilNetwork::SendNetwork @0x196100 (upload). The episode menu's
 *   CONTINUE/NEW-START legs pass goal -1 (@0x18724e/@0x18780e — the arm is
 *   then the false leg @0x176438); the mission-row leg hands the ROW INDEX
 *   computed from the tapped element (@0x188d48-@0x188d50 (item+8−base)/20,
 *   magic 0xCCCCCCCD @0x188d28/@0x188d2e — the salvage's /12 was wrong),
 *   NOT this array — the array is the per-episode CONTINUE pointer. */
export const ROP6_GS_BIGGOAL_OFF = 0xc;
export const ROP6_BIGGOAL_WORDS = 200; // guard #0xc7 @0x1507da
/* [p6-AS] THE GOAL 2-BIT POOLS — GameSwitch::GetGoalState @0x1523e0 (pool
 * GS+0x31374) and GetClearGoalState @0x152458 (pool GS+0x31663), both via
 * Get2BitSwitch @0x15012c; writers SetGoalState @0x152d00's `bl @0x152d3c` and
 * SetClearGoalState @0x15241c, both via Set2BitSwitch @0x150158.
 * Guards (all four lanes): idx<0 -> -1/silent (`blt` @0x1523e8/@0x152460/
 * @0x152426 + SetGoalState's own @0x152d0e-22); idx >= GetXlsCount(0x10)
 * @0x19229c -> -1/silent (`blt` @0x1523fa/@0x152472/@0x152438). The count is
 * the live SET_16 row count = 278 shipped rows (94 type-0 + 184 type-1, pinned
 * live by the H-AQ3 play test — the guard constant follows it, never leads).
 * Bit math (re-read @0x15012c-54 / @0x150158-8c): byte = base[idx>>2], pair =
 * idx&3, shift = (3-pair)*2 (`rsb #3; lsl #1` @0x150146-4a — MSB-FIRST, the
 * same geometry as the epi lane); value = (byte>>shift)&3. Set2BitSwitch does
 * NOT mask the value (`lsls r3,r5; orrs` @0x150186-88 — a value >3 would bleed
 * into the neighbor pair); the port masks &3 (documented below — identity on
 * every native-reachable value 1/2, and Uint8Array OOB stores are no-ops).
 * Persistence: the CLEAR pool rides the K `0x2ef@GS+0x31663` leg (SaveKData
 * `movw #0x1663; movt #3` @0x151836-40, size `movw #0x2ef` @0x151844 — the
 * pool's 70 bytes are the leg's head); the GOAL-STATE pool @0x31374 rides the
 * D `0x2ef@GS+0x31374` leg (SaveDData `movw #0x1374; movt #3` @0x153be2-86,
 * size `movw #0x2ef` @0x153bf2, LoadDData mirrors @0x15425a-6e — the pool's
 * 70 bytes are the leg's head, tiling [0x31374,0x31663) with the K leg).
 * [p6-AS step 3] the step-2 "SESSION-ONLY" claim was refuted by gate AV1l
 * (DEFECT 1): the D leg carries it, so the port syncs it on D save/load. */
export const ROP6_GS_GOALSTATE_OFF = 0x31374; // O-anchored proof value; T +0x31378 (AV30 S5 +4; EA offline-server hu+0x31378) — documentary, pools are port-relative
export const ROP6_GS_CLEARGOAL_OFF = 0x31663; // O-anchored proof value; T +0x31667 (AV30 S5 +4; EA hu+0x31667) — documentary
export const ROP6_GOAL_ROWS = 278; // GetXlsCount(0x10) @0x19229c; 278 shipped
/** [p6-AS step 6] H-CB1: the summary bit pool @GS+0x32966 — 63 B (0x3f @0x151850 / @0x152621), MSB-first, 504 addressable bits. */
export const ROP6_SUMMARY_POOL_BYTES = 63;
export const ROP6_SUMMARY_GS_OFF = 0x32966; // O-anchored proof value; T +0x3296a (AV30 S5 +4; EA hu+0x3296a) — documentary
export const ROP6_SUMMARY_POOL_BITS = ROP6_SUMMARY_POOL_BYTES * 8;
/** [p6-AS step 6] H-CC2: the Extra pools @GS+0x31c0a+51*kind — 3 x 51 B, 2-bit MSB-first @0x15012c (GetSwitchExtra @0x150ad8, own re-read), 204 entries max per kind. */
export const ROP6_EXTRA_KINDS = 3;
export const ROP6_EXTRA_POOL_BYTES = 51;
export const ROP6_EXTRA_GS_OFF = 0x31c0a; // O-anchored proof value; T +0x31c0e (AV30 S5 +4 head rule) — documentary
export const ROP6_EXTRA_POOL_BITS = ROP6_EXTRA_POOL_BYTES * 4;
/** [p6-AS step 6] H-CC2: the newread bytes (GetChallengeNewRead 3B @0x150b84 / extra 1B @0x150b9c — own re-reads). */
export const ROP6_GS_CHALLENGE_NEWREAD_OFF = 0x31bfb; // O; T +0x31bff (+4 head rule, AV30 S5) — documentary
export const ROP6_GS_EXTRA_NEWREAD_OFF = 0x31c03; // O; T +0x31c07 (+4 head rule, AV30 S5) — documentary
/** [p6-AS step 6] H-CD1: the mission pools (InitCurBigGoal @0x152880 + the indirect readers @0x152494/@0x152580). */
export const ROP6_MISSION_HINT_ID_OFF = 0x31952; // O; T +0x31956 (AV30 S5: the 0xc8 D-leg is +4/src-shifted) — documentary
export const ROP6_MISSION_HINT_ID_WORDS = 100;
export const ROP6_MISSION_STATE_OFF = 0x31a1a; // O; T +0x31a1e (AV30 S5: the 0x97 D-leg is +4/src-shifted) — documentary
export const ROP6_MISSION_STATE_BYTES = 0x97;
export const ROP6_MISSION_NEW_OFF = 0x31ab1; // O; T +0x31ab5 (AV30 S5: the 0x4c D-leg is +4/src-shifted) — documentary
export const ROP6_MISSION_NEW_BYTES = 0x4c;
export const ROP6_MISSION_SMALL_OFF = 0x31b00; // O; T +0x31b04 (AV30 S5: the 0xe D-leg is +4/src-shifted) — documentary
export const ROP6_MISSION_SMALL_WORDS = 7;
export const ROP6_GOAL_POOL_BYTES = 70; // 278 ids -> idx>>2 max 69
/** GameSwitch::SetShowGoal/GetShowGoal @T 0x1a3398/@T 0x1a33d0: the 1-bit
 *  pool at GS+0x31200 (GetXlsCount(0x10)=278 guard both ways), cleared by
 *  InitNonSaveGameData's memset(GS+0x31200,0,0x178) @T 0x1a440c — a NON-SAVE
 *  lane (no A/D/K leg spans it), so the pool is session-only like cosBuy. */
export const ROP6_GS_SHOWGOAL_OFF = 0x31200; // T-anchored (@0x1a33b6 add.w #0x31000/#0x200); documentary
export const ROP6_SHOWGOAL_BYTES = 0x178; // 376 B cleared @0x1a4408
/** MapSet object-switch spans: each record carries 6 spans of 100 object
 *  bytes (MapSet ctor @T 0x1a42a8 memsets 0x64 per span); span0 = on/show
 *  bits, span1 = door-open 2-bit ident0, span2 = motion 4-bit ident0. */
export const ROP6_MAPSET_SPAN_BYTES = 100; // 0x64 @T 0x1a42aa
export const ROP6_OBJ_UID_MAX = 99; // AutoSetObject* loops uid 0..0x63 (@T 0x1a4696 cmp #0x64) — the port's span guard
/** Byte + shift for one goal id (the @0x15012c/@0x150158 geometry). */
export function rop6Goal2BitLoc(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP6_GOAL_ROWS) {
    fail(`rop6-goal-id-oob:${String(id)} (SetGoalState guards 0..${ROP6_GOAL_ROWS - 1} @0x152d0e-22)`);
  }
  return { byte: id >> 2, shift: (3 - (id & 3)) * 2 };
}
/** Raw 2-bit store (Set2BitSwitch @0x150158 — the port's &3 is identity on 1/2). */
export function rop6Goal2BitWrite(pool, id, value) {
  const { byte, shift } = rop6Goal2BitLoc(id);
  const mask = 0xc0 >> ((id & 3) * 2); // 0xC0>>(pair*2), the @0x150172 mask
  pool[byte] = (pool[byte] & ~mask) | (((value | 0) & 3) << shift);
}
/** Raw 2-bit load (Get2BitSwitch @0x15012c). */
export function rop6Goal2BitRead(pool, id) {
  const { byte, shift } = rop6Goal2BitLoc(id);
  return (pool[byte] >> shift) & 3;
}
/** [p6-AS step 6] H-CD1: mission-lane 2-bit accessors — the SAME MSB-first
 *  geometry as rop6Goal2BitLoc (rsb#3/lsl#1 @0x150146-4a) but over the
 *  @0x1a1a pool (151 B = 604 entries), whose ids (hint rows / goal idx)
 *  are NOT goal rows (BE's challenge precedent: never reuse the goal Loc).
 */
export function rop6Mission2BitLoc(id) {
  if (!Number.isInteger(id) || id < 0 || id >= 604) {
    fail(`rop6-mission-2bit-oob:${String(id)} (want 0..603)`);
  }
  return { byte: id >> 2, shift: (3 - (id & 3)) * 2 };
}
export function rop6Mission2BitRead(pool, id) {
  const { byte, shift } = rop6Mission2BitLoc(id);
  return (pool[byte] >> shift) & 3;
}
export function rop6Mission2BitWrite(pool, id, value) {
  const { byte, shift } = rop6Mission2BitLoc(id);
  const mask = 0xc0 >> ((id & 3) * 2);
  pool[byte] = (pool[byte] & ~mask) | (((value | 0) & 3) << shift);
}
/** [p6-AS step 8] costume-buy 2-bit accessors — the SAME MSB-first geometry
 *  as rop6Goal2BitLoc (rsb#3/lsl#1 @0x150146-4a) but over the @GS+0x344
 *  pool (0x190 entries/char), whose ids are SetCosBuyState @0x151f54
 *  indexes (0x190*char + h + slot*0xc8), NOT goal rows. The guard is
 *  pool-relative (len = 100*charCount bytes = 400*charCount entries). */
export function rop6CosBuy2BitRead(pool, id) {
  if (!Number.isInteger(id) || id < 0 || id >= pool.length * 4) {
    fail(`rop6-cosbuy-id-oob:${String(id)} (SetCosBuyState indexes 0x190*char+h+slot*0xc8 @0x151f62-7e)`);
  }
  const shift = (3 - (id & 3)) * 2;
  return (pool[id >> 2] >> shift) & 3;
}
export function rop6CosBuy2BitWrite(pool, id, value) {
  if (!Number.isInteger(id) || id < 0 || id >= pool.length * 4) {
    fail(`rop6-cosbuy-id-oob:${String(id)} (SetCosBuyState indexes 0x190*char+h+slot*0xc8 @0x151f62-7e)`);
  }
  const shift = (3 - (id & 3)) * 2;
  const mask = 0xc0 >> ((id & 3) * 2);
  pool[id >> 2] = (pool[id >> 2] & ~mask) | (((value | 0) & 3) << shift);
}
/** [p6-AS step 5] H-BE3: challenge-leg 2-bit accessors — the SAME MSB-first
 *  geometry as rop6Goal2BitLoc (rsb#3/lsl#1 @0x150146-4a, re-read this
 *  round) but WITH a payload base (BE: must not reuse rop6Goal2BitLoc —
 *  it takes no base and guards 0..277; challenge ids guard 0..98). Bases
 *  inside the 0x4b5 challenge payload: leg 1 grades 0, leg 3 rewardable
 *  0x353, leg 4 newread 0x386 (BE §3, slot shape verified by leg-2 math).
 *  [p6-AS step 8] AV21: these bases are PAYLOAD-relative; the GS
 *  immediates are +0x31fc4 (newread — the 0x386 pool) and +0x31ff7
 *  (rewardable — the 0x353 pool), delta 0x33 both. */
export function rop6Challenge2BitLoc(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) {
    fail(`rop6-challenge-id-oob:${String(id)} (SetChallengeGrade guards 0..${ROP6_CHALLENGE_ROWS - 1} @0x150d12-26)`);
  }
  return { byte: id >> 2, shift: (3 - (id & 3)) * 2 };
}
export function rop6Challenge2BitRead(pool, base, id) {
  const { byte, shift } = rop6Challenge2BitLoc(id);
  return (pool[base + byte] >> shift) & 3;
}
export function rop6Challenge2BitWrite(pool, base, id, value) {
  const { byte, shift } = rop6Challenge2BitLoc(id);
  if (value === 1 && ((pool[base + byte] >> shift) & 3) > 0) return; // the NewRead one-way guard (current>0 && val==1 -> silent keep @0x150f96-9c; natively on newread/charprofile/extra only — rewardable is unguarded BUT the port writes 1-only, so guard-vs-write is idempotent there too)
  const mask = 0xc0 >> ((id & 3) * 2);
  pool[base + byte] = (pool[base + byte] & ~mask) | (((value | 0) & 3) << shift);
}
/** [p6-AS step 8] the UNGUARDED 2-bit store for the server-side grade /
 *  rewardable writers (SetChallengeGrade @0x150d10 / the T42 -701 legs have
 *  no one-way guard — a server echo may LOWER a grade; the helper above
 *  would wrongly keep 2-over-1). Same geometry, no guard. */
export function rop6Challenge2BitWriteRaw(pool, base, id, value) {
  const { byte, shift } = rop6Challenge2BitLoc(id);
  const mask = 0xc0 >> ((id & 3) * 2);
  pool[base + byte] = (pool[base + byte] & ~mask) | (((value | 0) & 3) << shift);
}
/** GameSwitch::InitCurBigGoal(bool) @0x152880 — the clear/pointer-reset lane
 *  (called by SetGoalState @0x152d00's legs @0x152dea/@0x152e0c and by
 *  InitSaveDGameData @0x1535a0; exactly 3 callers per the round-9 xref).
 *  Its stores, each cited: memset GS+0x31a1a,0x97 + GS+0x31ab1,0x4c
 *  (enable-only @0x152884 cbz @0x1528aa); strh -1 @GS+0x31afe @0x1528ba;
 *  memset GS+0x31b00,0xff,0xe @0x1528bc-c2 (blx memset @0x1528d2);
 *  then `ldrsh r3,[r4,#6]` = [GS+6] and `str -1,[GS+0xc + 4*epi]`
 *  @0x1528be-@0x1528d0; then the TAIL clear the salvage missed: memset
 *  GS+0x31952,0xff,0xc8 (@0x1528d6-@0x1528e2 set r0 = GS+0x31952, r1 = 0xff,
 *  r2 = 0xc8; `pop.w {r3,r4,r5,lr}` @0x1528e4 falls through to tail
 *  `b.w #0x502cb0` @0x1528e8, whose 12-byte veneer (`bx pc; ldr ip,[pc];
 *  add pc,ip,pc` + data 0xFFC0B4F8) resolves to 0x10e1b8 = memset —
 *  [p6-AS] read this round, veneer arithmetic verified by hand. CAUTION: the
 *  `dis` tool mis-prints wide push/pop reglists (it showed {r6,r7}/{r6,pc}
 *  here) — cross-checked with capstone direct). With [GS+6] fresh -1 the
 *  engine's lsl#2 index lands FOUR BYTES BELOW the array (@GS+8) — a footgun
 *  the port REFUSES BY NAME (same discipline as SetEpiState @0x152e7a). */
export function rop6ChallengeCntOff(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_CNT_WORDS) {
    fail(`rop6-challenge-cnt-id-oob:${String(id)}`);
  }
  return ROP6_CHALLENGE_CNT_OFF + 4 * id;
}

/** GameSwitch::GetSwitchTutorial(int id) THEATER @0x1a35e8: guard id > 0xc7 -> -1,
 *  tail-calls __Get2BitSwitch(this+0x329a9, id) @0x1a0e68 (MSB-first 2-bit pack). */
function rop6GetTutorialSwitch(buf, id) {
  if (!Number.isInteger(id) || id < 0 || id > 0xc7) return -1;
  return (buf[id >> 2] >> ((3 - (id & 3)) * 2)) & 3;
}

/** GameSwitch::SetSwitchTutorial(int id, schar state, bool net) THEATER @0x1a3604:
 *  guard id > 0xc7 -> false; monotone guard cur > 1 -> false (@0x1a361a);
 *  else __Set2BitSwitch(this+0x329a9, id, state) @0x1a0e94. */
function rop6SetTutorialSwitch(buf, id, state) {
  if (!Number.isInteger(id) || id < 0 || id > 0xc7) return false;
  if (rop6GetTutorialSwitch(buf, id) > 1) return false;
  const byteIdx = id >> 2;
  const shift = (3 - (id & 3)) * 2;
  buf[byteIdx] = (buf[byteIdx] & ~(3 << shift)) | (((state | 0) & 3) << shift);
  return true;
}

/**
 * The flag store + the D-region and A-sub-slot byte arrays the save codec
 * carries. Offsets are GameSwitch-relative. Fresh values come from
 * InitSaveDGameData @0x15354d / InitOption @0x153261 / InitTutorialData /
 * InitPopupTuto -- where the init is proven the default is set, else 0. The
 * unproven regions are exact-size opaque carriers; nothing here invents their
 * meaning. `charCount`/`mapRecords` default to 0 (their live size is data /
 * vector driven: GetCharCnt @0x151619 reads a config table, MapSet is a heap
 * vector), so the D block headers carry a zero count.
 */
/**
 * [p6-AJ / PG6-03] GameSwitch::GetEpiTab @T 0x1a3aa0 / SetEpiTab @T 0x1a3abc:
 * slot = tab + 2 * id, guarded <= 0x1a, MSB-first 2-bit pack at GS+0x32950.
 * SetEpiTab skips when old === value, or when old > 1 && value <= 1.
 */
function rop6GetEpiTab(gs, tab, id) {
  if (!Number.isInteger(tab) || !Number.isInteger(id)) return -1;
  const slot = ((tab << 24) >> 24) + 2 * id;
  if (slot < 0 || slot > ROP6_EPITAB_MAX) return -1;
  return (gs.epiTab[slot >> 2] >> ((3 - (slot & 3)) * 2)) & 3;
}

function rop6SetEpiTab(gs, tab, id, value) {
  if (!Number.isInteger(tab) || !Number.isInteger(id) || !Number.isInteger(value)) return { written: false, skipped: 'bad-arg' };
  const slot = ((tab << 24) >> 24) + 2 * id;
  if (slot < 0 || slot > ROP6_EPITAB_MAX) return { written: false, skipped: 'oob' };
  const old = rop6GetEpiTab(gs, tab, id);
  if (old === value) return { written: false, old, skipped: 'same' };
  if (old > 1 && value <= 1) return { written: false, old, skipped: 'keep-better' };
  const byte = slot >> 2;
  const shift = (3 - (slot & 3)) * 2;
  gs.epiTab[byte] = (gs.epiTab[byte] & ~(3 << shift) & 0xff) | ((value & 3) << shift);
  return { written: true, old, value };
}

function rop6ReadSwitchSelectBit(buf, choiceId, row) {
  const slot = rop6SwitchSelectSlot(choiceId, row);
  return slot < 0 ? -1 : rop6Read1Bit(buf, slot);
}

function rop6SetSwitchSelectBef(gs, choiceId, row, val = 1) {
  const slot = rop6SwitchSelectSlot(choiceId, row);
  if (slot < 0) return false;
  const bit = val ? 1 : 0;
  if (rop6Read1Bit(gs.switchSelectBef, slot) === bit) return false;
  rop6Write1Bit(gs.switchSelectBef, slot, bit);
  return true;
}

function rop6SetSwitchSelectCur(gs, choiceId, row, val = 1) {
  const slot = rop6SwitchSelectSlot(choiceId, row);
  if (slot < 0) return false;
  const bit = (val | 0) === 1 ? 1 : 0;
  if (bit === 1) {
    const id = Math.trunc(slot / 3);
    rop6SetSwitchSelectBef(gs, id, slot % 3, 1);
    for (let r = 0; r < 3; r += 1) rop6Write1Bit(gs.sideBlock, id * 3 + r, 0);
  }
  rop6Write1Bit(gs.sideBlock, slot, bit);
  return true;
}

function rop6GetMenuLock(gs, slot) {
  if (!Number.isInteger(slot) || (slot & 0xff) > ROP6_MENU_LOCK_MAX) return -1;
  return rop6Read1Bit(gs.menuLock, slot & 0xff);
}

function rop6SetMenuLock(gs, slot) {
  if (!Number.isInteger(slot) || (slot & 0xff) > ROP6_MENU_LOCK_MAX) return false;
  rop6Write1Bit(gs.menuLock, slot & 0xff, 1);
  return true;
}

/** Validate charCount / profileCount (GetCharProfileCnt @0x151644 = SET_14 rows). */
function rop6ValidateSwitchCounts(opts) {
  const charCount = opts.charCount ?? 0;
  if (!Number.isInteger(charCount) || charCount < 0) fail('charCount must be >= 0');
  const profileCount = opts.profileCount ?? 0;
  if (!Number.isInteger(profileCount) || profileCount < 0) fail('profileCount must be >= 0');
  return { charCount, profileCount };
}

// [m2-p6-core-vm-save-timer] STRUCTURAL SPLIT: createRoP6GameSwitch installs
// its GameSwitch methods through the installers below (each a plain
// module-level function over the same gs object) so the factory itself
// stays a small literate constructor (qa:standards max-lines-per-function).
// Method bodies are verbatim moves; closures that used factory locals
// (costume capacity helpers, challenge-tier resolvers, object-span
// helpers) live in the installer that owns their methods.
function rop6InstallSwitchEventMethods(gs) {
  /** setSwitchEvent @0x150a09: normalise (value>0?1:0), set iff ==1. */
  gs.setSwitchEvent = (id, value) => {
    const { byte, mask } = rop6EventBitLoc(id);
    if (value > 0) gs.events[byte] |= mask;
    else gs.events[byte] &= ~mask & 0xff;
  };
  /** getSwitchEvent @0x150a25 -> GetBitSwitch @0x150190. */
  gs.getSwitchEvent = (id) => {
    const { byte, mask } = rop6EventBitLoc(id);
    return (gs.events[byte] & mask) ? 1 : 0;
  };
  /** [p6-AO round 10] GetSwitchChar @0x151c54: i<0/count -> -1
   *  (@0x151c5c/@0x151c64 blt legs); else GetBitSwitch @0x150190 MSB-first
   *  over the heap pool [GS+0x32060]. (597-row SET_14 links chars via
   *  op106; only CharacterMenu reads: xref = @0x1819b2/@0x1857c2.) */
  gs.getSwitchChar = (id) => {
    if (!Number.isInteger(id) || id < 0 || id >= gs.charCount) return -1;
    return (gs.charBits[id >> 3] >> (7 - (id & 7))) & 1;
  };
  /** [p6-AO round 10] SetSwitchChar @0x1516ac: i<0/count -> silent
   *  (@0x1516b6/@0x1516be); else SetBitSwitch @0x1501b8 MSB-first. Called
   *  only from SetSwitchCharProfile @0x151b0c and the server sync @0x151c00
   *  (exactly 2 xrefs). Returns true when the write landed. */
  gs.setSwitchChar = (id, v) => {
    if (!Number.isInteger(id) || id < 0 || id >= gs.charCount) return false;
    const at = id >> 3;
    const mask = 1 << (7 - (id & 7));
    if (v) gs.charBits[at] |= mask;
    else gs.charBits[at] &= ~mask & 0xff;
    return true;
  };
  /** [p6-AO round 10] GetSwitchCharProfile @0x151a74: guards i<0/count ->
   *  -1 (@0x151a7c-88); else Get2BitSwitch @0x15012c MSB-first (rsb#3/lsl#1
   *  @0x150146-4a, same geometry as rop6Challenge2BitLoc) over the heap
   *  pool [GS+0x32064]. */
  gs.getSwitchCharProfile = (id) => {
    if (!Number.isInteger(id) || id < 0 || id >= gs.profileCount) return -1;
    return (gs.charProfile[id >> 2] >> ((3 - (id & 3)) * 2)) & 3;
  };
  /** [p6-AO round 10] SetSwitchCharProfile @0x151aa0 MINUS the char link,
   *  the challenge bumps and the server legs (the vm runs those — the link
   *  needs the SET_14 seam): guard -> 'oob' (@0x151aac-be); cur>0 && a==1
   *  -> 'kept' (@0x151adc-e2, the one-way shape); else Set2BitSwitch
   *  @0x150158 -> 'wrote' (@0x151aee). */
  gs.setSwitchCharProfile = (id, a) => {
    if (!Number.isInteger(id) || id < 0 || id >= gs.profileCount) return 'oob';
    if (a === 1 && gs.getSwitchCharProfile(id) > 0) return 'kept';
    const at = id >> 2;
    const shift = (3 - (id & 3)) * 2;
    gs.charProfile[at] = (gs.charProfile[at] & ~(3 << shift) & 0xff) | ((a & 3) << shift);
    return 'wrote';
  };
  /**
   * [p6-AJ] GameSwitch::GetEpiState @0x152c88: the UNSIGNED guard (`cmp #0xc7;
   * bhi -1` @0x152c8c) answers -1 for out-of-band ids (negative included);
   * else the 2-bit value of the FLSecureVal array @GS+0x32550 (value byte at
   * entry+0x10 @0x150266, MSB-first pair @0x150220-2c).
   */
  gs.getEpiState = (id) => {
    if (!Number.isInteger(id) || id < 0 || id > ROP6_EPI_ID_MAX) return -1;
    const { byte, mask } = rop6EpiBitLoc(id);
    return (gs.epiStates[byte] & mask) >> (6 - 2 * (id & 3));
  };
  gs.getEpiTab = (tab, id) => rop6GetEpiTab(gs, tab, id);
  gs.setEpiTab = (tab, id, value) => rop6SetEpiTab(gs, tab, id, value);
  /**
   * [p6-AJ / PG6-03] GameSwitch::SetEpiState @T 0x1a3c70 (@O 0x152e70):
   * skip when OLD > 1 and VALUE === 2 (`cmp r0,#1; ble; cmp r6,#2; beq` where r6 = value);
   * when VALUE === 3 tail-calls SetEpiTab(1, id, 1) (@T 0x1a3c9e-ae).
   */
  gs.setEpiState = (id, value, _answer = 0) => {
    if (!Number.isInteger(id) || id < 0 || id > ROP6_EPI_ID_MAX) return { refused: `rop6-setepistate-id-${String(id)} (signed bls @0x152e7a would write outside [GS+0x32550])` };
    if (![0, 1, 2, 3].includes(value)) return { refused: `rop6-setepistate-value-${String(value)} (2-bit lane)` };
    const old = gs.getEpiState(id);
    if (old > 1 && value === 2) return { written: false, old };
    const { byte, mask } = rop6EpiBitLoc(id);
    gs.epiStates[byte] = (gs.epiStates[byte] & ~mask) | (value << (6 - 2 * (id & 3)));
    if (value === 3) gs.setEpiTab(1, id, 1);
    return { written: true, old, value };
  };
  /** [PG6-17] SwitchSelectBef/Cur (@T 0x1a2f60..0x1a3150): 500x3 1-bit flags. */
  gs.getSwitchSelectBef = (choiceId, row = null) => rop6ReadSwitchSelectBit(gs.switchSelectBef, choiceId, row);
  gs.setSwitchSelectBef = (choiceId, row, val = 1) => rop6SetSwitchSelectBef(gs, choiceId, row, val);
  gs.getSwitchSelectCur = (choiceId, row = null) => rop6ReadSwitchSelectBit(gs.sideBlock, choiceId, row);
  gs.setSwitchSelectCur = (choiceId, row, val = 1) => rop6SetSwitchSelectCur(gs, choiceId, row, val);
  /** [PG6-28] GameSwitch::GetMenuLock / SetMenuLock (@T 0x1a39f0 / @T 0x1a39d4). */
  gs.getMenuLock = (slot) => rop6GetMenuLock(gs, slot);
  gs.setMenuLock = (slot) => rop6SetMenuLock(gs, slot);
  /** [p6-AJ] GameSwitch::SetCurEpisodeIdx @0x15079c — plain i16 store [GS+6]. */
  gs.setCurEpisodeIdx = (id) => {
    gs.epiNum = Number.isInteger(id) ? ((id << 16) >> 16) : -1;
    return gs.epiNum;
  };
  /** [P6-C08] GameSwitch::SetLastSaveEpiNumAndClear(bool present, int epi, bool clear, int64 ts) @0x1a4224:
   *  epi is always stored (str r2,[GS+0x3425c] @0x1a4234); present: cbz r1 @0x1a4236 keeps 0, else
   *  IsExistContinueFile(sxtb epi) @0x1a423a-0x1a4242 -> 0/1 (@0x1a4246-0x1a424c), strb [+0x34258] @0x1a4262;
   *  clear strb [+0x34260] @0x1a4266; ts stm [+0x34264] @0x1a426a. The store has no file system: `exists(epiByte)`
   *  answers IsExistContinueFile from the caller's envelope. */
  gs.setLastSaveEpiNumAndClear = (present, epi, clear, ts, exists = () => false) => {
    const e = Number(epi) | 0;
    gs.lastSaveInfo = {
      present: present ? (exists((e << 24) >> 24) ? 1 : 0) : 0,
      epi: e,
      clear: (Number(clear) | 0) & 0xff,
      ts: Number.isFinite(ts) ? ts : null,
    };
    return { ...gs.lastSaveInfo };
  };
  /** [P6-C08] GameSwitch::GetLastSaveEpiNumAndClear @0x1a4274: epi ldr @0x1a428a, clear ldrb @0x1a4290, ts ldm
   *  @0x1a4296; the RETURN is present (ldrb [+0x34258] @0x1a429e). */
  gs.getLastSaveEpiNumAndClear = () => ({ ...gs.lastSaveInfo });
}

function rop6InstallCostumeMethods(gs) {
  /** [p6-AO r10p2] GameSwitch::GetCosBuyState(int,char,short) @0x1a2e44:
   *  STUBBED on the theater blob — `movs r0,#2; bx lr` (4 bytes; the dead pool
   *  body below reads 2bit(GS+0x348, ...) via Get2BitSwitch but never runs).
   *  Every read answers 2 (owned) for ANY input — no validation, no OOB leg:
   *  the stub does not touch its arguments. (O: @0x152090 pool read.) The
   *  cosBuy pool + setCosBuyState below stay as the write side (SetCosBuyState
   *  is NOT stubbed; T17 still lands there, unread). */
  gs.getCosBuyState = (char, slot, h) => {
    void char; void slot; void h;
    return 2; // movs r0,#2 @0x1a2e44
  };
  /** [p6-AS step 8] GameSwitch::SetCosBuyState(int,char,short,char) @0x151f54:
   *  h == -1 returns WITHOUT writing (@0x151f54-5e); else idx =
   *  0x190*char + h + (slot ? 0xc8 : 0) (@0x151f62-7e) and Set2BitSwitch
   *  @0x150238 writes b (tail b.w @0x151f80). The T17 response leg drives
   *  it twice (O: r2=0 @0x199880 + bl @0x151f54, r2=1 @0x1998e6 + bl,
   *  both in OnHttpSuccess; T twins in IsResponseIsJson @0x1eb2ad, e.g.
   *  r2=0 @0x1eb748 + bl @0x1eb74a — own re-reads, AV48 C2). OOB is a
   *  silent no-op
   *  (false) — native has no bounds check; the port refuses the write,
   *  never corrupts. Returns true when the write landed. */
  function ensureCosBuyCapacity(count) {
    const need = 100 * count;
    if (gs.cosBuy.length >= need) return;
    const grown = new Uint8Array(need);
    grown.set(gs.cosBuy);
    gs.cosBuy = grown;
  }
  function ensureCosDataCapacity(count) {
    const need = 2 * count;
    if (gs.costume.wear.length < need) {
      const wear = new Int32Array(need);
      wear.set(gs.costume.wear);
      gs.costume.wear = wear;
    }
    if (gs.costume.buy.length < need) {
      const buy = new Int32Array(need).fill(-1);
      buy.set(gs.costume.buy);
      gs.costume.buy = buy;
    }
  }
  gs.setCosBuyState = (char, slot, h, b) => {
    if (!Number.isInteger(char) || !Number.isInteger(slot) || !Number.isInteger(h)) return false;
    if (h === -1) return false; // @0x151f54: the no-op leg (not an error)
    const count = gs.charCount | 0;
    if (char < 0 || char >= count || (slot !== 0 && slot !== 1) || h < 0 || h >= 0xc8) return false;
    ensureCosBuyCapacity(count);
    rop6CosBuy2BitWrite(gs.cosBuy, 0x190 * char + (slot ? 0xc8 : 0) + h, b);
    return true;
  };
  /** [p6-AO r10p2] GameSwitch::GetCosData(int,char,char) @0x1a2c40, story-mode
   *  O-leg: third==0 -> wear[char*2+slot] RAW from [GS+0x340] (@0x1a2ca8, no
   *  remap); third==1 -> data[char*2+slot] from [GS+0x344] with -1 falling back
   *  to wear (@0x1a2ca0-08). The theater fork (flag NULL in story mode: BSS-zero
   *  + no guest writer to GOT 0x9ef690 anywhere in 13,208 functions + no direct
   *  VA materialization) takes the O-leg via cbz @0x1a2c6a. OOB answers -1.
   *  T246's gate uses third==0 only. Never throws. */
  gs.getCosData = (char, slot, third) => {
    if (!Number.isInteger(char) || !Number.isInteger(slot)) return -1;
    if (char < 0 || char >= (gs.charCount | 0) || (slot !== 0 && slot !== 1)) return -1;
    const idx = slot + char * 2; // @0x1a2c48-5c
    const wearVal = idx < gs.costume.wear.length ? (gs.costume.wear[idx] | 0) : 0;
    if (third === 0) return wearVal; // @0x1a2ca8
    if (third === 1) {
      const d = idx < gs.costume.buy.length ? (gs.costume.buy[idx] | 0) : -1;
      return d === -1 ? wearVal : d; // @0x1a2ca0-08 fallback
    }
    return 0; // @0x1a2cae: mov r0, r2 (r2 === 0 when third !== 0 && third !== 1)
  };
  /** [p6-AO r10p2] GameSwitch::GetRealCosDataForNetwork(int,char,char) @0x1a2cbc:
   *  third==0 -> wear[idx] from [GS+0x340]; third==1 -> data[idx] from [GS+0x344];
   *  any other third -> 0 (@0x1a2cf2: mov r0, r4 where r4 === 0); OOB -> -1
   *  (@0x1a2d02). T248 stages h/b with third==1. The "ForNetwork" name is a
   *  label trap (round-5 rule 3): the store is local. Never throws. */
  gs.getRealCosDataForNetwork = (char, slot, third) => {
    if (!Number.isInteger(char) || !Number.isInteger(slot)) return -1;
    if (char < 0 || char >= (gs.charCount | 0) || (slot !== 0 && slot !== 1)) return -1;
    const idx = slot + char * 2; // @0x1a2ce2
    if (third === 0) return idx < gs.costume.wear.length ? (gs.costume.wear[idx] | 0) : 0; // @0x1a2ce8-ee
    if (third === 1) return idx < gs.costume.buy.length ? (gs.costume.buy[idx] | 0) : -1; // @0x1a2cf8-00
    return 0; // @0x1a2cf2: mov r0, r4 (r4 === 0 when third !== 0 && third !== 1)
  };
  /** [p6-AO r10p2] GameSwitch::SetCosData(int,char,char,int) @0x1a2e60, story
   *  O-leg: char/slot -1 -> no-op (@0x1a2ea8-c2); value < (flag==0 ? 0 : -1) ->
   *  no-op (@0x1a2ec4-d0); flag==0 requires GetCosBuyState(char,slot,sxth(value))
   *  > 1 (@0x1a2ed4-e2 — the always-2 stub passes) then writes wear[idx]; flag==1
   *  writes data[idx] (@0x1a2efe-02 via the @0x1a2e9c store); flag 2 or >2/<0 ->
   *  no-op (@0x1a2ef4-fc). OOB (native would corrupt the heap) is a silent no-op
   *  (false). Returns true when the write landed. Never throws. */
  gs.setCosData = (char, slot, value, flag) => {
    if (!Number.isInteger(char) || !Number.isInteger(slot) || !Number.isInteger(value) || !Number.isInteger(flag)) return false;
    if (char === -1 || slot === -1) return false; // @0x1a2ea8-c2
    const count = gs.charCount | 0;
    if (char < 0 || char >= count || (slot !== 0 && slot !== 1)) return false;
    if (value < (flag === 0 ? 0 : -1)) return false; // @0x1a2ec4-d0 (ite eq)
    ensureCosDataCapacity(count);
    if (flag === 0) {
      if (gs.getCosBuyState(char, slot, ((value << 16) >> 16)) <= 1) return false; // @0x1a2ed4-e2 (stubbed: passes)
      gs.costume.wear[slot + char * 2] = value | 0; // @0x1a2ee4-ec
      return true;
    }
    if (flag === 1) {
      gs.costume.buy[slot + char * 2] = value | 0; // @0x1a2efe-02
      return true;
    }
    return false; // flag 2: bne @0x1a2efc; flag >2/<0: bhi @0x1a2ef8
  };
  /** [m2-p6-core-vm-save-timer] GameSwitch::ReturnScriptCosData @T 0x1a2f0c:
   *  exactly two SetCosData legs — (char, 0, -1, flag/stk 1) then
   *  (char, 1, -1, 1) — clearing the script costume BUY slots back to -1
   *  (wear untouched). Reading GetRealCosDataForNetwork(char,slot,1) after
   *  it therefore answers -1/-1 for an in-range char (the op248 staging).
   *  Returns true when either write landed (native is void). */
  gs.returnScriptCosData = (char) => {
    if (!Number.isInteger(char)) return false;
    const a = gs.setCosData(char, 0, -1, 1); // @0x1a2f1e bl SetCosData
    const b = gs.setCosData(char, 1, -1, 1); // @0x1a2f2e bl SetCosData
    return a || b;
  };
}

function rop6InstallGoalExtraMethods(gs) {
  /** [p6-AO] GameSwitch::GetBigGoalIdxByEpiNum @0x1507d8 — the UNSIGNED
   *  `cmp #0xc7; itet ls` guard answers -1 outside [0,0xc7] (negative ids
   *  included — the itet else leg skips the load); in-band the load is
   *  `ldr r0,[r0 + 4*epi, #0xc]` = the i32 at GS+0xc + 4*epi. Never throws. */
  gs.getBigGoalIdxByEpiNum = (epi) => {
    if (!Number.isInteger(epi) || epi < 0 || epi > 0xc7) return -1; // @0x1507da-@0x1507e0
    return gs.bigGoal[epi] | 0; // @0x1507e4
  };
  /** [p6-AS] GameSwitch::GetGoalState @0x1523e0 — the 2-bit @0x31374 pool via
   *  Get2BitSwitch @0x15012c. Guards: idx<0 -> -1 (`blt` @0x1523e8),
   *  idx >= GetXlsCount(0x10) -> -1 (`blt` @0x1523fa). Never throws. */
  gs.getGoalState = (idx) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) return -1;
    return rop6Goal2BitRead(gs.goalStates, idx); // tail b.w @0x152414
  };
  /** [p6-AS] GameSwitch::GetClearGoalState @0x152458 (H-AX1) — the 2-bit
   *  @0x31663 clear pool via Get2BitSwitch @0x15012c. Guards: idx<0 -> -1
   *  (`blt` @0x152460), idx >= GetXlsCount(0x10) -> -1 (`blt` @0x152472).
   *  Read-only: no auto-win. Never throws. */
  gs.getClearGoalState = (idx) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) return -1;
    return rop6Goal2BitRead(gs.clearGoals, idx); // tail b.w @0x15248c
  };
  /** [p6-AS] GameSwitch::SetClearGoalState @0x15241c — the @0x31663 pool via
   *  Set2BitSwitch @0x150158 (tail b.w @0x152450). Guards are SILENT
   *  no-ops (idx<0 @0x152426 / idx>=count @0x152438 fall to the pop @0x15243a).
   *  Returns true when the write landed. */
  gs.setClearGoalState = (idx, value) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) return false;
    rop6Goal2BitWrite(gs.clearGoals, idx, value);
    return true;
  };
  /** [m2-p6-core-vm-save-timer] GameSwitch::GetShowGoal @T 0x1a33d0: guard
   *  idx<0, idx>=GetXlsCount(0x10) (278) -> -1 (@0x1a33d8 blt / @0x1a33ea blt);
   *  else GetBitSwitch(GS+0x31200, idx) MSB-first (@T 0x1a3402 tail). */
  gs.getShowGoal = (idx) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) return -1;
    return rop6Read1Bit(gs.showGoal, idx);
  };
  /** [m2-p6-core-vm-save-timer] GameSwitch::SetShowGoal @T 0x1a3398: the same
   *  guards (silent no-op out of range, @0x1a33a0/@0x1a33b2); the native body
   *  takes NO value (SetBitSwitch(...,1) @0x1a33c2 tail) — the port's optional
   *  `val` (default 1) only mirrors that one-way shape for callers that clear.
   *  Returns true when the write landed. */
  gs.setShowGoal = (idx, val = 1) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) return false;
    rop6Write1Bit(gs.showGoal, idx, val ? 1 : 0);
    return true;
  };
}

function rop6InstallObjSwitchMethods(gs) {
  /** [m2-p6-core-vm-save-timer] the current MapSet record ([GS+0x34278]):
   *  the live pointer only while it still sits in the vector (a D load or a
   *  release nulls it — see loadRoP6DData / the init legs below). */
  function curMapRecordOrNull() {
    return gs.curMapRecord && gs.mapRecords.includes(gs.curMapRecord) ? gs.curMapRecord : null;
  }
  /** Materialise the default (-1) record on the first object-switch WRITE.
   *  Native setters no-op while [GS+0x34278] is null (the cbz legs @T
   *  0x1a45d4/@T 0x1a460c) and rely on SetCurMap to have wired a record; the
   *  port's sessions reach op122-126 without a host SetCurMap call, so the
   *  first write creates the record SetCurMap(-1) would have (find-or-create
   *  in the vector, spans zeroed like a fresh MapSet save lane). Getters
   *  never mint: fresh/null answers 0, the native null-cursor leg. */
  function ensureCurMapRecord() {
    let rec = curMapRecordOrNull();
    if (!rec) {
      rec = makeRoP6MapRecord(-1);
      gs.mapRecords.push(rec);
      gs.curMapRecord = rec;
    }
    return rec;
  }
  /** [m2-p6-core-vm-save-timer] GameSwitch::SetCurMap @T 0x1a4d5c: find the
   *  record whose id (@+0x258) equals mapId and point [GS+0x34278] at it; on
   *  a miss allocate a fresh MapSet, push it, store the id (@0x1a4dc4).
   *  Returns the record (null for a non-integer id — never throws). */
  gs.setCurMap = (mapId) => {
    if (!Number.isInteger(mapId)) return null;
    let rec = gs.mapRecords.find((r) => r.id === mapId);
    if (!rec) {
      rec = makeRoP6MapRecord(mapId);
      gs.mapRecords.push(rec);
    }
    gs.curMapRecord = rec;
    return rec;
  };
  const objUidOk = (uid) => Number.isInteger(uid) && uid >= 0 && uid <= ROP6_OBJ_UID_MAX;
  /** Byte at span[uid] of the current record, or -1 when there is no usable
   *  record/uid (the port refuses the native overrun into neighbour spans). */
  function objSpanByte(rec, spanIdx, uid) {
    if (!rec || !objUidOk(uid)) return -1;
    const span = rec.spans && rec.spans[spanIdx];
    return span && uid < span.length ? span[uid] : -1;
  }
  /** GameSwitch::SetSwitchObjMotion @T 0x1a4600 -> Set4BitSwitch @T 0x1a0e38
   *  (pool = cur+uid+0xc8, ident 0): the TOP nibble of span2[uid] = val&0xf
   *  (the native store truncates via strb; masking is identity on nibbles). */
  gs.setSwitchObjMotion = (uid, val) => {
    if (!objUidOk(uid) || !Number.isInteger(val)) return false;
    const span = ensureCurMapRecord().spans[2];
    if (uid >= span.length) return false;
    span[uid] = (span[uid] & 0x0f) | ((val & 0xf) << 4);
    return true;
  };
  /** GameSwitch::GetSwitchObjMotion @T 0x1a4620 -> Get4BitSwitch @T 0x1a0e10
   *  ident 0. Null current record -> 0 (the @0x1a4634 leg). */
  gs.getSwitchObjMotion = (uid) => {
    const b = objSpanByte(curMapRecordOrNull(), 2, uid);
    return b < 0 ? 0 : (b >> 4) & 0xf;
  };
  /** GameSwitch::SetSwitchObjDoorOpen @T 0x1a45c8 -> Set2BitSwitch @T 0x1a0e94
   *  (pool = cur+uid+0x64, ident 0): the TOP pair of span1[uid] = val&3. */
  gs.setSwitchObjDoorOpen = (uid, val) => {
    if (!objUidOk(uid) || !Number.isInteger(val)) return false;
    const span = ensureCurMapRecord().spans[1];
    if (uid >= span.length) return false;
    span[uid] = (span[uid] & 0x3f) | ((val & 3) << 6);
    return true;
  };
  /** GameSwitch::GetSwitchObjDoorOpen @T 0x1a45e8 -> Get2BitSwitch @T 0x1a0e68
   *  ident 0. Null current record -> 0 (the @0x1a45fc leg). */
  gs.getSwitchObjDoorOpen = (uid) => {
    const b = objSpanByte(curMapRecordOrNull(), 1, uid);
    return b < 0 ? 0 : (b >> 6) & 3;
  };
  /** The span0 bit setter behind op123's inline leg and SetSwitchObjOnAndMotion's
   *  flag leg: SetBitSwitch(cur+uid, ident, val) @T 0x1a0ef4 sets iff val===1,
   *  else clears (cmp #1 @0x1a0f02). ident 0 = show bit (op123 clears it
   *  @T 0x19b83c-40); the AutoSetObjectShowMotion reader @T 0x1a4660 reads it. */
  function setObjSpanBit(uid, ident, val) {
    if (!objUidOk(uid)) return false;
    const span = ensureCurMapRecord().spans[0];
    if (uid >= span.length) return false;
    const mask = 1 << (7 - ident);
    if (val === 1) span[uid] |= mask;
    else span[uid] &= ~mask & 0xff;
    return true;
  }
  /** [m2-p6-core-vm-save-timer] op123's inline SetBitSwitch(cur+uid, 0, val)
   *  @T 0x19b838-40 (ident 0, the show bit) as a named GameSwitch write. */
  gs.setObjShowBit = (uid, val) => setObjSpanBit(uid, 0, val);
  /** The span0 show bit (ident 0) AutoSetObjectShowMotion reads @T 0x1a4660. */
  gs.getObjShowBit = (uid) => getObjSpanBit(uid, 0);
  /** The span0 bit at `ident` (MSB-first), or 0 with no current record. */
  function getObjSpanBit(uid, ident) {
    const b = objSpanByte(curMapRecordOrNull(), 0, uid);
    return b < 0 ? 0 : (b >> (7 - ident)) & 1;
  }
  /** [m2-p6-core-vm-save-timer] the object ON bit: GetBitSwitch(cur+uid, 2)
   *  @T 0x1a0ecc (the bit SetSwitchObjOnAndMotion's on-leg stores @0x198244). */
  gs.getObjOnBit = (uid) => getObjSpanBit(uid, 2);
  /** [m2-p6-core-vm-save-timer] GameSwitch::SetSwitchObjOnAndMotion @T 0x198218
   *  (uid, motion, on, flag): flag!=0 first sets span0 bit0=1 (@0x19825a-60),
   *  then SetSwitchObjMotion(uid, motion) (@0x198234/@0x19826a), then span0
   *  bit2 = on (SetBitSwitch value==1 sets else clears, @0x19823e-4a tail on
   *  BOTH arms). op122 reaches it with flag 0, op124 with flag 1 (stage-2
   *  @T 0x19b886/@T 0x19b7f8). Returns true when the uid was in span range. */
  gs.setSwitchObjOnAndMotion = (uid, motion, on, flag) => {
    if (!objUidOk(uid) || !Number.isInteger(motion)) return false;
    if (flag) setObjSpanBit(uid, 0, 1); // @0x198228 cbnz leg
    if (!gs.setSwitchObjMotion(uid, motion)) return false;
    return setObjSpanBit(uid, 2, on);
  };
  /** [p6-AS step 6] H-CB1: GameSwitch::GetSwitchSummary @0x152698 — the 1-bit
   *  @GS+0x32966 pool (63 B, MSB-first) via GetBitSwitch @0x150190. Guards:
   *  idx<0 -> -1, idx>=count -> -1 (count = GetXlsCount(18) = 222 shipped,
   *  host-supplied; missing count = pool-capacity guard 504). Never throws.
   */
  gs.getSwitchSummary = (idx, count = ROP6_SUMMARY_POOL_BITS) => {
    if (!Number.isInteger(idx) || idx < 0 || idx >= count) return -1;
    return (gs.summaryBits[idx >> 3] >> (7 - (idx & 7))) & 1;
  };
  /** [p6-AS step 6] H-CB1: GameSwitch::SetSwitchSummary @0x1526d4 (op200 calls
   *  (idx,1,0) @0x14b2c6-ee — the ONLY caller; own re-reads). The b==1 leg is
   *  FIRST-ONLY (already set -> return @0x152738-3a, no rewrite); on a fresh
   *  set the max-episode word raises via SetMaxEpisodeIdxForSummary(epi)
   *  @0x1507b4 with epi = s16 SET_18 row+0 (`ldrsh [row]` @0x152758; the
   *  hunk's +0x44 is native-xls relative — the port's rows have no header,
   *  u16@+0 = episode per summary.js:193). set18 = the host SET_18 sheet
   *  ({count, rows}) or null (unguarded write, no maxEpi — synthetic
   *  sessions only). Server send @0x14ff94 skipped (offline). Returns the bit
   *  (port extension for the unlock wire; native is void).
   */
  gs.setSwitchSummary = (idx, set18 = null) => {
    const count = set18 && Number.isInteger(set18.count) ? set18.count : ROP6_SUMMARY_POOL_BITS;
    if (!Number.isInteger(idx) || idx < 0 || idx >= count) return 0;
    if (gs.getSwitchSummary(idx, count) !== 0) return 1; // first-only @0x152738-3a
    gs.summaryBits[idx >> 3] |= 1 << (7 - (idx & 7)); // SetBitSwitch @0x1501b8
    if (set18 && set18.rows) {
      const dv = new DataView(set18.rows.buffer, set18.rows.byteOffset, set18.rows.byteLength);
      const epi = dv.getInt16(idx * 16, true); // ldrsh [row] @0x152758
      if (epi > gs.summaryMaxEpi) gs.summaryMaxEpi = epi; // @0x1507b4
    }
    return 1;
  };
  /** [p6-AS step 6] H-CC2: GameSwitch::GetSwitchExtra @0x150ad8 — the 2-bit
   *  pools @GS+0x31c0a+51*kind (3 x 51 B, MSB-first @0x15012c; own re-read)
   *  via rop6Goal2BitRead (extra ids max 102 < ROP6_GOAL_ROWS, so the shared
   *  Loc never fails — verified against shipped SET_20/21/22 counts
   *  103/30/30). Guards: kind>2 / id<0 / id>=counts[kind] -> -1. counts =
   *  host per-kind counts or null (pool-capacity guard 204). Never throws.
   */
  gs.getSwitchExtra = (kind, id, counts = null) => {
    if (!Number.isInteger(kind) || kind < 0 || kind >= ROP6_EXTRA_KINDS) return -1;
    const cap = counts && Number.isInteger(counts[kind]) ? counts[kind] : ROP6_EXTRA_POOL_BITS;
    if (!Number.isInteger(id) || id < 0 || id >= cap) return -1;
    return rop6Goal2BitRead(gs.extra[kind], id);
  };
  /** [p6-AS step 6] H-CC2 (+H-BE4 kind fix at the vm call site):
   *  GameSwitch::SetSwitchExtra @0x1513e0 (op111 kind 1 @0x14abc6 / op112
   *  kind 2 @0x14ab9e / op198 kind 0 @0x14b2f2, all value 1 — own re-reads).
   *  Write rule, re-derived @0x15143a-52: skip iff current>0 AND value<=1
   *  (value-1 sets are first-only; the release write v=2 always lands).
   *  Guards silent (id<0 / id>=count / kind>2 @0x1513f6-410). The
   *  challenge-counter feeds (T @0x1a21bc-da: only the FIRST acquisition —
   *  value>0 while cur==0 — bumps AddChallengeCnt(21,1) then (23,1), plus
   *  (9,1) FIRST on kind 0 when the SET_20 row's s16@+2 is 0 (@0x1a2204-14;
   *  the port carries no SET_20 rows on this lane, so the field reads 0 —
   *  the oracle's zeroed-rows state — and kind 0 always takes the 9 bump);
   *  the sb stack bool (@0x1a21bc) gates the whole tail and no port caller
   *  sets it. Repeat sets (cur>0, incl. the v=2 release) never re-bump.
   *  Returns true when the write landed.
   */
  gs.setSwitchExtra = (kind, id, value, counts = null) => {
    if (!Number.isInteger(kind) || kind < 0 || kind >= ROP6_EXTRA_KINDS) return false;
    const cap = counts && Number.isInteger(counts[kind]) ? counts[kind] : ROP6_EXTRA_POOL_BITS;
    if (!Number.isInteger(id) || id < 0 || id >= cap) return false;
    if (![0, 1, 2, 3].includes(value)) return false;
    const cur = rop6Goal2BitRead(gs.extra[kind], id);
    if (cur > 0 && value <= 1) return false; // @0x15143a-52 skip leg (T @0x1a2198-a6)
    rop6Goal2BitWrite(gs.extra[kind], id, value); // @0x151460 (T @0x1a21b4)
    if (value > 0 && cur === 0) {
      if (kind === 0) gs.addChallengeCnt(9, 1, null); // @T 0x1a220c-14 (row+2==0 leg)
      gs.addChallengeCnt(21, 1, null); // @T 0x1a221a-1e
      gs.addChallengeCnt(23, 1, null); // @T 0x1a2224-2e tail
    }
    return true;
  };
}

function rop6InstallHintMethods(gs) {
  /** [p6-AS step 6] H-CC2: SetChallengeNewRead(id,v) @0x150f78 (tbb @0x16a248
   *  release write v=2) — the newread leg (base 0x386) of the challenge pool.
   *  Guards: id outside 0..98 -> false (SET_19 rows). Returns true on write.
   */
  gs.setChallengeNewread = (id, value) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return false;
    if (![0, 1, 2, 3].includes(value)) return false;
    rop6Challenge2BitWrite(gs.challenge, 0x386, id, value);
    return true;
  };
  /** [p6-AS step 6] H-CC2: InitChallenge @0x151032 newread seed — newread =
   *  SET_19 s8 row+0x14 (25 ones shipped). set19 = { count, s8at } (host).
   *  Fresh-save only (boot calls once at creation, never on resume).
   *  Returns the seeded count.
   */
  gs.seedChallengeNewread = (set19) => {
    if (!set19 || !Number.isInteger(set19.count) || typeof set19.s8at !== 'function') return 0;
    const n = Math.min(set19.count, ROP6_CHALLENGE_ROWS);
    let seeded = 0;
    for (let r = 0; r < n; r += 1) {
      if (set19.s8at(r) === 1) { rop6Challenge2BitWrite(gs.challenge, 0x386, r, 1); seeded += 1; }
    }
    return seeded;
  };
  /** [p6-AS step 6] H-CD1 (re-derived from the symbol-verified bodies —
   *  the @0x150f0e/@0x150ba8 s16-reader shapes an earlier draft carried are
   *  NOT these symbols): hint positions resolve INDIRECTLY — block1952 (100
   *  s16 @GS+0x31952, fresh -1) lists hint ids; GetHintCnt() @0x152494
   *  counts non--1 words; states are 2-bit @0x1a1a (GetHintStateByGetIdx
   *  @0x1524b0 tails Get2BitSwitch @0x15012c; SetHintState @0x152968 tails
   *  Set2BitSwitch @0x150158); new/show flags are BITS @0x1ab1 MSB-first
   *  (GetHintNewByGetIdx @0x15253d tails GetBitSwitch @0x150190; SetHintShow
   *  @0x152b0c sets, SetHintRead @0x1524f4 clears). Small goals are s16[7]
   *  @GS+0x31b00 (tailBlock; AddSmallGoal @0x152928 appends, GetSmallGoalCnt
   *  @0x152580 counts non--1) — the @0x1a1a pool is 2-bit STATES, never s16
   *  slots (reading it as s16 words poisons the mission screen).
   */
  gs.getHintCntAll = () => {
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    let n = 0;
    for (let k = 0; k < 100; k += 1) if (dv.getInt16(k * 2, true) !== -1) n += 1; // @0x1524a0-ac
    return n;
  };
  /** [p6-AS step 6] H-CD1: GetHintCnt() @0x152494 — the canonical counter
   *  (r2 = GS+0x31952 @0x152494-9a, 100 ldrsh @0x1524a0, non--1 counted
   *  @0x1524a4-a8). getHintCntAll is the same body (kept as alias).
   */
  gs.getHintCnt = () => gs.getHintCntAll();
  gs.hintIdAt = (gi) => new DataView(gs.block1952.buffer, gs.block1952.byteOffset + gi * 2, 2).getInt16(0, true);
  /** [p6-AS step 6] H-CD1: GetSmallGoalCnt() @0x152580 — counts non--1 s16
   *  in the 7 words @GS+0x31b00 (r3 = GS+0x31afe @0x152580-88, 7 ldrsh
   *  [r3,#2]! @0x152590-92, non--1 counted @0x15259a-9e).
   */
  gs.getSmallGoalCnt = () => {
    const dv = new DataView(gs.tailBlock.buffer, gs.tailBlock.byteOffset, gs.tailBlock.byteLength);
    let n = 0;
    for (let k = 0; k < 7; k += 1) if (dv.getInt16(k * 2, true) !== -1) n += 1;
    return n;
  };
  /** [p6-AS step 6] H-CD1: the 7 small-goal s16 slots @GS+0x31b00
   *  (mission.js:253 contract — positional, fresh -1).
   */
  gs.smallGoalSlots = () => {
    const dv = new DataView(gs.tailBlock.buffer, gs.tailBlock.byteOffset, gs.tailBlock.byteLength);
    return Array.from({ length: 7 }, (_, k) => dv.getInt16(k * 2, true));
  };
  /** [p6-AS step 6] H-CD1 (corrected): hint state by GetIdx —
   *  GetHintStateByGetIdx @0x1524b0: guard (gi<0 / gi>=total / id==-1 -> -1),
   *  else 2-bit @0x1a1a[id] via Get2BitSwitch @0x15012c (tail @0x1524e8).
   */
  gs.getHintStateByGetIdx = (gi) => {
    if (!Number.isInteger(gi) || gi < 0 || gi >= gs.getHintCntAll()) return -1;
    const id = gs.hintIdAt(gi);
    if (id < 0 || id >= 604) return -1;
    return rop6Mission2BitRead(gs.block1a1a, id);
  };
  /** [p6-AS step 6] H-CD1 (corrected): hint new-flag by GetIdx —
   *  GetHintNewByGetIdx @0x15253d: same guard/id legs, else BIT @0x1ab1[id]
   *  MSB-first via GetBitSwitch @0x150190 (tail @0x152574).
   */
  gs.getHintNewByGetIdx = (gi) => {
    if (!Number.isInteger(gi) || gi < 0 || gi >= gs.getHintCntAll()) return -1;
    const id = gs.hintIdAt(gi);
    if (id === -1 || id < 0 || id >= 608) return -1;
    return (gs.block1ab1[id >> 3] >> (7 - (id & 7))) & 1;
  };
  /** [p6-AS step 6] H-CD1: the 100 hint s16 slots @GS+0x31952
   *  (mission.js:254 contract — positional, fresh -1; states/new read by
   *  GETIDX through getHintStateByGetIdx/getHintNewByGetIdx).
   */
  gs.hintSlots = () => {
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    return Array.from({ length: 100 }, (_, k) => dv.getInt16(k * 2, true));
  };
  /** [p6-AS step 6] H-CD1 (corrected): SetHintState(id, v) @0x152968 — 2-bit
   *  write @0x1a1a[id] via Set2BitSwitch @0x150158 (value sxtb, masked &3).
   */
  gs.setHintState = (id, v) => {
    if (!Number.isInteger(id) || id < 0 || id >= 604) return false;
    rop6Mission2BitWrite(gs.block1a1a, id, v);
    return true;
  };
  /** [p6-AS step 6] H-CD1: AddSmallGoal(idx) @0x152928 — append idx to the
   *  tailBlock s16 list (GS+0x31b00, 7 slots): dup-scan (slot 0, then 1..6),
   *  first--1 wins, full list wraps to slot 0 (@0x152954). (The hunk's
   *  (sl,v) s16-store shape does not match this body and is not implemented;
   *  the s16 @0x1a1a pool keeps its readers + the port-side seeder below.)
   */
  gs.isThisEpisodeNum = (epi, callOpts = null) => rop6IsThisEpisodeNum(epi, callOpts ?? { patchPolicy: gs.patchPolicy });
  gs.addSmallGoalIdx = (idx, callOpts = null) => {
    const dv = new DataView(gs.tailBlock.buffer, gs.tailBlock.byteOffset, gs.tailBlock.byteLength);
    if (dv.getInt16(0, true) === idx) return 0;
    if (dv.getInt16(0, true) === -1) { dv.setInt16(0, idx, true); return 0; }
    for (let s = 1; s < 7; s += 1) {
      const cur = dv.getInt16(s * 2, true);
      if (cur === idx) return s;
      if (cur === -1) { dv.setInt16(s * 2, idx, true); return s; }
    }
    const pol = resolveSavePolicy(callOpts) ?? gs.patchPolicy;
    if (applyRoP6Patch(pol, 'ROP6-B09', 'save.addSmallGoalFull', { idx })) return -1;
    dv.setInt16(0, idx, true); // full: wrap to slot 0 @0x152954
    return 0;
  };
  /** [p6-AS step 6] H-CD1: AddSmallGoal(idx) @0x152928 alias — the
   *  tailBlock append above (an (sl,v) s16-store shape an earlier draft
   *  carried wrote the 2-bit @0x1a1a pool as words and is withdrawn).
   */
  gs.addSmallGoal = (idx) => gs.addSmallGoalIdx(idx);
}

function rop6InstallHintWriteMethods(gs) {
  /** [p6-AS step 6] H-CD1 (corrected): AddHint(idx, xls) @0x1529d0 — for each
   *  SET_17 row with link==idx (s16 row+2, stride 8) not already listed:
   *  append the ROW to block1952 (first--1 slot) and, when its 2-bit state
   *  is <= 1, SetHintState(row, 1). xls = { count, linkAt } (host SET_17) or
   *  null (no-op — synthetic sessions). Full list (no--1): no-op (the native
   *  [sp+4]-uninit leg is unobservable-in-practice; the port fails safe).
   *  Returns the appended rows.
   */
  gs.addHint = (idx, xls = null) => {
    if (!xls || !Number.isInteger(xls.count) || typeof xls.linkAt !== 'function') return [];
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    const listed = new Set();
    for (let k = 0; k < 100; k += 1) listed.add(dv.getInt16(k * 2, true));
    const appended = [];
    for (let r = 0; r < xls.count; r += 1) {
      if (xls.linkAt(r) !== idx || listed.has(r)) continue;
      let pos = -1;
      for (let k = 0; k < 100; k += 1) {
        if (dv.getInt16(k * 2, true) === -1) { pos = k; break; }
      }
      if (pos === -1) break; // full: fail safe (native reads uninit stack)
      dv.setInt16(pos * 2, r, true);
      listed.add(r);
      if (rop6Mission2BitRead(gs.block1a1a, r) <= 1) gs.setHintState(r, 1); // @0x152ade-e8
      appended.push(r);
    }
    return appended;
  };
  /** [p6-AS step 6] H-CD1: SetHintClear(goalIdx, xls) @0x152980 — for
   *  each block1952 entry whose SET_17 link == goalIdx: SetHintState(entry,
   *  3) (r1 still holds the SLOTTED ROW @0x1529aa-9c0 — an earlier draft
   *  wrote the goal idx's slot and is fixed). xls = { count, linkAt } or
   *  null (no-op). Returns the matched entries.
   */
  gs.setHintClear = (goalIdx, xls = null) => {
    if (!xls || !Number.isInteger(xls.count) || typeof xls.linkAt !== 'function') return [];
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    const matched = [];
    const total = gs.getHintCntAll();
    for (let k = 0; k < total; k += 1) {
      const entry = dv.getInt16(k * 2, true);
      if (entry < 0 || entry >= xls.count) continue;
      if (xls.linkAt(entry) !== goalIdx) continue;
      gs.setHintState(entry, 3); // @0x1529bc-c0 (r1 = the slotted row, not the goal idx)
      matched.push(entry);
    }
    return matched;
  };
  /** [p6-AS step 6] H-CD1 (corrected): SetHintShow(hintId) @0x152b0c (op224's
   *  callee — the ONLY caller per opcodes) — scan block1952 for hintId; for
   *  matches with 2-bit state <= 1: SetHintState(hintId, 2), set BIT @0x1ab1
   *  [hintId] MSB-first, AddExtraPop(mgr, 2, hintId, 0..) @0x18fd10 (the
   *  KIND-2 notice — server/popup-lane call unmodelled, surfaced as data for
   *  H-CD4). OOB hintId: silent [] (native reads garbage; the port invents
   *  nothing). Returns the shown rows.
   */
  gs.setHintShow = (hintId) => {
    if (!Number.isInteger(hintId) || hintId < 0 || hintId >= 604) return [];
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    const shown = [];
    const total = gs.getHintCntAll();
    for (let k = 0; k < total; k += 1) {
      if (dv.getInt16(k * 2, true) !== hintId) continue;
      if (rop6Mission2BitRead(gs.block1a1a, hintId) > 1) continue; // @0x152b56 gate
      gs.setHintState(hintId, 2); // @0x152968
      gs.block1ab1[hintId >> 3] |= 1 << (7 - (hintId & 7)); // SetBitSwitch @0x1501b8
      shown.push({ hintId }); // AddExtraPop kind 2 @0x18fd10
    }
    return shown;
  };
  /** [p6-AS step 6] F-LOOP1: the goal-index register — s16 @GS+0x31afe
   *  (tailSlot; op221 reads it @0x14a6d2, -1 = advance @0x14a6de).
   */
  gs.getGoalIdx = () => gs.tailSlot | 0;
  /** [p6-AS step 6] H-CD2: SetHintReadByGetIdx(arg) @0x1524f4 — scan block1952
   *  for entries == arg (value-match, like SetHintShow — the "GetIdx" name
   *  notwithstanding); clear BIT @0x1ab1[arg] MSB-first (r3=0 @0x152506-0a).
   *  OOB arg: silent 0 (native reads garbage; the port invents nothing).
   *  Returns the matched count.
   */
  gs.setHintReadByGetIdx = (arg) => {
    if (!Number.isInteger(arg) || arg < 0 || arg >= 608) return 0;
    const dv = new DataView(gs.block1952.buffer, gs.block1952.byteOffset, gs.block1952.byteLength);
    let matched = 0;
    const total = gs.getHintCntAll();
    if (total <= 0) return 0; // @0x1524fa ble
    for (let k = 0; k < total; k += 1) {
      if (dv.getInt16(k * 2, true) !== arg) continue;
      gs.block1ab1[arg >> 3] &= ~(1 << (7 - (arg & 7)));
      matched += 1;
    }
    return matched;
  };
}

function rop6InstallInitMethods(gs) {
  /** [p6-AO] GameSwitch::InitCurBigGoal(bool) @0x152880 — see the export's
   *  proof block for every leg. The port mirrors the D-lane clears verbatim
   *  (they are the same fields saveRoP6DData copies, so the writes persist
   *  through the normal D save); the [GS+0xc + 4*[GS+6]] store is the ONE
   *  leg the port refuses when [GS+6] < 0 (footgun @0x1528be ldrsh → the
   *  engine indexes four bytes BELOW the array). */
  gs.initCurBigGoal = (enable = false) => {
    if (enable) {
      gs.block1a1a.fill(0); // memset GS+0x31a1a, 0, 0x97 @0x152886-@0x152894
      gs.block1ab1.fill(0); // memset GS+0x31ab1, 0, 0x4c  @0x152898-@0x1528a6
    }
    gs.tailSlot = -1; // strh -1 @GS+0x31afe @0x1528ae-@0x1528ba
    gs.tailBlock.fill(0xff); // memset GS+0x31b00, 0xff, 0xe @0x1528bc-@0x1528d2 (blx memset @0x1528d2)
    gs.block1952.fill(0xff); // [p6-AS] memset GS+0x31952, 0xff, 0xc8 — the TAIL leg @0x1528d6-@0x1528e8 (veneer @0x502cb0 -> memset @0x10e1b8), unconditional, runs even when enable is 0
    const epi = gs.epiNum | 0; // ldrsh [r4,#6] @0x1528be
    if (epi < 0 || epi >= ROP6_BIGGOAL_WORDS) {
      return { cleared: true, epi, refused: `rop6-initcurbigoal-epi-${epi} (the engine's add.lsl#2 indexes outside [GS+0xc,0x32c) for epi<0 — @0x1528cc; the port REFUSES the footgun, named)` };
    }
    gs.bigGoal[epi] = -1; // str r5(-1),[r3,#0xc] @0x1528d0
    return { cleared: true, epi };
  };
  /** [P6-C02] GameSwitch::InitSaveDGameData @0x1a4354 (THEATER; InitDData @0x1efe1a): every D-lane field back
   *  to its init value, in the native order. The EventTalent byte (+5) is the D payload's last byte. */
  gs.initSaveDGameData = () => {
    gs.headSlot = -1; // strh.w -1,[GS+0x330] @0x1a436a
    gs.headSeq = -1; // str.w -1,[GS+0x334] @0x1a4372
    gs.events.fill(0); // memset(GS+0x32070, 0, 0x4e3) @0x1a4376
    gs.sideBlock.fill(0); // memset(GS+0x31088, 0, 0xbc) @0x1a4388
    gs.flags68.fill(0xff); // memset(GS+0x3206c, 0xff, 2) @0x1a4394
    gs.flags6a.fill(0); // strb 0,[GS+0x3206e] @0x1a439a + [GS+0x3206f] @0x1a439e
    gs.mapRecords = []; // ReleaseMapSetVector @0x1a43a2
    gs.curMapRecord = null; // [GS+0x34278] dies with the vector (port: never a stale pointer)
    const big = gs.initCurBigGoal(true); // InitCurBigGoal(1) @0x1a43aa: bigGoal[[GS+0xa]] = -1 @0x1a36bc
    gs.challengeInD.fill(0); // memset(GS+0x31378, 0, 0x2ef) @0x1a43b8 ...
    gs.goalStates.fill(0); // ... whose head is the goal pool (the saveRoP6DData sync)
    gs.charPositions = new Int32Array(gs.charCount | 0); // InitCharPosition @0x1a43be (GetCharCnt words, memset 0)
    gs.talent = 5; // EventTalent::InitTalentData (tail @0x1a43d0): strb #5,[+5] @0x1ab442 (singleton live in play)
    return { bigGoal: big };
  };
  /** [P6-C02] GameSwitch::InitNonSaveGameData(bool) @0x1a43dc, the GameSwitch half (its strb 0 to
   *  [GameUtilSave+0x36] @0x1a43fe is the loop's saveLocked). memset(GS+0x31200,0,0x178) @0x1a440c clears the
   *  ShowGoal pool (Set/GetShowGoal @0x1a3398/@0x1a33d0) — gs.showGoal below. */
  gs.initNonSaveGameData = (withCos = false) => {
    gs.tailSlot = -1; // strh -1,[GS+0x31b02] @0x1a4406
    gs.showGoal.fill(0); // memset(GS+0x31200, 0, 0x178) @0x1a440c
    gs.mapRecords = []; // ReleaseMapSetVector @0x1a4412
    gs.curMapRecord = null; // [GS+0x34278] dies with the vector (port: never a stale pointer)
    if (withCos) gs.costume.buy.fill(-1); // cbnz r6 @0x1a4416: ReturnScriptCosData(c) @0x1a442c per char = SetCosData(c,s,-1,1) -> [GS+0x344] @0x1a2efe
  };
}

function rop6InstallSetGoalStateMethod(gs) {
  /** [p6-AS] GameSwitch::SetGoalState(idx, state, flag) @0x152d00 — the H-AX2 /
   *  H-AU2 offline model (flag fixed 0 = the op220/op223 call shape @0x14a720 /
   *  @0x14a658; the flag-1 server arm @0x19a7b8 has no offline caller and stays
   *  refused). `type` is GetGoalType(idx) (SET_16 byte@+4 @0x152bd0 — 0 is the
   *  block-id leg, nonzero the small-goal leg per the native `cbnz`) supplied
   *  by the VM via the host's tables; null when the host has no tables
   *  (census/synthetic sessions — the joined tail still runs, the type legs
   *  are skipped, deterministic). Legs, each cited (re-read this round):
   *  - entry guard 0<=idx<278 (@0x152d00-22) -> silent no-op out;
   *  - flag-0 gate: GetGoalState(idx)==state -> no-op (@0x152dcc-2d8);
   *  - Set2BitSwitch(GS+0x31374, idx, state) @0x152d3c;
   *  - state 1 + type 0: [GS+0x31afe]!=idx -> InitCurBigGoal(false) @0x152e0c,
   *    strh idx @0x152e1c, str idx,[GS+0xc+4*[GS+6]] @0x152e26 (THE positive
   *    writer — the port refuses the epi<0 footgun, named in the result);
   *  - state 2 + type 0: InitCurBigGoal(false) @0x152dea (stores -1);
   *  - clear tail (@0x152d72-94): cur==state -> keep; cur>1 -> frozen keep;
   *    state<=0 -> keep; else SetClearGoalState(idx, state) — the latch.
   *  [p6-AS step 6] H-CD1 Anchor B: the type-1 legs ARE modelled
   *  (AddSmallGoal @0x152928 + AddHint @0x1529d0 on state 1, SetHintClear
   *  @0x152980 on state 2 — the cbnz dispatch @0x152de8/@0x152dfa with the
   *  bl bodies @0x152e48/@0x152e52/@0x152e5a, re-read this round).
   *  Unmodelled (named, never stops): StartMapMission @0x164f38 (the banner —
   *  the 'goal' park + resolveGoal covers the wait), SmallGoalManager::
   *  AddSmallGoal @0x1766b0 (the manager mirror),
   *  SetEpiTab @0x152cbc (presentation), AddSendDataForServer @0x14ff94 +
   *  StartScriptNetwork @0x1484f8 (server legs). Returns the applied legs. */
  gs.setGoalState = (idx, state, type = null, xls = null) => {
    const legs = { idx, state, type, goalBit: false, clear: null, bigGoal: null, slot: null, init: false, skipped: null, small: null, showGoal: false };
    if (!Number.isInteger(idx) || idx < 0 || idx >= ROP6_GOAL_ROWS) { legs.skipped = 'oob'; return legs; } // @0x152d0e-22
    if (!Number.isInteger(state)) { legs.skipped = 'bad-state'; return legs; }
    if (gs.getGoalState(idx) === state) { legs.skipped = 'same'; return legs; } // @0x152dcc-2d8 (flag 0)
    rop6Goal2BitWrite(gs.goalStates, idx, state); // @0x152d3c (mask &3: identity on 1/2)
    legs.goalBit = true;
    const t = type === 0 ? 0 : (Number.isInteger(type) ? 1 : null); // native cbnz: nonzero = small leg
    if (state === 1 && t === 0) {
      if ((gs.tailSlot | 0) !== idx) { gs.initCurBigGoal(false); legs.init = true; } // @0x152e04-0c
      gs.tailSlot = ((idx << 16) >> 16); // strh @0x152e1c
      legs.slot = gs.tailSlot;
      const epi = gs.epiNum | 0; // ldrsh [GS+6] @0x152e1e
      if (epi < 0 || epi >= ROP6_BIGGOAL_WORDS) {
        legs.bigGoal = { refused: `rop6-setgoalstate-epi-${epi} (the engine's str [r3,#0xc] @0x152e26 indexes outside [GS+0xc,0x32c) for epi<0 — the port REFUSES the footgun, named)` };
      } else {
        gs.bigGoal[epi] = idx; // str @0x152e26
        legs.bigGoal = { epi, idx };
      }
      // SetShowGoal(idx) @0x152e28 — the tail of the state-1 leg (runs even
      // when the epi str above refused its footgun: separate call).
      legs.showGoal = gs.setShowGoal(idx);
    } else if (state === 2 && t === 0) {
      const r = gs.initCurBigGoal(false); // @0x152dea
      legs.init = true;
      legs.bigGoal = r.refused ? { refused: r.refused } : { epi: r.epi, idx: -1 };
    }
    // [p6-AS step 6] H-CD1 Anchor B (re-derived from the cbnz legs
    // @0x152de8/@0x152dfa + the bl bodies @0x152e48/@0x152e52/@0x152e5a):
    // state==1 && t==1 runs AddSmallGoal(idx) @0x152928 (tailBlock append)
    // + AddHint(idx) @0x1529d0 (block1952 append + SetHintState(row,1));
    // state==2 && t==1 runs SetHintClear(idx) @0x152980 (SetHintState(entry,3)
    // per linked entry — the slotted row, not the goal idx). `xls` =
    // { count, linkAt } (host SET_17) or null (xls legs skipped).
    if (t === 1 && state === 1) {
      legs.small = { addSmall: gs.addSmallGoalIdx(idx), addHint: gs.addHint(idx, xls) };
    } else if (t === 1 && state === 2) {
      legs.small = { setClear: gs.setHintClear(idx, xls) };
    }
    // (StartMapMission @0x152dc6/@0x164f38 — the 'goal' park covers the wait.)
    const cur = gs.getClearGoalState(idx); // @0x152d76
    if (cur === state) { legs.clear = { kept: cur, why: 'same' }; return legs; } // @0x152d7a-7c
    if (cur > 1) { legs.clear = { kept: cur, why: 'frozen' }; return legs; } // @0x152d86-88
    if (state <= 0) { legs.clear = { kept: cur, why: 'state<=0' }; return legs; } // @0x152d8a-8c
    gs.setClearGoalState(idx, state); // @0x152d94
    legs.clear = { from: cur, to: state };
    return legs;
    // (AddSendDataForServer @0x152daa — server leg, unmodelled.)
  };
}

function rop6InstallChallengeCntMethods(gs) {
  /**
   * [p6-AS step 5] H-BE3: AddChallengeCnt @0x151194 whole (BE-challenges
   * §2, re-read this round): GetChallengeCnt @0x150d80 (NOT "GetChallengeInfo")
   * feeds cur/next/max; `cmp cur,max; bge` @0x1511b8 returns WITHOUT
   * writing (the max guard the port skipped); else `cur += delta` into the
   * i32 LE leg-2 word (GS+0x31ca4 + 4*id @0x1511ba-cc); `cmp new,next;
   * blt` @0x1511d0 skips the legs; delta==0 sets SetChallRewardable(id,1)
   * @0x151164 ONLY (@0x1511da-e4 — NOT "SetChallengeGrade"); else
   * SetChallengeNewRead(id,1) @0x150f78 then rewardable. Grades are NEVER
   * written here (SetChallengeGrade @0x150d10 is server-only — [p6-AS step
   * 8] the grade writer lives on gs.setChallengeGrade and is driven ONLY
   * by server legs (T42/-701); local gameplay still invents no grade). The
   * bool/clamp leg @0x15127e is dead at all shipped call sites (ascending
   * stack slots) — deliberately unmodelled. `tiers` = the id's
   * [t0,t1,t2] s16 row (SET_19 via the boot seam) or null (= sheet
   * absent -> counter-only, the old behaviour).
   */
  function resolveChallengeTiers(id, tiers) {
    const live = tiers.map((t, g) => [t, g]).filter(([t]) => t !== -1);
    if (!live.length) return null;
    const maxEntry = live[live.length - 1];
    const maxTarget = maxEntry[0];
    const maxGrade = maxEntry[1];
    const curGrade = rop6Challenge2BitRead(gs.challenge, 0, id);
    const gi = curGrade === 0 ? live[0][1] : Math.min(curGrade, 2);
    const nextTarget = tiers[gi] === -1 ? maxTarget : tiers[gi];
    return { live, maxTarget, maxGrade, curGrade, nextTarget };
  }
  function resolveChallPopupCrossing(live, cur, next, id, pol) {
    const exact = live.find(([t]) => next === t);
    if (exact) return { popupCrossed: true, popupTier: exact[0] };
    const crossed = live.filter(([t]) => cur < t && t <= next);
    const hit = crossed.length ? crossed[crossed.length - 1][0] : null;
    if (hit !== null && applyRoP6Patch(pol, 'ROP6-B09', 'save.addChallengeCntPopupThreshold', { id, cur, next, target: hit })) {
      return { popupCrossed: true, popupTier: hit };
    }
    return { popupCrossed: false, popupTier: null };
  }
  gs.getChallengeCnt = (id, tiers = null, callOpts = null) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_CNT_WORDS) return { refused: `rop6-challenge-cnt-id-${String(id)}` };
    const curCnt = readI32LE(gs.challenge, rop6ChallengeCntOff(id));
    if (!tiers) return { id, curCnt, nextTarget: -1, maxTarget: -1, curGrade: id < ROP6_CHALLENGE_ROWS ? rop6Challenge2BitRead(gs.challenge, 0, id) : -1, maxGrade: -1, isMaxed: false };
    const info = resolveChallengeTiers(id, tiers);
    if (!info) return { id, curCnt, nextTarget: -1, maxTarget: -1, curGrade: rop6Challenge2BitRead(gs.challenge, 0, id), maxGrade: -1, isMaxed: false };
    const pol = resolveSavePolicy(callOpts) ?? gs.patchPolicy;
    const isMaxed = curCnt >= info.nextTarget && info.curGrade === info.maxGrade
      && applyRoP6Patch(pol, 'ROP6-B09', 'save.getChallengeCntIsMaxed', { id, curCnt, nextTarget: info.nextTarget, curGrade: info.curGrade, maxGrade: info.maxGrade });
    return { id, curCnt, nextTarget: info.nextTarget, maxTarget: info.maxTarget, curGrade: info.curGrade, maxGrade: info.maxGrade, isMaxed };
  };
  gs.addChallengeCnt = (id, delta = 1, tiers = null, callOpts = null) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_CNT_WORDS) return { refused: `rop6-challenge-cnt-id-${String(id)}` };
    const at = rop6ChallengeCntOff(id);
    const cur = readI32LE(gs.challenge, at);
    const pol = resolveSavePolicy(callOpts) ?? gs.patchPolicy;
    let info = null;
    if (tiers) {
      info = resolveChallengeTiers(id, tiers);
      if (!info) return { id, cur, next: cur, kept: 'no-tier' };
      if (cur >= info.maxTarget) return { id, cur, next: cur, kept: 'at-max' }; // bge @0x1511b8
    }
    const next = (cur + (delta | 0)) | 0;
    writeI32LE(gs.challenge, at, next);
    let crossed = false;
    let popupCrossed = false;
    let popupTier = null;
    let isMaxed = false;
    if (info) {
      if (next >= info.nextTarget) { // blt @0x1511d0
        if ((delta | 0) === 0) rop6Challenge2BitWrite(gs.challenge, 0x353, id, 1); // rewardable only @0x1511da-e4
        else { rop6Challenge2BitWrite(gs.challenge, 0x386, id, 1); rop6Challenge2BitWrite(gs.challenge, 0x353, id, 1); } // newread @0x150f78 then rewardable
        crossed = true;
      }
      const pop = resolveChallPopupCrossing(info.live, cur, next, id, pol);
      popupCrossed = pop.popupCrossed;
      popupTier = pop.popupTier;
      isMaxed = next >= info.nextTarget && info.curGrade === info.maxGrade
        && applyRoP6Patch(pol, 'ROP6-B09', 'save.addChallengeCntIsMaxed', { id, curCnt: next, nextTarget: info.nextTarget, curGrade: info.curGrade, maxGrade: info.maxGrade });
    }
    return { id, cur, next, crossed, popupCrossed, popupTier, isMaxed };
  };
}

function rop6InstallChallengePassItemMethods(gs) {
  /** [p6-AS step 5] H-BE3: GetChallengeGrade @0x150d3c — id<0 -> -1
   *  (@0x150d44 blt), id>=total(99 @0x150c88) -> -1 (@0x150d4c), else the
   *  leg-1 2-bit read. Fresh zeros -> today's 0; faithful if a server-set
   *  save ever loads (grades persist locally once set — offline they
   *  persist as 0). */
  gs.getChallengeGrade = (id) => ((Number.isInteger(id) && id >= 0 && id < ROP6_CHALLENGE_ROWS) ? rop6Challenge2BitRead(gs.challenge, 0, id) : -1);
  /** [p6-AS step 7] H-CI4/H-CC1: GameSwitch::GetChallengeNewRead @0x150f48
   *  (guards id<0 / id>=total @0x150f50-58 -> -1; the 2-bit base-0x386 read
   *  via Get2BitSwitch @0x15012c @0x150f72). The collection trophy
   *  achieved/new legs read it (@0x1693cc/@0x169568). */
  gs.getChallengeNewread = (id) => ((Number.isInteger(id) && id >= 0 && id < ROP6_CHALLENGE_ROWS) ? rop6Challenge2BitRead(gs.challenge, 0x386, id) : -1);
  /** [p6-AS step 7] H-CI4/H-CC1: GameSwitch::GetChallRewardable @0x1510f4
   *  (guards id<0 / id>=total @0x1510fc-104 -> -1; the 2-bit base-0x353
   *  read @0x15110c-16). ==1 = claimable (@0x16957c). */
  gs.getChallRewardable = (id) => ((Number.isInteger(id) && id >= 0 && id < ROP6_CHALLENGE_ROWS) ? rop6Challenge2BitRead(gs.challenge, 0x353, id) : -1);
  /** GameSwitch::GetSwitchTutorial / SetSwitchTutorial (@0x1a35e8 / @0x1a3604). */
  gs.getSwitchTutorial = (id) => rop6GetTutorialSwitch(gs.tutorial, id);
  gs.setSwitchTutorial = (id, state) => rop6SetTutorialSwitch(gs.tutorial, id, state);
  /** [p6-AO round 10 step b] CH handoff: GameSwitch::GetPassCharIndex @0x1509a8
   *  (uxtb c, cmp #1, ittte ls @0x1509a8-ae: c>1 -> movs #0xff + sxtb = -1
   *  @0x1509b8-ba; else s8 GS+0x32068+c @0x1509b0-b4). -1/0xff = empty. */
  gs.getPassCharIndex = (c) => {
    const u = Number.isInteger(c) ? (c & 0xff) : 0x100;
    if (u > 1) return -1;
    const b = gs.flags68[u];
    return b > 0x7f ? b - 0x100 : b;
  };
  /** [p6-AO round 10 step b] CH handoff:
   *  GameSwitch::CheckCntExistPassChar @0x150810 — the count of non-0xff
   *  bytes among GS+0x32068/69 (0..2; @0x15081c-2a). Fresh 0. */
  gs.checkCntExistPassChar = () => ((gs.flags68[0] !== 0xff ? 1 : 0) + (gs.flags68[1] !== 0xff ? 1 : 0));
  // [p6-HT] THE PASS-CHAR WRITER (op194) — no writer existed, so the two
  // slots stayed fresh 0xff and the inventory's PASS twins never showed.
  // THEATER bytes (libmyst2.theater.5579f076): chars at GS+0x3206c+i (this
  // store's `flags68`; O +0x32068), motions at GS+0x3206e+i (`flags6a`; O
  // +0x3206a), the event table's first byte right after at +0x32070 —
  // GetPassCharIndex @0x1a1720 `ldrb [r1,#0x6c]` @0x1a172c, GetPassCharMotIdx
  // @0x1a1738 `ldrb [r1,#0x6e]` @0x1a1744. `passTable` = the SET_13 adapter
  // {count, row8(c)} the boot supplies (GetXlsCount(0xd); s16 row+8, stride
  // 16 — `ldr [xls,#0x30]` + `lsl #4` @0x1a15fe-@0x1a1604); none = refused.
  /** GameSwitch::IsAddablePassChar(c, on) T @0x1a15a8 -> 0/1. */
  gs.isAddablePassChar = (c, on, passTable) => {
    if (c === gs.headSlot && on === 1) return 0; // ldrsh [r0,#0x330] @0x1a15ac, beq @0x1a15b6 -> cmp r2,#1 @0x1a1610
    if (c < 0) return 0; // blt @0x1a15ba
    if (!passTable || !Number.isInteger(passTable.count) || typeof passTable.row8 !== 'function') return 0;
    if (c > passTable.count) return 0; // GetXlsCount(0xd) @0x1a15c6, bgt @0x1a15cc
    if (c === passTable.count) return 0; // device reads row `count` past the sheet — refused closed (no shipped op194 does)
    if (on === 1 && (gs.flags68[0] === c || gs.flags68[1] === c)) return 0; // adc on==1 + `and #1` @0x1a15d2-@0x1a15fa (no remap)
    return passTable.row8(c) !== 0xff ? 1 : 0; // ldrsh [row+8] @0x1a1604, subs #0xff / it ne / movs #1 @0x1a1608-0c
  };
  /** GameSwitch::DeletePassChar(i) T @0x1a1620: shift the next slot down
   *  over the 5-byte window [c0,c1,m0,m1,ev0] (the loop reads one past the
   *  slots verbatim), then clear slot 1 (char 0xff, motion 1) @0x1a166a-76. */
  gs.deletePassChar = (i, callOpts = null) => {
    const pol = resolveSavePolicy(callOpts) ?? gs.patchPolicy;
    if (applyRoP6Patch(pol, 'ROP6-B07', 'save.deletePassChar', { idx: i })) {
      if (!Number.isInteger(i) || i < 0 || i >= 2) return;
      if (i === 0) {
        gs.flags68[0] = gs.flags68[1];
        gs.flags6a[0] = gs.flags6a[1];
      }
      gs.flags68[1] = 0xff;
      gs.flags6a[1] = 1;
      return;
    }
    const b = [gs.flags68[0], gs.flags68[1], gs.flags6a[0], gs.flags6a[1], gs.events[0]];
    const put = () => { gs.flags68[0] = b[0]; gs.flags68[1] = b[1]; gs.flags6a[0] = b[2]; gs.flags6a[1] = b[3]; };
    if (i === 0 || i === 1) { // cmp r1,#1; bgt tail @0x1a1620-24
      b[i] = b[i + 1]; b[i + 2] = b[i + 3]; // strb [r4,#0x6c]/[r4,#0x6e] @0x1a1634/@0x1a163a
      if (b[i] === 0xff) { put(); return; } // cmp r2,#0xff; beq @0x1a1640-42
      for (let j = i + 1; j < 2; j += 1) { // @0x1a1662-68
        b[j] = b[j + 1]; b[j + 2] = b[j + 3]; // strb [r2,#1]! / [r3,#1]! @0x1a1656/@0x1a165c
        if (b[j] === 0xff) { put(); return; } // beq @0x1a1660
      }
    }
    b[1] = 0xff; b[3] = 1; // @0x1a166e-76
    put();
  };
  /** GameSwitch::SetSwitchPassChar(c, on, mot) T @0x1a1680 — op194's store
   *  (T case @0x19b4a6 `bl @0x19b4c0`; operands byte1/2/3 = sl/fp/sb from
   *  the fetch @0x199e64-9a). on 1: first 0xff slot gets c + mot; on 0:
   *  every slot holding c is deleted; anything else writes nothing. */
  gs.setSwitchPassChar = (c, on, mot, passTable) => {
    if (!gs.isAddablePassChar(c, on, passTable)) return { set: false, why: 'IsAddablePassChar 0 (cbz @0x1a168e)' };
    if (on === 1) { // beq @0x1a1692 -> @0x1a16ac
      let i = -1;
      if (gs.flags68[0] === 0xff) i = 0; // beq @0x1a16b6 -> movs r4,#0 @0x1a16e6
      else if (gs.flags68[1] === 0xff) i = 1; // r4 = on = 1 @0x1a16b8-be
      if (i < 0) return { set: false, why: 'both pass slots full (bne @0x1a16be)' };
      gs.flags68[i] = c & 0xff; // strb r5,[r3,#0x6c] @0x1a16c6
      gs.flags6a[i] = mot & 0xff; // strb r7,[r3,#0x6e] @0x1a16ca
      return { set: true, slot: i };
    }
    if (on !== 0) return { set: false, why: 'on not 0/1 (cbnz r4 @0x1a1694)' };
    if (gs.flags68[0] === c) gs.deletePassChar(0); // @0x1a169a-a0 -> bl DeletePassChar(r4=0) @0x1a16e0
    if (gs.flags68[1] === c) gs.deletePassChar(1); // @0x1a16a2-a8 -> tail DeletePassChar(1) @0x1a16d8
    return { set: true, removed: true };
  };
  /** [p6-AS step 7] H-CI4/H-CC1: the GetChallengeCnt @0x150d80 counter out
   *  (i32 @ leg 0x33+4*id — the `add.w #0xc600/#0x128` @0x150d94-9c match
   *  the writer's). Guarded 0..98 (the grade call @0x150d90 is the only
   *  guard on the read path I can cite; trophy ids are 0..98 anyway). */
  gs.getChallengeCounter = (id) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return -1;
    return readI32LE(gs.challenge, rop6ChallengeCntOff(id));
  };
  /** [p6-AS step 8] GameSwitch::SetChallengeGrade @0x150d10 — the SERVER-side
   *  grade writer (guards id<0 / id>=99 -> silent no-write, same shape as
   *  the @0x150d12-26 reader guards; the leg-1 2-bit write at payload base
   *  0 (BE §3; payload-relative — GS +0x31fc4 per AV21). Driven ONLY by
   *  server legs (T42 updated_rank @0x1991e0, the -701 cascade @0x199fa2):
   *  local gameplay NEVER writes a grade (addChallengeCnt still doesn't).
   *  Returns true when the write landed. */
  gs.setChallengeGrade = (id, grade) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return false;
    if (!Number.isInteger(grade)) return false;
    rop6Challenge2BitWriteRaw(gs.challenge, 0, id, grade & 3);
    return true;
  };
  /** [p6-AS step 8] GameSwitch::SetChallRewardable — the server-side
   *  rewardable writer (T42 updated_reward_switch @0x199200, the -701
   *  cascade @0x199fc0; leg-3 2-bit write at payload base 0x353 — BE §3,
   *  payload-relative, GS +0x31ff7 per AV21). Same guards as the reader.
   *  Returns true when the write landed. */
  gs.setChallRewardable = (id, v) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return false;
    if (!Number.isInteger(v) || v < 0 || v > 3) return false;
    rop6Challenge2BitWriteRaw(gs.challenge, 0x353, id, v);
    return true;
  };
  /** [p6-AS step 8] the -702 failed-result leg @0x19a5e6 (ResetChallengeCnt;
   *  [p6-EA H2] three zeroing calls @0x19a608/612/61c — bl @0x150d10 grade,
   *  bl @0x151164 rewardable, bl @0x151520 cnt, each movs r2,#0):
   *  grade(id) = 0 AND rewardable(id) = 0 AND cnt(id) = 0 — the T42 claim
   *  response with result -702 zeroes the id's whole challenge record.
   *  OOB id = silent no-op (false). */
  gs.resetChallengeCnt = (id) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return false;
    rop6Challenge2BitWriteRaw(gs.challenge, 0, id, 0);
    rop6Challenge2BitWriteRaw(gs.challenge, 0x353, id, 0);
    writeI32LE(gs.challenge, rop6ChallengeCntOff(id), 0);
    return true;
  };
  /** [p6-EA H1, EA-round10.md §8] the T42/T43 direct counter writer for the
   *  -703/-701 leg (net.js applies counter(id)=v instead of
   *  recorded-no-counter-api). Same write shape as resetChallengeCnt's cnt
   *  leg (writeI32LE at rop6ChallengeCntOff); OOB id or non-i32 value =
   *  silent no-write, false. Returns true when the write landed. */
  gs.setChallengeCounter = (id, v) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return false;
    if (!Number.isInteger(v)) return false;
    writeI32LE(gs.challenge, rop6ChallengeCntOff(id), v);
    return true;
  };
  /** [p6-AS step 8] GameSwitch::CompleteChallenge @0x151294 (the T42 claim
   *  tail @0x19921e): range-checks its arg (OOB -> no-op); counts
   *  cur==max over ids 0..98 skipping 0x20 (32); bumps id 32 iff ALL are
   *  complete (@0x151314). `tiersOf(id)` = the id's [t0,t1,t2] s16 row
   *  (SET_19 via the host) or null. complete(i) mirrors addChallengeCnt's
   *  max leg: cnt(i) >= maxT(i) (last non-(-1) tier); tierless ids and a
   *  null tiersOf NEVER complete (fail-closed: the bump grants nothing
   *  unverified — and id 22 caps at 533 < 597 anyway, AV24 L1, so the
   *  bump is unreachable on shipped bytes either way). The bump is a
   *  cnt+1 via the existing adder. Returns {ran, bumped}. */
  gs.completeChallenge = (id, tiersOf = null) => {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_CHALLENGE_ROWS) return { ran: false, bumped: false };
    let all = true;
    for (let i = 0; i < ROP6_CHALLENGE_ROWS; i += 1) {
      if (i === 0x20) continue;
      const tiers = typeof tiersOf === 'function' ? tiersOf(i) : null;
      const live = Array.isArray(tiers) ? tiers.filter((t) => t !== -1) : [];
      if (!live.length) { all = false; break; }
      const cur = readI32LE(gs.challenge, rop6ChallengeCntOff(i));
      if (cur < live[live.length - 1]) { all = false; break; }
    }
    if (!all) return { ran: true, bumped: false };
    gs.addChallengeCnt(0x20, 1, typeof tiersOf === 'function' ? tiersOf(0x20) : null);
    return { ran: true, bumped: true };
  };
}

function rop6InstallItemMergeMethods(gs) {
  /** [p6-AS step 7] H-CH2: GameSwitch::GetItemMergeSwitch @0x150c6c —
   *  id>=0x3e8 -> -1 (`cmp.w #0x3e8; bhs` @0x150c6c-72), else the 1-bit
   *  GetBitSwitch @0x150190 read out of GS+0x31b8c (`movw #0x1b8c; movt #3`
   *  @0x150c74-78). The pool rides the challenge A-slot at
   *  ROP6_CHALLENGE_ITEMMERGE_OFF, so merge memory persists offline. */
  gs.getItemMergeSwitch = (id) => {
    if (!Number.isInteger(id) || id < 0 || id >= 1000) return -1;
    const at = ROP6_CHALLENGE_ITEMMERGE_OFF + (id >> 3);
    return (gs.challenge[at] & (1 << (7 - (id & 7)))) ? 1 : 0;
  };
  /** [p6-AS step 7] H-CH2: GameSwitch::SetItemMergeSwitch @0x151320 —
   *  id>=0x3e8 -> silent no-write (`blo` @0x15132c falls to the pop-return);
   *  current==1 && value>0 -> silent no-write (the @0x151372 `cmp r5,#0;
   *  bgt @0x15132e` early leg); else SetBitSwitch @0x1501b8 writes
   *  (value>0 sets, else clears — the setSwitchEvent precedent) and the
   *  write legs run: AddSendDataForServer(kind 6) @0x14ff94 (server-queue
   *  only — the vm surfaces it as a named marker, never a send) + the tail
   *  `b.w AddChallengeCnt @0x151194` with (19, 1) (`movs r1,#0x13; movs
   *  r2,#1` @0x151360-62 — the vm runs it through the challenge model).
   *  Returns { written } so the caller knows whether the tail legs ran. */
  gs.setItemMergeSwitch = (id, value) => {
    if (!Number.isInteger(id) || id < 0 || id >= 1000) return { written: false };
    if (gs.getItemMergeSwitch(id) === 1 && value > 0) return { written: false };
    const at = ROP6_CHALLENGE_ITEMMERGE_OFF + (id >> 3);
    const mask = 1 << (7 - (id & 7));
    if (value > 0) gs.challenge[at] |= mask;
    else gs.challenge[at] &= ~mask & 0xff;
    return { written: true };
  };
}

export function createRoP6GameSwitch(opts = {}) {
  const { charCount, profileCount } = rop6ValidateSwitchCounts(opts);
  const gs = {
    patchPolicy: resolveSavePolicy(opts),
    // --- D-lane scalars ---
    headSlot: -1, // s16 @ GS+0x32c (InitSaveDGameData strh -1 @0x153562)
    headSeq: -1, // i32 @ GS+0x330 (str -1 @0x15356a)
    // --- the load-bearing event bit table ---
    events: new Uint8Array(ROP6_GS_EVENT_BYTES), // @ GS+0x32070 (T; O +0x3206c)
    // --- D-lane opaque GS memcpys (fresh: side 0, flags 0xff/0 per init) ---
    sideBlock: new Uint8Array(0xbc), // @ GS+0x31084 (memset 0)
    flags68: Uint8Array.from([0xff, 0xff]), // @ GS+0x32068 (memset 0xff,2)
    flags6a: new Uint8Array(2), // @ GS+0x3206a (strb 0,0)
    block1952: new Uint8Array(0xc8).fill(0xff), // @ GS+0x31952 ([p6-AS]: was 0x3001952, typo; [p6-AS step 6]: fresh is 0xff — InitSaveDGameData calls InitCurBigGoal(true) @0x1535a0, whose TAIL leg memsets 0xff @0x1528d6-88 — zeros would list 100 phantom hint-0s)
    block1a1a: new Uint8Array(0x97), // @ GS+0x31a1a ([p6-AS]: was 0x3001a1a, typo; fresh 0 via the enable leg @0x152886-94)
    block1ab1: new Uint8Array(0x4c), // @ GS+0x31ab1 ([p6-AS]: was 0x3001ab1, typo; fresh 0 via the enable leg @0x152898-a6)
    tailSlot: -1, // s16 @ GS+0x31b02 (T @0x19af00; O +0x31afe; [p6-AS step 6]: fresh is -1, so op221 advances until a type-0 state-1 strh lands)
    tailBlock: new Uint8Array(0xe).fill(0xff), // @ GS+0x31b00 (fresh 0xff via @0x1528bc-d2 — zeros would list 7 phantom small-goal-0s)
    challengeInD: new Uint8Array(0x2ef), // @ GS+0x31374 (memset 0; [p6-AS step 3]: was 0x3001374, typo — head 70 B = the goalStates pool, gate AV1l DEFECT 1)
    // --- D-lane variable blocks ---
    charPositions: new Int32Array(charCount), // GS+0x334 array
    mapRecords: [], // MapSet vector (see ROP6_MAPSET_RECORD)
    // The [GS+0x34278] current-record pointer (SetCurMap @T 0x1a4d5c finds or
    // creates the record by map id and points here; the object-switch setters
    // read/write through it and no-op while it is null). Null on a fresh
    // store — the port materialises the default (-1) record on the first
    // object-switch WRITE (see ensureCurMapRecord below); getters never mint.
    curMapRecord: null,
    // --- D-lane tail (EventTalent::SaveTalentData @0x15a3b8) ---
    talent: 0, // u8 @ EventTalent singleton +5
    // [p6-AJ] --- the epi lane ---
    // [GS+0xa] i16 episode number (T SetCurEpisodeIdx @0x1a1510; O +6
    // @0x15079c), fresh -1. The native save carries it in the K leg; the port
    // carries it in the `epi` envelope field until a kData decode exists (the
    // K lane is still opaque bytes).
    epiNum: -1,
    // episode STATE: 2-bit entries, 200 ids, MSB-first pairs — the FLSecureVal
    // array at GS+0x32554 (T; O +0x32550 — see the ROP6_GS_EPI_STATE_OFF proof block). NOT in
    // any native lane: the `epi` envelope field is the port's own carry.
    epiStates: new Uint8Array(ROP6_EPI_STATE_BYTES),
    // @T GS+0x32950 (@O +0x3294c): 0x1a-byte epiTab lane (slots 0..0x1a via 2-bit MSB pack)
    epiTab: new Uint8Array(ROP6_EPITAB_BYTES),
    // @T GS+0x31144 (@O +0x31140): 0xbc-byte SwitchSelectBef K-lane (choice history across runs);
    // SwitchSelectCur lives in gs.sideBlock (0xbc @ GS+0x31088 in DData).
    switchSelectBef: new Uint8Array(ROP6_SWITCH_SELECT_BYTES),
    // @T GS+0x32553 (@O +0x3254f): 1-byte MenuLock bitfield (slots 0..4)
    menuLock: new Uint8Array(1),
    // [p6-AO] the per-episode CONTINUE goal pointer, i32[200] @GS+0xc
    // (GetBigGoalIdxByEpiNum @0x1507d8; see the ROP6_GS_BIGGOAL_OFF proof).
    // Fresh = 0 (bss zeros — the K lane restore below overwrites when a
    // native kData is present). The port's own writes (InitCurBigGoal -1
    // legs + op220's positive str @0x152e26 [p6-AS]) ride the `bg` envelope
    // field, the same precedent as `epi`.
    bigGoal: new Int32Array(ROP6_BIGGOAL_WORDS),
    // [p6-AS] the goal 2-bit pools (SetGoalState @0x152d00's lanes): goalStates
    // is the @0x31374 pool (Set2BitSwitch @0x152d3c — PERSISTED: the D 0x2ef
    // leg's head, synced on D save/load, gate AV1l DEFECT 1); clearGoals is
    // the @0x31663 pool (SetClearGoalState @0x15241c — PERSISTED: the K 0x2ef
    // leg's head, carried by the `cg` envelope field).
    // Fresh = bss zeros (both pools read 0 = unlisted everywhere).
    goalStates: new Uint8Array(ROP6_GOAL_POOL_BYTES), // @ GS+0x31374
    clearGoals: new Uint8Array(ROP6_GOAL_POOL_BYTES), // @ GS+0x31663
    // [m2-p6-core-vm-save-timer] the ShowGoal 1-bit pool @GS+0x31200 (278
    // ids, GetXlsCount(0x10) guard @T 0x1a33a4/@T 0x1a33dc). SESSION-ONLY:
    // InitNonSaveGameData memsets it (0x178 @T 0x1a440c) and no save leg
    // spans it — deliberately no envelope field (the cosBuy precedent).
    showGoal: new Uint8Array(ROP6_SHOWGOAL_BYTES),
    // [p6-AS step 6] H-CB1: the summary bit pool @GS+0x32966 (63 B, bss zeros)
    // + the max-episode word s16[GS+8] (SetMaxEpisodeIdxForSummary @0x1507b4;
    // raise-only; GS+8 is in NO save leg — the port co-carries it, see `sum`).
    summaryBits: new Uint8Array(ROP6_SUMMARY_POOL_BYTES),
    summaryMaxEpi: 0,
    // [p6-AS step 6] H-CC2: the Extra pools @GS+0x31c0a+51*kind (3 x 51 B,
    // 2-bit entries, bss zeros; kinds 0/1/2 = dress/interior/sound sheets
    // SET_20/21/22).
    extra: [new Uint8Array(ROP6_EXTRA_POOL_BYTES), new Uint8Array(ROP6_EXTRA_POOL_BYTES), new Uint8Array(ROP6_EXTRA_POOL_BYTES)],
    // --- A-file sub-slot payloads (fresh defaults where proven) ---
    // [p6-AS step 6] H-CE4: fresh Opt seeds, NOT zeros (InitOptionEv
    // @0x153260-94 + SetOptDefVal(-1) @0x1531d8, own re-reads; order =
    // ROP6_OPTION_BYTE_INDEX: vib 1, push 1, rateGate 0, fullview 1, bgm 50,
    // eff 60, voice 100, span 0, 0). The hunk's prose names are stale; the
    // bytes match the module order (options.js:98).
    option: Uint8Array.from([1, 1, 0, 1, 50, 60, 100, 0, 0]), // 9 B, GS+0x329d8.. region
    agree: 0, // u32 @ ServerData+0x34
    popupTuto: new Uint8Array(3), // @ GS+0x30029e1
    kData: new Uint8Array(opts.kSize ?? 0), // opaque, GetKFileSize bytes
    lastDSave: { epi: 0, flag: 0, timestamp: 0 }, // 13 B
    // [P6-C08] the RUNTIME last-save record GS+0x34258.. (SetLastSaveEpiNumAndClear @0x1a4224 /
    // GetLastSaveEpiNumAndClear @0x1a4274): present u8 +0x34258, epi i32 +0x3425c, clear u8 +0x34260, ts i64
    // +0x34264 (ms). Fresh = LoadLastDSaveInfo's init leg (0,-1,0,0) @0x1f0700-0x1f070a (the boot's Load(5) runs it).
    lastSaveInfo: { present: 0, epi: -1, clear: 0, ts: 0 },
    challenge: new Uint8Array(0x4b5), // @ 6 GS memcpys, sum 1205 (SaveChallengeData @0x150430:
    // 0x33@GS+0x3202a, 0x320@0x31ca4, 0x33@0x31ff7, 0x33@0x31fc4, 0x7e@0x31b0e [ItemGot],
    // 0x7e@0x31b8c [ItemMerge] — all movw/movt #3, re-read @0x15043a-0x1504ca this round)
    tutorial: new Uint8Array(0x33), // @ GS+0x30029a5 (51 B)
    // [P6-C01 audit-fix] port-only LoadAData flag record: the A slots a
    // full load found written (null = never loaded). Native LoadAData
    // inverts each flag byte (rsbs @0x1f0b40) and runs unwritten lanes
    // in init mode instead of decoding them; the boot consumes this.
    aSlotsPresent: null,
    // [p6-W] NATIVE costume layout (S-touch handoff settled from the bytes):
    // SaveCosData @0x151da8 writes i32 charCount (`bl GetCharCnt @0x151618` +
    // Int32ToByte_LE @0x151dc2) + memcpy wear (8*charCount bytes, heap array
    // pointer @GS+0x33c @0x151dd6) + memcpy buy (8*charCount, @GS+0x340 @0x151de8)
    // = GetUserCosDataSize @0x151e00 (`lsls #4; adds #4`). The arrays are
    // i32[2*charCount] (GetCosData indexes part `a + 2i` @0x151ede), NOT
    // i32[charCount] — so wear/buy here carry TWO words per character and the
    // lane header is charCount, not the word count. Fresh state:
    // InitCosWearData @0x151e34 memsets wear 0 (@0x151e6a) and buy 0xff = -1
    // (@0x151e72) — pinned by costume.js (the screen lane's encodeLane).
    costume: {
      wear: new Int32Array(2 * charCount).fill(0),
      buy: new Int32Array(2 * charCount).fill(-1),
    },
    // [p6-AS step 8] the costume BUY pool: 2-bit entries @GS+0x348 on T
    // (O +0x344; dead bytes on device — GetCosBuyState is stubbed always-2
    // @0x1a2e44, so every read answers 2 and ownership never gates), stride
    // 0x190 entries per char + 0xc8 per slot (0/1) = 0x190*charCount entries =
    // 100*charCount bytes, fresh bss 0. SESSION-ONLY: no A/D/K save leg
    // spans the pool (A-sub7 = 4+16*charCount carries the wear/buy ARRAYS
    // above, not this pool), so the envelope deliberately carries no field
    // for it (pinned by test).
    cosBuy: new Uint8Array(100 * charCount),
    // [p6-AO round 10] the CHARACTER pools (charprofile opaque-K, decoded):
    // GetCharCnt @0x151618 = SET_13 rows (59 shipped; ALSO sizes the costume
    // arrays above — same count, same source) and GetCharProfileCnt @0x151644
    // = SET_14 rows. Sizes are the native mallocs: GetSwitchCharSize @0x15162c
    // = (count>>3)+1 (1-bit pool + the +1 slack @0x15163c-3e) and
    // GetSwitchCharProfileSize @0x151658 = (count>>2)+1 (2-bit pool + the +1
    // @0x151668-6a); the K profile section is [i32 countA][A][i32 countB][B]
    // (SaveSwitchCharProfile @0x151714-94). Fresh = zeros (InitSwitchChar
    // @0x151684 malloc+memset). GetSwitchChar @0x151c54 / GetSwitchCharProfile
    // @0x151a74 guard i<0/count -> -1 (only CharacterMenu reads the bits:
    // xref @0x151c54 = IsExistValidItem @0x1819b2 + __Init @0x1857c2); the
    // sole SCRIPT writer is op106 (SetSwitchCharProfile @0x151aa0, 613
    // shipped) which also unlocks the linked char (SET_14 s16(i*12+0)
    // @0x151af6-506 -> SetSwitchChar @0x1516ac @0x151b0c, the only other
    // caller being the server sync @0x151c00) and bumps challenge counters
    // 20+22 when a==1 (@0x151b3e/@0x151b4a). Persisted by the `cp` envelope
    // field (native-shaped section); the K leg stays otherwise opaque, so
    // `cg` is KEPT (blockers: the 1B @0x3254f, 0xbc@0x31140, 0x99@0x31c0a
    // extra shape, 0x3f@0x32966, 0x1a@0x3294c epiTab, 0x186b@0x329e4).
    charCount,
    profileCount,
    charBits: new Uint8Array((charCount >> 3) + 1), // heap [GS+0x32060]
    charProfile: new Uint8Array((profileCount >> 2) + 1), // heap [GS+0x32064]
    // [p6-AS step 8] the offline server's persisted snapshot (P6-EA
    // offline-server.js serialize() string) — the port's own carry, like
    // `epi`: NO native lane (the server is the bridge, not the guest).
    // null = fresh server; the envelope field is `srv`.
    netServer: null,
  };

  rop6InstallSwitchEventMethods(gs);
  rop6InstallCostumeMethods(gs);
  rop6InstallGoalExtraMethods(gs);
  rop6InstallObjSwitchMethods(gs);
  rop6InstallHintMethods(gs);
  rop6InstallHintWriteMethods(gs);
  rop6InstallInitMethods(gs);
  rop6InstallSetGoalStateMethod(gs);
  rop6InstallChallengeCntMethods(gs);
  rop6InstallChallengePassItemMethods(gs);
  rop6InstallItemMergeMethods(gs);
  return gs;
}

// --- byte-exact GameSwitch::SaveDData @0x153ad5 / LoadDData @0x154149 --------

/** Fixed (non-mapset, non-charpos) D payload = 0xa54 = 2644 bytes, of which the
 *  event table is 0x4e3 and the final byte is EventTalent::SaveTalentData. */
export const ROP6_D_FIXED = 0xa54;
const D_EVENT_OFF = 6; // event bits sit at container offset 6 (after i16+i32)

/** MapSet record: 609 saved bytes = i32@0x258 + 6x100 + u8@0x25c + i32@0x260. */
export const ROP6_MAPSET_RECORD_SAVED = 0x261; // 609
export function makeRoP6MapRecord(mapId = -1) {
  return {
    id: mapId, // i32 @ record+0x258
    spans: [0, 1, 2, 3, 4, 5].map(() => new Uint8Array(100)), // @ +0/+0x64/+0xc8/+0x12c/+0x190/+0x1f4
    flag: 0, // u8 @ record+0x25c
    tail: -1, // i32 @ record+0x260 (MapSet ctor str -1)
  };
}

function writeI32LE(buf, at, value) {
  buf[at] = value & 0xff;
  buf[at + 1] = (value >>> 8) & 0xff;
  buf[at + 2] = (value >>> 16) & 0xff;
  buf[at + 3] = (value >>> 24) & 0xff;
}
function writeI16LE(buf, at, value) {
  buf[at] = value & 0xff;
  buf[at + 1] = (value >>> 8) & 0xff;
}
function readI32LE(buf, at) {
  return (buf[at] | (buf[at + 1] << 8) | (buf[at + 2] << 16) | (buf[at + 3] << 24)) | 0;
}
function readI16LE(buf, at) {
  const v = buf[at] | (buf[at + 1] << 8);
  return v << 16 >> 16;
}

/** Total D payload size for a store: 0xa54 + (4+609*maps) + (4+4*chars). */
export function rop6DFileSize(gs) {
  const mapset = 4 + ROP6_MAPSET_RECORD_SAVED * gs.mapRecords.length; // GetSaveMapSetDataSize
  const charpos = (gs.charPositions.length + 1) * 4; // GetCharPositionSaveSize
  return ROP6_D_FIXED + mapset + charpos;
}

/** Serialise the D payload exactly as GameSwitch::SaveDData lays it out. */
export function saveRoP6DData(gs) {
  const out = new Uint8Array(rop6DFileSize(gs));
  let p = 0;
  writeI16LE(out, p, gs.headSlot); p += 2; // GS+0x32c
  writeI32LE(out, p, gs.headSeq); p += 4; // GS+0x330
  out.set(gs.events, p); p += gs.events.length; // memcpy 0x4e3 from GS+0x3206c
  if (p !== D_EVENT_OFF + ROP6_GS_EVENT_BYTES) fail('event table offset drift');
  out.set(gs.sideBlock, p); p += gs.sideBlock.length; // 0xbc @ GS+0x31084
  out.set(gs.flags68, p); p += 2; // 2 @ GS+0x32068
  out.set(gs.flags6a, p); p += 2; // 2 @ GS+0x3206a
  writeI32LE(out, p, gs.mapRecords.length); p += 4; // SaveMapSetData: count header
  for (const rec of gs.mapRecords) {
    writeI32LE(out, p, rec.id); p += 4; // record+0x258
    for (const s of rec.spans) { out.set(s, p); p += s.length; } // 6 x 100
    out[p] = rec.flag & 0xff; p += 1; // record+0x25c
    writeI32LE(out, p, rec.tail); p += 4; // record+0x260
  }
  out.set(gs.block1952, p); p += 0xc8; // GS+0x31952
  out.set(gs.block1a1a, p); p += 0x97; // GS+0x31a1a
  out.set(gs.block1ab1, p); p += 0x4c; // GS+0x31ab1
  writeI16LE(out, p, gs.tailSlot); p += 2; // s16 @ GS+0x31afe (one byte past the 0x4c clear's end — the native byte @GS+0x31afd is untouched by @0x152898-@0x1528ba)
  out.set(gs.tailBlock, p); p += 0xe; // GS+0x31b00
  // [p6-AS step 3] the leg IS GS+0x31374 (SaveDData @0x153be2-86, gate AV1l
  // DEFECT 1): sync the modeled 70-byte goal pool into the carrier's head.
  gs.challengeInD.set(gs.goalStates, 0);
  out.set(gs.challengeInD, p); p += 0x2ef; // GS+0x31374 (was 0x3001374, typo)
  writeI32LE(out, p, gs.charPositions.length); p += 4; // SaveCharPosition @0x151cd5: count header ([p6-AS step 3] H-AY3 rides this lane — no change)
  for (let i = 0; i < gs.charPositions.length; i += 1) { writeI32LE(out, p, gs.charPositions[i]); p += 4; }
  out[p] = gs.talent & 0xff; p += 1; // EventTalent::SaveTalentData (1 byte)
  if (p !== out.length) fail(`D encode wrote ${p}, size fn says ${out.length}`);
  return out;
}

/** Restore a store from a D payload (GameSwitch::LoadDData mirror). Mutates gs
 *  in place the way the native memcpy fills the live object. Returns the bytes
 *  consumed. Malformed (short) input refuses by name before touching gs. */
export function loadRoP6DData(gs, bytes) {
  let p = 0;
  const need = (n) => {
    if (p + n > bytes.length) fail(`D payload truncated at ${p}+${n} of ${bytes.length}`);
  };
  need(6);
  gs.headSlot = readI16LE(bytes, p); p += 2;
  gs.headSeq = readI32LE(bytes, p); p += 4;
  need(ROP6_GS_EVENT_BYTES);
  gs.events.set(bytes.subarray(p, p + ROP6_GS_EVENT_BYTES)); p += ROP6_GS_EVENT_BYTES;
  need(0xbc); gs.sideBlock.set(bytes.subarray(p, p + 0xbc)); p += 0xbc;
  need(2); gs.flags68.set(bytes.subarray(p, p + 2)); p += 2;
  need(2); gs.flags6a.set(bytes.subarray(p, p + 2)); p += 2;
  need(4);
  const mapCount = readI32LE(bytes, p); p += 4;
  if (!Number.isInteger(mapCount) || mapCount < 0 || p + mapCount * ROP6_MAPSET_RECORD_SAVED > bytes.length) {
    fail(`D mapset count ${String(mapCount)} out of bounds`);
  }
  // The [GS+0x34278] current pointer is not in the D lane (native leaves it
  // stale across LoadMapSetData @T 0x1a4dec and re-wires it via SetCurMap on
  // the next map show). The port re-points it at the loaded record carrying
  // the pre-load current id when there was one, else null (getters answer 0,
  // the first write materialises the default record) — never a stale ref.
  const prevCurId = gs.curMapRecord && gs.mapRecords.includes(gs.curMapRecord) ? gs.curMapRecord.id : null;
  gs.mapRecords = [];
  for (let i = 0; i < mapCount; i += 1) {
    const rec = makeRoP6MapRecord();
    rec.id = readI32LE(bytes, p); p += 4;
    for (const s of rec.spans) { s.set(bytes.subarray(p, p + 100)); p += 100; }
    rec.flag = bytes[p]; p += 1;
    rec.tail = readI32LE(bytes, p); p += 4;
    gs.mapRecords.push(rec);
  }
  gs.curMapRecord = prevCurId !== null ? (gs.mapRecords.find((r) => r.id === prevCurId) ?? null) : null;
  need(0xc8); gs.block1952.set(bytes.subarray(p, p + 0xc8)); p += 0xc8;
  need(0x97); gs.block1a1a.set(bytes.subarray(p, p + 0x97)); p += 0x97;
  need(0x4c); gs.block1ab1.set(bytes.subarray(p, p + 0x4c)); p += 0x4c;
  need(2); gs.tailSlot = readI16LE(bytes, p); p += 2;
  need(0xe); gs.tailBlock.set(bytes.subarray(p, p + 0xe)); p += 0xe;
  need(0x2ef); gs.challengeInD.set(bytes.subarray(p, p + 0x2ef)); p += 0x2ef;
  gs.goalStates.set(gs.challengeInD.subarray(0, ROP6_GOAL_POOL_BYTES)); // [p6-AS step 3] LoadDData @0x15425a-6e mirrors the leg incl. the pool head (gate AV1l DEFECT 1)
  need(4);
  const charCount = readI32LE(bytes, p); p += 4;
  if (!Number.isInteger(charCount) || charCount < 0 || p + charCount * 4 > bytes.length) {
    fail(`D charposition count ${String(charCount)} out of bounds`);
  }
  gs.charPositions = new Int32Array(charCount);
  for (let i = 0; i < charCount; i += 1) { gs.charPositions[i] = readI32LE(bytes, p); p += 4; }
  need(1); gs.talent = bytes[p]; p += 1;
  return p;
}

// --- the A file: eight flag-prefixed sub-slots (FindSfAOffset @0x19bbb8) -----

/** Sub-slot kind, in the slot order the SaveAData tbb @0x19c684 dispatches. */
export const ROP6_A_SLOTS = Object.freeze([
  'opt', 'agree', 'popupTuto', 'k', 'lastDSaveInfo', 'challenge', 'tutorial', 'costume',
]);

/** Payload size of each A sub-slot (the FindSfAOffset `movs r0,#K` table).
 *  Variable ones are computed from the store. K carries a +8 reserve that the
 *  native offset walk adds (@0x19bc2c); Costume = 4 + 16*charCount. */
export function rop6ASubSize(gs, slot) {
  switch (slot) {
    case 'opt': return 9;
    case 'agree': return 4;
    case 'popupTuto': return 3;
    case 'k': return gs.kData.length + 8; // GetKFileSize + 8 (reserve)
    case 'lastDSaveInfo': return 13; // i32 epi + u8 (GetEpiState(epi) == 3) + i64 ms (SaveLastDSaveInfo @0x1f0628)
    case 'challenge': return gs.challenge.length; // 0x4b5
    case 'tutorial': return gs.tutorial.length; // 0x33
    case 'costume': {
      // GetUserCosDataSize @0x151e00 = 4 + 16*charCount; the model stores
      // i32[2*charCount] per array (native word layout), so an odd wear length
      // is not a store the native writer could have produced — refuse by name.
      if (gs.costume.wear.length % 2 !== 0) fail(`costume lane: wear length ${gs.costume.wear.length} is not 2*charCount`);
      return 4 + 16 * (gs.costume.wear.length / 2);
    }
    default: fail(`unknown A sub-slot ${String(slot)}`);
  }
}

/** Byte offset of sub-slot `i` in the A file (FindSfAOffset: 1 flag + payload). */
export function rop6SfAOffset(gs, i) {
  if (!Number.isInteger(i) || i < 0 || i > ROP6_A_SLOTS.length) {
    fail(`A slot ${String(i)} outside 0..${ROP6_A_SLOTS.length}`);
  }
  let off = 0;
  for (let k = 0; k < i; k += 1) off += 1 + rop6ASubSize(gs, ROP6_A_SLOTS[k]);
  return off;
}

/** Full A-file size = GetSaveFileSize(0) = FindSfAOffset(8). */
export function rop6SfAFileSize(gs) {
  return rop6SfAOffset(gs, ROP6_A_SLOTS.length);
}

/** Encode the A file exactly as SaveAData lays it out (flag byte + payload). */
export function saveRoP6AFile(gs) {
  const out = new Uint8Array(rop6SfAFileSize(gs));
  for (const slot of ROP6_A_SLOTS) {
    const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
    out[off] = 1; // flag byte (SaveAData strb #1 @0x19c67c)
    const body = out.subarray(off + 1);
    encodeASub(gs, slot, body);
  }
  return out;
}

function encodeASub(gs, slot, body) {
  switch (slot) {
    case 'opt': body.set(gs.option); return;
    case 'agree': writeI32LE(body, 0, gs.agree); return;
    case 'popupTuto': body.set(gs.popupTuto); return;
    case 'k': body.set(gs.kData); return; // 8-byte reserve stays 0
    case 'lastDSaveInfo':
      writeI32LE(body, 0, gs.lastDSave.epi);
      body[4] = gs.lastDSave.flag & 0xff;
      writeI64LE(body, 5, gs.lastDSave.timestamp);
      return;
    case 'challenge': body.set(gs.challenge); return;
    case 'tutorial': body.set(gs.tutorial); return;
    case 'costume': {
      // SaveCosData @0x151da8: i32 charCount + i32[2N] wear + i32[2N] buy.
      if (gs.costume.wear.length % 2 !== 0 || gs.costume.buy.length !== gs.costume.wear.length) {
        fail(`costume lane: wear ${gs.costume.wear.length}/buy ${gs.costume.buy.length} is not 2N/2N`);
      }
      writeI32LE(body, 0, gs.costume.wear.length / 2); // charCount, NOT word count
      let p = 4;
      for (const v of gs.costume.wear) { writeI32LE(body, p, v); p += 4; }
      for (const v of gs.costume.buy) { writeI32LE(body, p, v); p += 4; }
      return;
    }
    default: fail(`unknown A sub-slot ${String(slot)}`);
  }
}

function writeI64LE(buf, at, value) {
  const lo = value | 0;
  const hi = Math.floor(value / 0x100000000) | 0;
  writeI32LE(buf, at, lo);
  writeI32LE(buf, at + 4, hi);
}
function readI64LE(buf, at) {
  return (readI32LE(buf, at) >>> 0)
    + readI32LE(buf, at + 4) * 0x100000000;
}

/** Decode the A file back into a store (LoadAData mirror). Returns the
 *  slots whose flag byte was set; a full (unrestricted) load also records
 *  them on `gs.aSlotsPresent` — the boot's cue to run the native
 *  init-mode legs for unwritten lanes (LoadAData inverts the flag,
 *  rsbs @0x1f0b40, and the per-slot loaders initialise instead of
 *  decoding: LoadChallengeData init mode @0x1f07c8). */
export function loadRoP6AFile(gs, bytes, only = null, sourceShape = gs) {
  const present = [];
  for (const slot of ROP6_A_SLOTS) {
    // [p6-AS step 7] H-CG1: the menu-load leg reads A{3} (k) ONLY
    // (Load case 1 @0x19c9ce-ee — the A{4,6} asymmetry is device-exact).
    if (only && !only.includes(slot)) continue;
    const off = rop6SfAOffset(sourceShape, ROP6_A_SLOTS.indexOf(slot));
    if (off >= bytes.length) continue;
    if (bytes[off] === 0) continue;
    decodeASub(gs, slot, bytes.subarray(off + 1, off + 1 + rop6ASubSize(sourceShape, slot)));
    present.push(slot);
  }
  if (!only) gs.aSlotsPresent = present;
  return present;
}

function decodeASub(gs, slot, body) {
  switch (slot) {
    case 'opt': gs.option.set(body.subarray(0, 9)); return;
    case 'agree': gs.agree = readI32LE(body, 0); return;
    case 'popupTuto': gs.popupTuto.set(body.subarray(0, 3)); return;
    case 'k': {
      gs.kData.set(body.subarray(0, gs.kData.length));
      // [p6-AO] K leg 3 is 0x320 bytes @GS+0xc — the bigGoal array
      // (SaveKData @0x1517d8). When a full native K payload is present, the
      // words are live, so mirror them into the working array (the 8-byte
      // headers precede it in the lane's leg order).
      if (gs.kData.length >= 8 + 0x320) {
        for (let i = 0; i < ROP6_BIGGOAL_WORDS; i += 1) gs.bigGoal[i] = readI32LE(gs.kData, 8 + 4 * i);
      }
      return;
    }
    case 'lastDSaveInfo':
      gs.lastDSave.epi = readI32LE(body, 0);
      gs.lastDSave.flag = body[4];
      gs.lastDSave.timestamp = readI64LE(body, 5);
      return;
    case 'challenge': gs.challenge.set(body.subarray(0, gs.challenge.length)); return;
    case 'tutorial': gs.tutorial.set(body.subarray(0, gs.tutorial.length)); return;
    case 'costume': {
      if (body.length < 4) fail(`costume lane: truncated header (${body.length}B)`);
      const charCount = readI32LE(body, 0); // SaveCosData header = GetCharCnt @0x151618
      if (!Number.isInteger(charCount) || charCount < 0 || 4 + 16 * charCount > body.length) {
        fail(`costume lane: charCount ${String(charCount)} exceeds body ${body.length}B`);
      }
      // LoadCosData @0x15203c mirror: i32[2*charCount] wear then buy.
      gs.costume.wear = new Int32Array(2 * charCount);
      gs.costume.buy = new Int32Array(2 * charCount);
      let p = 4;
      for (let i = 0; i < 2 * charCount; i += 1) { gs.costume.wear[i] = readI32LE(body, p); p += 4; }
      for (let i = 0; i < 2 * charCount; i += 1) { gs.costume.buy[i] = readI32LE(body, p); p += 4; }
      // [p6-AO round 10] adopt charCount for the CHARACTER bit pool too (the
      // same GetCharCnt — pre-`cp` saves size charBits from this header;
      // preserve existing charBits when charCount is unchanged).
      gs.charCount = charCount;
      const needBits = (charCount >> 3) + 1;
      if (gs.charBits.length !== needBits) gs.charBits = new Uint8Array(needBits);
      return;
    }
    default: fail(`unknown A sub-slot ${String(slot)}`);
  }
}

// --- the eleven-lane ledger (holds / size / writer / reader / locality) -------

/** Every lane, cited. `local` names the proven local writer that defeats the
 *  pack-5 "server-fed" trap; `opaque: true` marks a payload the model carries
 *  at exact size but does not decode (internal spans not tiled to the byte). */
export const ROP6_LANES = Object.freeze([
  Object.freeze({
    lane: 'D', file: 'D', gs: true, local: true,
    writer: 'GameSwitch::SaveDData @0x153ad5 (via GameUtilSave::SaveDData @0x19bd39)',
    reader: 'GameSwitch::LoadDData @0x154149 (via GameUtilSave::LoadDData @0x19c05d)',
    size: 'GetDFileSize @0x153c51 = 0xa54 + mapset + charpos',
    holds: 'event bits @GS+0x3206c (1251B) verbatim + side/challenge/talent scalars + per-map MapSet + char positions',
  }),
  Object.freeze({
    lane: 'A', file: 'A', gs: true, local: true,
    writer: 'GameUtilSave::SaveAData @0x19c604',
    reader: 'GameUtilSave::LoadAData @0x19c731',
    size: 'GetSaveFileSize(0) @0x19bc58 = FindSfAOffset(8) @0x19bbb8',
    holds: '8 flag-prefixed sub-lanes (opt/agree/popupTuto/k/lastDSaveInfo/challenge/tutorial/costume)',
  }),
  Object.freeze({
    lane: 'E', file: null, gs: false, local: true, dispatcher: true,
    writer: 'GameUtilSave::Save(char,char,char) @0x19c839 (tbb over type 0..9)',
    reader: 'GameUtilSave::Load(char,char,char) @0x19c921',
    size: 'n/a (routes to SaveDFile / SaveAData)',
    holds: 'NOT a payload lane: the top dispatcher. Round-1 "E lane" was a misread of the mangled name.',
  }),
  Object.freeze({
    lane: 'Opt', file: 'A', sub: 0, gs: true, local: true,
    writer: 'GameSwitch::SaveOption @0x152f1d (SetBGSndVol @0x1530f5 / SetEffSndVol @0x153139 / SetVoiceSndVol @0x153195)',
    reader: 'GameSwitch::LoadOption @0x153011',
    size: '9 bytes (FindSfAOffset slot0 => 9)',
    holds: 'option bytes: bg @GS+0x30029de, eff @0x30029df, voice @GS+0x329e0, fullview @GS+0x329dc, + span @GS+0x329d8 (2B)',
  }),
  Object.freeze({
    lane: 'Agree', file: 'A', sub: 1, gs: false, serverClass: true, local: true,
    writer: 'ServerData::SetAgreeTermsVer @0x14f095 (fired by CB_ComplateUserTermAgreement @0x17e2c9)',
    reader: 'GameUtilSave::LoadUseAgreeData @0x19c32d restores [[ServerData]]+0x34',
    size: '4 bytes (u32 Int32ToByte_LE @0x193ee0)',
    holds: 'terms-agreement version u32 @ ServerData+0x34',
    opaque: false,
    note: 'ServerData class (looks networked) but has a LOCAL writer from the in-game Agree button and round-trips through the A file',
  }),
  Object.freeze({
    lane: 'PopupTuto', file: 'A', sub: 2, gs: true, local: true,
    writer: 'GameSwitch::SavePopupTuto @0x1532ed (SetPopupTuto @0x1532b1)',
    reader: 'GameSwitch::LoadPopupTuto @0x153311',
    size: '3 bytes',
    holds: 'GS+0x30029e1 (3 bytes)',
  }),
  Object.freeze({
    lane: 'K', file: 'A', sub: 3, gs: true, local: true, opaque: true,
    writer: 'GameSwitch::SaveKData @0x15179d (SetSwitchExtra @0x1513e1 -> 2-bit table @GS+0x31c0a; SetSwitchCharProfile)',
    reader: 'GameSwitch::LoadKData @0x151939',
    size: 'GetKFileSize @0x151a65 = GetSwitchCharProfileSaveSize @0x151a4d + 0x2031 (+8 reserve in A)',
    holds: 'SaveKData @0x15179c legs (re-read this round): 2 i32 headers + 0x320@GS+0xc + 1 byte @GS+0x3254f + 0xbc@GS+0x31140 + char profile (@0x151714) + 0x99@GS+0x31c0a (extra 2-bit) + 0x2ef@GS+0x31663. The item-got/merge pools are NOT here — they ride the CHALLENGE lane (@0x1504a0/@0x1504b8); the old label put them in the wrong lane.',
  }),
  Object.freeze({
    lane: 'LastDSaveInfo', file: 'A', sub: 4, gs: true, local: true,
    writer: 'GameUtilSave::SaveLastDSaveInfo @0x1f0628 (THEATER; tail SetLastSaveEpiNumAndClear @0x1a4224) — assembled by serializeRoP6Save on every slot-4 write [P6-C08]',
    reader: 'GameUtilSave::LoadLastDSaveInfo @0x1f06d4 (THEATER)',
    size: '13 bytes (i32 epi + u8 (GetEpiState(epi) == 3) + i64 ms, all LE)',
    holds: 'the last case-0 save: episode ([GS+0xa]) + cleared flag + ms clock; the runtime copy is gs.lastSaveInfo (GS+0x34258)',
  }),
  Object.freeze({
    lane: 'Challenge', file: 'A', sub: 5, gs: true, local: true,
    writer: 'GameSwitch::SaveChallengeData @0x150431 (AddChallengeCnt @0x151195, SetChallengeGrade @0x150d10)',
    reader: 'GameSwitch::LoadChallengeData @0x1504d9',
    size: '0x4b5 = 1205 bytes (GetSaveChallengeDataSize @0x150581)',
    holds: '6 GS memcpys: 0x33@0x3202a, 0x320@0x31ca4, 0x33@0x31ff7, 0x33@0x31fc4, 0x7e@0x31b0e (ItemGot pool), 0x7e@0x31b8c (ItemMerge pool) — SaveChallengeData @0x150430, every leg movt #3 (re-read @0x1504a0/0x1504b8 this round; the earlier "0x3001b0e/0x3001b8c" was a movt misread)',
  }),
  Object.freeze({
    lane: 'Tutorial', file: 'A', sub: 6, gs: true, local: true,
    writer: 'GameSwitch::SaveTutorialData @0x15059d',
    reader: 'GameSwitch::LoadTutorialData @0x1505c1',
    size: '0x33 = 51 bytes (GetSaveTutorialDataSize @0x1505e5)',
    holds: 'GS+0x30029a5 (51 bytes)',
  }),
  Object.freeze({
    lane: 'Costume', file: 'A', sub: 7, gs: true, local: true,
    writer: 'GameSwitch::SetCosData @0x1a2e60 (script T247 GameScript::ChangeScriptCos @0x198ce4; O op244 @0x14861c) -> arrays @GS+0x340/+0x344 (O +0x33c/+0x340)',
    reader: 'GameSwitch::LoadCosData @0x1a2df0 (T dynsym; O @0x15203c)',
    size: 'GetUserCosDataSize = 4 + 16*charCount (i32 + wear[i32] + buy[i32])',
    holds: 'cosmetic wear @GS+0x340 + buy state @GS+0x344 (T; O +0x33c/+0x340)',
    note: 'GetRealCosDataForNetwork @0x1a2cbc reads the SAME GS arrays as GetCosData @0x1a2c40 -> the "ForNetwork" name is a label trap, the store is local',
  }),
  Object.freeze({
    lane: 'Epi', file: null, gs: true, local: true, port: true,
    writer: 'GameScript::SetSwitchClear @0x1485a0 -> SetEpiState(epi, 3, 0) @0x152e70 (op79 @0x14a300 / op197 @0x14b33a, both mov.w r1,#-1 -> the id is [GS+6] via ldrsheq @0x1485b4); episode number: SetCurEpisodeIdx @0x15079c via IngameMain::StartGame @0x177842',
    reader: 'GameSwitch::GetEpiState @0x152c88 (2-bit @GS+0x32550)',
    size: 'i16 [GS+6] + 50 value-bytes of the FLSecureVal array (the guard bytes +0x11 of each 20-byte entry are runtime-only, refused)',
    holds: 'PORT-CARRIED in the envelope `epi` field: the engine persists NEITHER — every D/K/challenge copy leg enumerated without covering [GS+0x32550, GS+0x32938); a cleared chapter survives a native save only via the four server legs of SetEpiState (X-screens2 caller set). The episode NUMBER however IS native: K lane @0x1517ca.',
    note: 'the FLSecureVal guard/copy lane @0x150309/@0x150335 (H-save refusal) keeps its value+guard pairing unmodelled; the port carries the VALUE bytes only',
  }),
]);

/**
 * Every accessor that looks server-fed, with the local writer that was hunted
 * first (pack-5 trap #3 done up front). none of these is proven networked.
 */
export const ROP6_NETWORK_CANDIDATES = Object.freeze([
  Object.freeze({ name: 'ServerData::GetSwitchClearChapter (p5 @0x11ff19)', p6: 'ABSENT - no Switch*/Clear/Event accessor on ServerData in pack 6', verdict: 'removed; chapter-clear is local SetSwitchClear @0x1485a0' }),
  Object.freeze({ name: 'GameSwitch::GetRealCosDataForNetwork @0x1a2cbc', localWriter: 'SetCosData @0x1a2e60 (script T247 @0x198ce4)', savedBy: 'SaveCosData @0x1a2aec (T dynsym; O @0x151da8) -> A slot7', verdict: 'LOCAL (name trap); reads GS+0x340/+0x344 like GetCosData (O +0x33c/+0x340)' }),
  Object.freeze({ name: 'Agree lane @ ServerData+0x34', localWriter: 'ServerData::SetAgreeTermsVer @0x14f095 via CB_ComplateUserTermAgreement @0x17e2c9', savedBy: 'SaveUseAgreeData @0x19c2fd -> A slot1', verdict: 'LOCAL round trip (button, not network)' }),
]);

// --- port storage envelope (pack-4/5 shape: injected storage, never direct) --

export const ROP6_SAVE_NS = 'roomofprey6.';
// [P6-C09] The envelope is `roomofprey6.save/2`: the SHARED A lanes (one file
// "a" per install, like the device's) at top level + `dFiles`, one record per
// device D file keyed by its native name `d_%03d` (see the file header).
export const ROP6_SAVE_FORMAT = 'roomofprey6.save/2';
export const ROP6_SAVE_FORMAT_V1 = 'roomofprey6.save/1';
/** The envelope keys that are the CONTENTS of one device D file (GameSwitch
 *  payload, position/timer/cover blob, Item span, Map words, script bank —
 *  LoadDData order @0x1f0260). Every other top-level key is shared (A/K).
 *  A later D-span carrier is added HERE; anything else stays shared. */
export const ROP6_D_RECORD_KEYS = Object.freeze(['savedAtMs', 'd', 'vm', 'vmFormat', 'inv', 'map', 'vars']);

/** [P6-C09] The device's D file name for an episode:
 *  `GameUtilSave::GetNewFileName(1, epi)` @0x1ef81c = sprintf("%s%03d", "d_", epi)
 *  (blx 0x148434 = the `sprintf` PLT stub, @0x1ef85e), with the episode the
 *  SIGNED byte of [GS+0xa] (`ldrsb` @0x1f0c8e / @0x1f0dfe). `%03d` counts the
 *  sign, so -1 -> `d_-01`. */
export function rop6DFileName(epi) {
  const v = ((Number(epi) | 0) << 24) >> 24;
  const mag = String(Math.abs(v));
  return `d_${v < 0 ? `-${mag.padStart(2, '0')}` : mag.padStart(3, '0')}`;
}
/** The inverse of rop6DFileName: the episode n (-128..127) whose device file
 *  name is exactly `name`, else null (`d_0`, `d_1`, `d_0000`, `a`, `d_014_000`). */
export function rop6DFileEpisode(name) {
  if (typeof name !== 'string') return null;
  const m = /^d_(-?\d+)$/.exec(name);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n < -128 || n > 127) return null;
  return rop6DFileName(n) === name ? n : null;
}
/** [P6-C08] DeleteDFile's new-name leg: GetNewFileName(1, epi) @0x1efa6c (sprintf "%s%03d" @0x1ef85e) with the FULL
 *  episode SetSwitchClear passes (ldrsh [GS+0xa] @0x198caa — s16, no byte truncation, unlike SaveDFile's ldrsb
 *  @0x1f0c8e). Equal to rop6DFileName(epi) for -128..127 (200 -> 'd_200' here, 'd_-56' there). */
export function rop6DeleteDFileName(epi) {
  const v = ((Number(epi) | 0) << 16) >> 16;
  const mag = String(Math.abs(v));
  return `d_${v < 0 ? `-${mag.padStart(2, '0')}` : mag.padStart(3, '0')}`;
}
const rop6FormatAccepted = (f) => f === undefined || f === ROP6_SAVE_FORMAT_V1 || f === ROP6_SAVE_FORMAT;
const rop6IsPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** A v1 (single-slot) envelope holds a D record iff any D-span carrier is non-empty. */
function rop6V1HasRecord(env) {
  const d = env.d;
  if (typeof d === 'string' && d.length) return true;
  if (d instanceof Uint8Array && d.length) return true;
  return ['map', 'inv', 'vars'].some((k) => typeof env[k] === 'string' && env[k].length > 0);
}
/** [P6-C09] Any accepted envelope (a JSON string or an object; v1-shaped or
 *  v2-shaped) -> a NEW v2 object: shared keys copied, `dFiles` a new object of
 *  copied records. Shape beats the format string: an object with a `dFiles`
 *  object is v2; anything else is the v1 single slot, whose one D record (if
 *  any) migrates under the K-lane episode's file name with `legacy: 1`. Never
 *  mutates the input; throws on a non-object or a foreign format. */
export function rop6NormalizeSaveEnvelope(input) {
  const env = typeof input === 'string' ? JSON.parse(input) : input;
  if (!env || typeof env !== 'object') fail('input must be an envelope or object');
  if (!rop6FormatAccepted(env.format)) {
    fail(`envelope format ${String(env.format)} is not ${ROP6_SAVE_FORMAT}`);
  }
  const out = { format: ROP6_SAVE_FORMAT };
  for (const key of Object.keys(env)) {
    if (key === 'format' || key === 'dFiles' || ROP6_D_RECORD_KEYS.includes(key)) continue;
    out[key] = env[key];
  }
  const dFiles = {};
  if (rop6IsPlainObject(env.dFiles)) {
    for (const [name, rec] of Object.entries(env.dFiles)) {
      if (rop6IsPlainObject(rec)) dFiles[name] = { ...rec };
    }
  } else if (rop6V1HasRecord(env)) {
    const rec = {};
    for (const key of ROP6_D_RECORD_KEYS) if (env[key] !== undefined) rec[key] = env[key];
    rec.legacy = 1;
    dFiles[rop6DFileName(Number.isInteger(env.epi?.n) ? env.epi.n : -1)] = rec;
  }
  out.dFiles = dFiles;
  return out;
}
/** The episode a read resolves with no explicit one: the K-lane [GS+0xa]
 *  (`Load(1,-1)` ends on LoadKData's episode @0x1a26c8), else -1. */
function rop6ResolveEpisode(norm, epi) {
  if (Number.isInteger(epi)) return epi;
  return Number.isInteger(norm.epi?.n) ? norm.epi.n : -1;
}
function rop6SlotViewOf(norm, n) {
  const { format, dFiles, ...shared } = norm;
  const rec = dFiles[rop6DFileName(n)];
  const view = { format: ROP6_SAVE_FORMAT_V1, ...shared };
  if (rec) {
    for (const key of ROP6_D_RECORD_KEYS) if (rec[key] !== undefined) view[key] = rec[key];
  } else {
    view.d = null;
    view.savedAtMs = null;
  }
  return view;
}
/** [P6-C09] The v1 projection of ONE episode's slot (shared lanes + that
 *  episode's D record; `d`/`savedAtMs` null when it has none). A read-only
 *  view for readers, tests and diagnostics: product code never writes a view
 *  back (that would drop the other episodes). */
export function rop6SaveSlotView(input, epi = null) {
  const norm = rop6NormalizeSaveEnvelope(input);
  return rop6SlotViewOf(norm, rop6ResolveEpisode(norm, epi));
}
/** A record exists as a Continue file iff it carries a D payload
 *  (IsExistContinueFile @0x1efbcc tests one episode's file). */
const rop6RecordHasD = (rec) => Boolean(rec) && typeof rec.d === 'string' && rec.d.length > 0;

// --- game-root helpers: the A file + one D file per episode as a native
// game root lists them (the DC store / archive legs). Pure: v2 in, v2 out.
export function rop6SaveGameList(env) {
  const norm = rop6NormalizeSaveEnvelope(env);
  const names = Object.keys(norm.dFiles).filter((n) => rop6RecordHasD(norm.dFiles[n])).sort();
  return typeof norm.a === 'string' ? ['a', ...names] : names;
}
export function rop6SaveGameRead(env, rel) {
  const norm = rop6NormalizeSaveEnvelope(env);
  if (rel === 'a') return typeof norm.a === 'string' ? norm.a : null;
  const rec = Object.prototype.hasOwnProperty.call(norm.dFiles, rel) ? norm.dFiles[rel] : null;
  return rop6RecordHasD(rec) ? rec.d : null;
}
export function rop6SaveGameWrite(env, rel, b64, nowMs = Date.now()) {
  const norm = rop6NormalizeSaveEnvelope(env);
  if (rel === 'a') return { ...norm, a: b64 };
  if (typeof rel === 'string' && /^d_-?\d+$/.test(rel)) {
    // a whole new file: the previous record's tails (map/inv/vars/vm) are not carried
    return { ...norm, dFiles: { ...norm.dFiles, [rel]: { savedAtMs: nowMs, d: b64 } } };
  }
  return fail(`rop6-transfer-bad-game-rel:${String(rel)}`);
}
export function rop6SaveGameClear(env) {
  const norm = rop6NormalizeSaveEnvelope(env);
  const { a, ...rest } = norm;
  return { ...rest, dFiles: {} };
}
/** [P6-C09] Snapshot the complete game root (shared `a` + every episode's full
 *  `dFiles` record including `savedAtMs`, `d`, `vm`, `vmFormat`, `inv`, `map`,
 *  `vars`, `legacy`) so a rollback (SaveArchive.rollback @045aa0 ->
 *  backup.renameTo(target) @045b0c) restores complete D files (GameUtilSave::
 *  LoadDData @0x1f0260 consumes GameSwitch @0x1f035c, variables @0x1f036a,
 *  timer @0x1f0378, Map @0x1f0398/@0x1f03b2, Item @0x1f03b8) rather than
 *  rebuilding payload-only records through rop6SaveGameWrite. */
export function rop6SaveGameSnapshot(env) {
  if (env === null || env === undefined) {
    return { hasEnvelope: false, env: null, a: undefined, dFiles: {} };
  }
  const norm = rop6NormalizeSaveEnvelope(env);
  const dFiles = {};
  for (const [name, rec] of Object.entries(norm.dFiles)) {
    if (rop6IsPlainObject(rec)) dFiles[name] = { ...rec };
  }
  return {
    hasEnvelope: true,
    env: { ...norm, dFiles },
    a: typeof norm.a === 'string' ? norm.a : undefined,
    dFiles,
  };
}
export function rop6SaveGameRestore(env, snap, nowMs = Date.now()) {
  const src = snap && typeof snap === 'object' && snap.game && typeof snap.game === 'object' ? snap.game : snap;
  if (!src) return env !== null && env !== undefined ? rop6SaveGameClear(env) : null;
  if (src.hasEnvelope === false) return null;
  if (src.hasEnvelope === true || rop6IsPlainObject(src.dFiles)) {
    const base = env !== null && env !== undefined
      ? rop6NormalizeSaveEnvelope(env)
      : (src.env ? rop6NormalizeSaveEnvelope(src.env) : { format: ROP6_SAVE_FORMAT, dFiles: {} });
    const snapA = typeof src.a === 'string' ? src.a : (src.env && typeof src.env.a === 'string' ? src.env.a : undefined);
    const srcDFiles = rop6IsPlainObject(src.dFiles)
      ? src.dFiles
      : (src.env && rop6IsPlainObject(src.env.dFiles) ? src.env.dFiles : {});
    const out = { format: ROP6_SAVE_FORMAT };
    if (typeof snapA === 'string') out.a = snapA;
    for (const key of Object.keys(base)) {
      if (key === 'format' || key === 'a' || key === 'dFiles' || ROP6_D_RECORD_KEYS.includes(key)) continue;
      out[key] = base[key];
    }
    const dFiles = {};
    for (const [name, rec] of Object.entries(srcDFiles)) {
      if (rop6IsPlainObject(rec)) dFiles[name] = { ...rec };
    }
    out.dFiles = dFiles;
    return out;
  }
  let out = env !== null && env !== undefined ? rop6SaveGameClear(env) : null;
  if (typeof src[Symbol.iterator] === 'function') {
    for (const [rel, val] of src) {
      const b64 = val instanceof Uint8Array ? bytesToB64(val) : (typeof val === 'string' ? val : null);
      if (typeof b64 === 'string') {
        out = rop6SaveGameWrite(out || { format: ROP6_SAVE_FORMAT, dFiles: {} }, rel, b64, nowMs);
      }
    }
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesToB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}
/** [p6-AS step 8] exported for the net lane (T37 blob decode). */
export function rop6B64ToBytes(s) {
  return b64ToBytes(s);
}
function b64ToBytes(s) {
  if (typeof s !== 'string' || s.length % 4 !== 0) fail('base64 length is not a multiple of 4');
  const rev = {};
  for (let i = 0; i < 64; i += 1) rev[B64[i]] = i;
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const out = new Uint8Array(((s.length / 4) * 3) - pad);
  let j = 0;
  for (let i = 0; i < s.length; i += 4) {
    const q = [s[i], s[i + 1], s[i + 2], s[i + 3]];
    for (const ch of q) if (ch !== '=' && !(ch in rev)) fail(`bad base64 char ${JSON.stringify(ch)}`);
    const n = (rev[q[0]] << 18) | (rev[q[1]] << 12) | ((rev[q[2]] ?? 0) << 6) | (rev[q[3]] ?? 0);
    out[j] = (n >> 16) & 255;
    if (j + 1 < out.length) out[j + 1] = (n >> 8) & 255;
    if (j + 2 < out.length) out[j + 2] = n & 255;
    j += 3;
  }
  return out;
}

/** The engine persists no interpreter position (no script PC in SaveDData), so
 *  the port adds its own opaque position record. Nothing below invents native
 *  semantics for it: `vm` is caller-owned and the codec only round-trips it. */
export const ROP6_PLAY_POS_FORMAT = 'roomofprey6.playpos/1';

// [p6-RS] THE RESUME POSITION THE DEVICE SAVES: the D file's Map leg.
// GameUtilSave::SaveDData (THEATER @0x1efe64) writes, after the GameSwitch
// payload (bl @0x1eff4a), cflScript::SaveScpVariable (@0x1eff58) and
// EventTimer::SaveTimerData (@0x1eff68), TWO i32LE words of the Map
// singleton (Singleton<Map>::_pInstance, GOT slot 0x9ef800 via the literal
// @0x1effe8): [Map+8] (`ldr r1,[r1,#8]` @0x1eff7a, Int32ToByte_LE @0x1eff7c)
// and [Map+0xc] (`ldr r1,[r1,#0xc]` @0x1eff8c, Int32ToByte_LE @0x1eff8e),
// then Item::SaveInven (@0x1effa4) and the 0x80-byte effect state
// (@0x1effc4). GameUtilSave::LoadDData (@0x1f0260) restores both words into
// the live Map (`str r0,[r7,#8]` @0x1f0398, `str r0,[r6,#0xc]` @0x1f03b2).
// Map+8 is the CURRENT MAP (IngameEvent::ChangeMap @0x1b020c, the StartGame
// map arm @0x1c79da, ShowSubField's SetMapInfo @0x1c7970); Map+0xc is the
// parent map while an inner field shows, else -1 (Map::Init @0x1c780c).
// Nothing else of the position is saved: no script PC, no def offset
// ([Event+4]/[Event+8] are not in the D file), no camera ([Map+0x10]/
// [Map+0x14] are not written), no armed slot ([Map+0x18]). The port's `d`
// lane is GameSwitch::SaveDData only, so the envelope carries these 8 bytes
// VERBATIM as `map` (the `inv` precedent). Envelopes written before this
// key load with map = null and resume the legacy way (named by the host).
export const ROP6_MAP_TAIL_BYTES = 8;
const ROP6_I32_MIN = -0x80000000;
const ROP6_I32_MAX = 0x7fffffff;
/** [p6-RS] Encode { id: Map+8, sub: Map+0xc } as the device's 8 D-tail
 *  bytes (2 x Int32ToByte_LE). Non-i32 input refuses by name. */
export function rop6EncodeMapTail(tail) {
  const id = tail ? tail.id : undefined;
  const sub = tail ? tail.sub : undefined;
  for (const [k, v] of [['id', id], ['sub', sub]]) {
    if (!Number.isInteger(v) || v < ROP6_I32_MIN || v > ROP6_I32_MAX) fail(`map tail ${k} ${String(v)} is not an i32`);
  }
  const out = new Uint8Array(ROP6_MAP_TAIL_BYTES);
  writeI32LE(out, 0, id);
  writeI32LE(out, 4, sub);
  return out;
}
/** [p6-RS] Decode the 8 D-tail bytes (2 x ByteToInt32_LE, the LoadDData
 *  @0x1f038a/@0x1f03a0 reads). Fail-closed: any other length -> null. */
export function rop6DecodeMapTail(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== ROP6_MAP_TAIL_BYTES) return null;
  return { id: readI32LE(bytes, 0), sub: readI32LE(bytes, 4) };
}
// [p6-SF2] THE SCRIPT VARIABLE BANK, port side. cflScript::SaveScpVariable
// @0x18ec85 writes [this+0x108..+0x184] = 32 x Int32ToByte_LE (the
// vm.js sc.global bank, ROP6_VM_GLOBAL_SLOTS); LoadScpVariable @0x18ec4d
// is the mirror. SaveDData @0x1eff58 calls it on EVERY D write, so the
// envelope carries the bank VERBATIM as `vars` (the `map` precedent).
// Envelopes written before this key load with vars = null (the legacy
// all-zero bank). The effect 0x80 riding the same D span
// (GetEffectSaveData @0x1a64b9 / SetEffect_bySaveData @0x1a6ba5) is
// paint-only state the port never models (no query op reads it) and is
// REFUSED BY NAME (`rop6-save-effect-unmodelled`, record SF2 §2.2).
export const ROP6_VARS_BYTES = 128;
export function rop6EncodeVars(bank) {
  if (!(bank instanceof Int32Array) || bank.length !== 32) fail(`var bank has ${bank instanceof Int32Array ? bank.length : typeof bank} slots, not 32`);
  const out = new Uint8Array(ROP6_VARS_BYTES);
  for (let i = 0; i < 32; i += 1) writeI32LE(out, i * 4, bank[i]);
  return out;
}
/** [p6-SF2] Decode the 32 x ByteToInt32_LE bank. Fail-closed: any other length -> null. */
export function rop6DecodeVars(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== ROP6_VARS_BYTES) return null;
  const bank = new Int32Array(32);
  for (let i = 0; i < 32; i += 1) bank[i] = readI32LE(bytes, i * 4);
  return bank;
}
/** [p6-SF2] true when the bank is carried (an Int32Array(32) with a nonzero slot). */
export function rop6VarsDirty(bank) {
  if (!(bank instanceof Int32Array) || bank.length !== 32) return false;
  for (let i = 0; i < 32; i += 1) if (bank[i] !== 0) return true;
  return false;
}

/**
 * [P6-C01] THE NATIVE SAVE DISPATCH — GameUtilSave::Save @0x1f0c20 (THEATER,
 * re-read this batch): the lock byte [this+0x36] @0x1f0c26 returns first,
 * then `tbb [pc, r5]` @0x1f0c48 (table bytes 1b 05 32 3b 40 45 4a 4f 54 16
 * at 0x1f0c4c, target = 0x1f0c4c + 2*byte) fans out over case 0..9. Only
 * cases 0/1 call SaveDFile; every other case writes ONLY its A sub-slots
 * (SaveAData CODE @0x1f0830; slot order = ROP6_A_SLOTS). Verified callers:
 * op114 -> Save(0) @0x19b9d0-0x19b9de, op116 -> Save(2) @0x19b994-0x19b99c,
 * SetSwitchClear -> Save(0) @0x198c8e-0x198c96, OptionMenu::__SaveOptionData
 * -> Save(3) @0x1cb9e6-0x1cb9f2, TitleMenu::__FromScreenRateMenu -> Save(3)
 * @0x1cf6d4-0x1cf6d8, the net T14 leg -> Save(7) @0x1ec5dc-0x1ec5e4 (after
 * SetSwitchTutorial @0x1ec5d2), the net handler's Save(8) @0x1eb7a4-0x1eb7ac.
 * An A-only case therefore leaves the D payload, the whole SaveDData tail
 * (script bank @0x1eff58, timers, Map words @0x1eff7c/0x1eff8e, Item span,
 * effect 0x80), the last-D stamp (SaveLastDSaveInfo rides case 0's slot 4)
 * and the D file's very existence untouched.
 */
export const ROP6_SAVE_CASES = Object.freeze({
  0: Object.freeze({ writeD: true, aSlots: Object.freeze(['k', 'lastDSaveInfo', 'tutorial']) }), // SaveDFile(11,epi) @0x1f0c86-92 + A{3,4,6} @0x1f0c98-aa
  1: Object.freeze({ writeD: true, aSlots: Object.freeze([]) }), // SaveDFile(slot) @0x1f0c56-6a only
  2: Object.freeze({ writeD: false, aSlots: Object.freeze(['k', 'tutorial']) }), // A{3,6} @0x1f0cb2-bc (op116)
  3: Object.freeze({ writeD: false, aSlots: Object.freeze(['opt']) }), // A{0} @0x1f0cc4-c6 (options / ScreenRate)
  4: Object.freeze({ writeD: false, aSlots: Object.freeze(['agree']) }), // A{1} @0x1f0cce-d0
  5: Object.freeze({ writeD: false, aSlots: Object.freeze(['popupTuto']) }), // A{2} @0x1f0cd8-da
  6: Object.freeze({ writeD: false, aSlots: Object.freeze(['challenge']) }), // A{5} @0x1f0ce2-e4
  7: Object.freeze({ writeD: false, aSlots: Object.freeze(['tutorial']) }), // A{6} @0x1f0cec-ee
  8: Object.freeze({ writeD: false, aSlots: Object.freeze(['costume']) }), // A{7} @0x1f0cf6-f8
  9: Object.freeze({ writeD: false, aSlots: Object.freeze(['k']) }), // A{3} @0x1f0c7a-7c
});
/** The case definition for a native Save case, or null (legacy full write). */
export function rop6SaveCaseDef(saveCase) {
  if (!Number.isInteger(saveCase)) return null;
  return ROP6_SAVE_CASES[saveCase] ?? null;
}
// [P6-C01] the port-only envelope keys whose native home is the K payload
// (A slot 3: epi word + bigGoal/clear/summary/extra/char-profile legs of
// SaveKData @0x15179d). They refresh from live exactly when slot k is one
// of the case's written slots, and are carried from the stored envelope
// verbatim otherwise (an options write must not persist live K state).
const ROP6_K_CARRY_KEYS = Object.freeze(['epi', 'etab', 'ssb', 'mlk', 'bg', 'cg', 'sum', 'ext', 'cp']);
/** A sizing-only store shape for offset arithmetic over an A file whose
 *  geometry is not the live store's (rop6ASubSize reads only these
 *  lengths; challenge/tutorial are the fixed native spans). */
function rop6AShape(kLen, charCount) {
  return {
    kData: { length: kLen },
    challenge: { length: 0x4b5 },
    tutorial: { length: 0x33 },
    costume: { wear: { length: 2 * charCount } },
  };
}
function rop6AGeometry(gs) {
  return { kLen: gs.kData.length, charCount: gs.costume.wear.length / 2 };
}
/** The native A header carries each lane's size (SaveAData reads it at
 *  0x1f0938-0x1f0968). The port's compact A bytes omit that header, so
 *  new envelopes carry their two variable dimensions as `aGeometry`.
 *  Validate the dimensions against the bytes before using their offsets. */
function rop6ValidAGeometry(bytes, geometry) {
  if (!geometry || !Number.isSafeInteger(geometry.kLen) || geometry.kLen < 0
    || !Number.isSafeInteger(geometry.charCount) || geometry.charCount < 0) return false;
  const shape = rop6AShape(geometry.kLen, geometry.charCount);
  if (rop6SfAFileSize(shape) !== bytes.length) return false;
  for (let i = 0; i < ROP6_A_SLOTS.length; i += 1) {
    const slot = ROP6_A_SLOTS[i];
    const off = rop6SfAOffset(shape, i);
    const flag = bytes[off];
    if (flag !== 0 && flag !== 1) return false;
    if (slot === 'k') {
      for (let r = 0; r < 8; r += 1) if (bytes[off + 1 + geometry.kLen + r] !== 0) return false;
    }
    if (flag === 0) {
      for (let b = 0; b < rop6ASubSize(shape, slot); b += 1) if (bytes[off + 1 + b] !== 0) return false;
    }
  }
  return true;
}
/** Recover a stored A file's geometry — its K length and costume
 *  charCount, the only variable lanes — from the bytes alone:
 *  total = 8 flags + fixed bodies (9+4+3+13+0x4b5+0x33) + K reserve (8)
 *  + costume header (4) + kLen + 16*charCount. A candidate geometry must
 *  satisfy every writer invariant: flag bytes are 0/1, the 8-byte K
 *  reserve stays zero, an unwritten (flag 0) lane's body stays zero
 *  (the memset-fresh container @0x1f0a3e — only the selected lane is
 *  ever encoded), and a written costume lane opens with i32 charCount.
 *  Null when the geometry cannot be recovered uniquely. [P6-C01 audit-fix:
 *  SaveAData repacks a resized file lane by lane @0x1f0922-0x1f0972
 *  instead of replacing it.] */
function rop6RecoverAGeometry(priorA) {
  const fixed = 8 + (9 + 4 + 3 + 13 + 0x4b5 + 0x33) + 8 + 4;
  let found = null;
  for (let cc = 0; ; cc += 1) {
    const kLen = priorA.length - fixed - 16 * cc;
    if (kLen < 0) return found;
    const shape = rop6AShape(kLen, cc);
    if (!rop6ValidAGeometry(priorA, { kLen, charCount: cc })) continue;
    const costumeOff = rop6SfAOffset(shape, 7);
    if (priorA[costumeOff] === 1 && readI32LE(priorA, costumeOff + 1) !== cc) continue;
    if (found) return null; // absent costume + zero lanes can be ambiguous
    found = { kLen, charCount: cc };
  }
}
function rop6StoredAGeometry(bytes, hint, fallback = null) {
  if (rop6ValidAGeometry(bytes, hint)) return { kLen: hint.kLen, charCount: hint.charCount };
  const recovered = rop6RecoverAGeometry(bytes);
  if (recovered) return recovered;
  if (rop6ValidAGeometry(bytes, fallback)) return fallback;
  return null;
}
/** Copy selected lanes; preserve all other flags and payload prefixes.
 *  Compare lane dimensions even when total lengths match. A K/costume
 *  size trade can leave total length unchanged while moving every lane
 *  after K. Unknown legacy geometry must never authorize a live rewrite. */
function mergeRoP6ASlots(gs, liveA, priorA, aSlots, priorGeometry = null) {
  const liveGeometry = rop6AGeometry(gs);
  if (!(priorA instanceof Uint8Array)) return { bytes: liveA, geometry: liveGeometry };
  const geometry = rop6StoredAGeometry(priorA, priorGeometry, priorA.length === liveA.length ? liveGeometry : null);
  if (!aSlots.length) return { bytes: new Uint8Array(priorA), geometry };
  if (!geometry) {
    // The first three slots have fixed offsets even without K/costume
    // sizing. Their writes can safely retain an ambiguous legacy file.
    if (!aSlots.every(slot => ['opt', 'agree', 'popupTuto'].includes(slot))) {
      fail('A file geometry is unknown; refusing a write across variable lanes');
    }
    const out = new Uint8Array(priorA);
    for (const slot of aSlots) {
      const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
      out.set(liveA.subarray(off, off + 1 + rop6ASubSize(gs, slot)), off);
    }
    return { bytes: out, geometry: null };
  }
  if (geometry.kLen !== liveGeometry.kLen || geometry.charCount !== liveGeometry.charCount) {
    const shape = rop6AShape(geometry.kLen, geometry.charCount);
    // Native SaveAData keeps the stored size header when the total file
    // size still matches (cmp/beq @0x1f08a2-0x1f08a8). For unchanged
    // selected lane sizes, write at STORED offsets and retain every
    // unselected byte, including K data the live store no longer sizes.
    if (priorA.length === liveA.length && aSlots.every(slot => rop6ASubSize(shape, slot) === rop6ASubSize(gs, slot))) {
      const out = new Uint8Array(priorA);
      for (const slot of aSlots) {
        const idx = ROP6_A_SLOTS.indexOf(slot);
        const liveOff = rop6SfAOffset(gs, idx);
        const priorOff = rop6SfAOffset(shape, idx);
        out.set(liveA.subarray(liveOff, liveOff + 1 + rop6ASubSize(gs, slot)), priorOff);
      }
      return { bytes: out, geometry };
    }
    const out = new Uint8Array(liveA.length);
    for (const slot of ROP6_A_SLOTS) {
      const idx = ROP6_A_SLOTS.indexOf(slot);
      const liveOff = rop6SfAOffset(gs, idx);
      const liveSize = rop6ASubSize(gs, slot);
      if (aSlots.includes(slot)) {
        out[liveOff] = 1;
        out.set(liveA.subarray(liveOff + 1, liveOff + 1 + liveSize), liveOff + 1);
      } else {
        const priorOff = rop6SfAOffset(shape, idx);
        const priorSize = rop6ASubSize(shape, slot);
        out[liveOff] = priorA[priorOff];
        // K's eight reserve bytes stay zero even when its data shrinks;
        // they are not space for a truncated old data prefix.
        const copySize = slot === 'k' ? Math.min(geometry.kLen, liveGeometry.kLen) : Math.min(liveSize, priorSize);
        out.set(priorA.subarray(priorOff + 1, priorOff + 1 + copySize), liveOff + 1);
      }
    }
    return { bytes: out, geometry: liveGeometry };
  }
  const out = new Uint8Array(priorA);
  for (const slot of aSlots) {
    const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
    out[off] = 1; // the written slot's flag (SaveAData strb #1)
    out.set(liveA.subarray(off + 1, off + 1 + rop6ASubSize(gs, slot)), off + 1);
  }
  return { bytes: out, geometry: liveGeometry };
}
/** The A container a fresh store writes: SaveAData on an absent file
 *  mallocs the full size and memsets it to zero (@0x1f0a26-0x1f0a3e),
 *  then sets only the selected slot's flag (@0x1f09c0). Every other
 *  lane stays flag 0, so LoadAData runs it in init mode instead of
 *  decoding a fabricated zero body. */
function freshRoP6ABytes(gs) {
  return new Uint8Array(rop6SfAFileSize(gs));
}
/** Keep the stored envelope's K-carry keys on `env` (delete live ones the
 *  stored envelope never had). */
function keepPriorKCarries(env, prior) {
  for (const key of ROP6_K_CARRY_KEYS) {
    if (prior && key in prior) env[key] = prior[key];
    else delete env[key];
  }
}
/** Refresh the K-carry keys on `env` from the live full serialise. */
function takeLiveKCarries(env, live) {
  for (const key of ROP6_K_CARRY_KEYS) {
    if (key in live) env[key] = live[key];
    else delete env[key];
  }
}
/** [P6-C08] The A slots a write re-encodes from LIVE state: a native case's list, a multi-Save leg's list
 *  (`saveASlots`), or null = all eight (a no-case port write re-encodes the whole A file). An invalid case -> []
 *  (serializeRoP6Save then refuses it by name). Mirrors the caseDef resolution inside serializeRoP6Save. */
function rop6WriteASlots(extra) {
  if (extra.saveCase !== undefined) return rop6SaveCaseDef(extra.saveCase)?.aSlots ?? [];
  return Array.isArray(extra.saveASlots) ? extra.saveASlots : null;
}
/** [P6-C08] GameUtilSave::SaveLastDSaveInfo @0x1f0628 (SaveAData's slot-4 leg, bl @0x1f0a62): the 13-byte body
 *  assembled from LIVE state at write time — i32 epi = ldrsh [GS+0xa] @0x1f064a (Int32ToByte_LE @0x1f0650),
 *  u8 flag = (GetEpiState(epi) == 3) (bl @0x1f065e, sub #3 @0x1f0664, rsbs/adc @0x1f0668-0x1f066c), i64 now
 *  (cflFactory::GetInstance @0x1f0678 + vcalls; Int64ToByte_LE @0x1f06a6) in MILLISECONDS (MainMenu divides by
 *  1000 @0x1e33da-0x1e33f4 before localtime @0x1e33fa). */
export function rop6LastDSaveInfo(gs, nowMs) {
  const epi = ((gs.epiNum | 0) << 16) >> 16;
  return { epi, flag: gs.getEpiState(epi) === 3 ? 1 : 0, timestamp: Number.isFinite(nowMs) ? Math.trunc(nowMs) : 0 };
}
/** [P6-C08] SaveLastDSaveInfo's tail SetLastSaveEpiNumAndClear(1, epi, flag, now) @0x1f06bc-0x1f06c2 after a LANDED
 *  slot-4 write: present = IsExistContinueFile(sxtb epi) over the D files that write left on disk. */
export function rop6NoteLastDSave(gs, env, info = gs.lastDSave) {
  const files = env && rop6IsPlainObject(env.dFiles) ? env.dFiles : {};
  return gs.setLastSaveEpiNumAndClear(1, info.epi, info.flag, info.timestamp, (e) => rop6RecordHasD(files[rop6DFileName(e)]));
}
/** [P6-C08] GameUtilSave::LoadLastDSaveInfo(buf, off, init) @0x1f06d4 — LoadAData(4)'s leg (bl @0x1f0bee, init =
 *  flag byte 0 via rsbs @0x1f0b40), run at boot by Load(5) @0x1cf3ca-0x1cf3d6 (case 5 = LoadAData(4)
 *  @0x1f0db8-0x1f0dc0). init -> (0,-1,0,0) @0x1f0700-0x1f070a; IsThisEpisodeNum(epi) @0x1f0758 (cmp #0xc8; hi -> 0
 *  @0x1a151c) false -> (0,-1,0,0) @0x1f0760-0x1f0782; true -> (1, epi, byte == 1, ts) @0x1f078c-0x1f07a4.
 *  PORT MIGRATION (no native counterpart): an all-zero body is a slot the port wrote before P6-C08 assembled it
 *  (a device body always carries the wall clock). It reads as the K-lane episode's record — exactly the hub line
 *  the port showed before — until the next slot-4 write replaces it. The A bytes are never rewritten here. */
/** GameSwitch::IsThisEpisodeNum(epi) @T 0x1a151c / @O 0x1507a8: native checks
 *  `(epi >>> 0) <= 200` (off-by-one vs 200-entry `bigGoal` array `0..199`);
 *  under `ROP6-B09`, enforces `< 200`. */
export function rop6IsThisEpisodeNum(epi, opts = null) {
  if (!Number.isInteger(epi) || epi < 0) return false;
  if (epi < ROP6_BIGGOAL_WORDS) return true;
  if (epi === ROP6_BIGGOAL_WORDS) {
    return !applyRoP6Patch(resolveSavePolicy(opts), 'ROP6-B09', 'save.isThisEpisodeNumUpperBound', { epi });
  }
  return false;
}

export function rop6LoadLastDSaveInfo(gs, norm, slotWritten) {
  if (!slotWritten) return gs.setLastSaveEpiNumAndClear(0, -1, 0, 0);
  const files = norm && rop6IsPlainObject(norm.dFiles) ? norm.dFiles : {};
  const exists = (e) => rop6RecordHasD(files[rop6DFileName(e)]);
  const { epi, flag, timestamp } = gs.lastDSave;
  const checkEpi = (n) => (typeof gs.isThisEpisodeNum === 'function' ? gs.isThisEpisodeNum(n) : rop6IsThisEpisodeNum(n));
  if (epi === 0 && flag === 0 && timestamp === 0) {
    const k = norm ? rop6ResolveEpisode(norm, null) : -1;
    if (!checkEpi(k)) return gs.setLastSaveEpiNumAndClear(0, -1, 0, 0);
    const rec = files[rop6DFileName(k)];
    const ts = rop6RecordHasD(rec) && Number.isFinite(rec.savedAtMs) ? rec.savedAtMs : null;
    return gs.setLastSaveEpiNumAndClear(1, k, gs.getEpiState(k) === 3 ? 1 : 0, ts, exists);
  }
  if (!checkEpi(epi)) return gs.setLastSaveEpiNumAndClear(0, -1, 0, 0);
  return gs.setLastSaveEpiNumAndClear(1, epi, flag === 1 ? 1 : 0, timestamp, exists);
}

/** Serialise a store (D payload + A file + the port-only epi/position blobs) to an envelope.
 *  [p6-AO round 10] `extra.inv` (Uint8Array(27), the session's Item::SaveInven
 *  shape — 9 x (i16 id + u8 first-flag) @0x14def0) rides as `inv` when present
 *  (the loop passes it; absent = fresh-empty, never a throw).
 *  [P6-C01] `extra.saveCase` (or `extra.saveASlots` for a multi-Save leg)
 *  dispatches on the native Save case with `extra.prior` = the stored
 *  envelope: an A-only case merges only its A slots from live and keeps
 *  the stored d/vm/map/vars/inv/savedAtMs verbatim (or, with no stored
 *  envelope, writes an A-only envelope with `d: null` — no Continue file);
 *  a D case writes D from live and merges only its A slots the same way.
 *  No case (host/legacy writers) keeps the historical full serialise. */
function rop6SerializePortKCarry(gs) {
  const out = {};
  if (rop6AnyNonZero(gs.epiTab)) out.etab = bytesToB64(gs.epiTab);
  if (rop6AnyNonZero(gs.switchSelectBef)) out.ssb = bytesToB64(gs.switchSelectBef);
  if (gs.menuLock[0] !== 0) out.mlk = gs.menuLock[0];
  if (typeof gs.netServer === 'string' && gs.netServer.length) out.srv = gs.netServer;
  return out;
}

function rop6InstallBitCarrier(dst, raw, expectedBytes, kInto) {
  if (typeof raw !== 'string') {
    if (kInto) dst.fill(0);
    return;
  }
  const bytes = b64ToBytes(raw);
  if (bytes.length === expectedBytes) dst.set(bytes);
}

function rop6InstallPortKCarry(gs, env, kInto) {
  rop6InstallBitCarrier(gs.epiTab, env.etab, ROP6_EPITAB_BYTES, kInto);
  rop6InstallBitCarrier(gs.switchSelectBef, env.ssb, ROP6_SWITCH_SELECT_BYTES, kInto);
  if (typeof env.mlk !== 'number' && kInto) gs.menuLock[0] = 0;
  if (Number.isInteger(env.mlk)) gs.menuLock[0] = env.mlk & 0xff;
  if (typeof env.srv === 'string' && env.srv.length > 0 && env.srv.length <= 1048576) gs.netServer = env.srv;
}

export function serializeRoP6Save(gs, vmBlob = new Uint8Array(0), savedAtMs = Date.now(), extra = {}) {
  // [P6-C08] every write that re-encodes A slot 4 runs SaveLastDSaveInfo from LIVE state at that instant
  // (SaveAData(4) @0x1f0c9e-0x1f0ca2 inside Save case 0; the port's no-case writes re-encode all eight slots).
  // A-only cases that do not list slot 4 keep the stored body (mergeRoP6ASlots, unchanged).
  const writeSlots = rop6WriteASlots(extra);
  if (writeSlots === null || writeSlots.includes('lastDSaveInfo')) gs.lastDSave = rop6LastDSaveInfo(gs, savedAtMs);
  const d = saveRoP6DData(gs);
  const a = saveRoP6AFile(gs);
  const live = {
    format: ROP6_SAVE_FORMAT,
    savedAtMs,
    d: bytesToB64(d),
    a: bytesToB64(a),
    aGeometry: rop6AGeometry(gs),
    vm: bytesToB64(vmBlob),
    vmFormat: ROP6_PLAY_POS_FORMAT,
    // [p6-AJ] the PORT epi lane (see ROP6_GS_EPI_STATE_OFF's proof block: no
    // native file covers GS+0x32550; the engine re-delivers the state at login
    // through four server legs of SetEpiState @0x152e70). `n` = [GS+6] the
    // episode number, `s` = the 2-bit state array. Never a native byte.
    epi: { n: gs.epiNum | 0, s: bytesToB64(gs.epiStates) },
    // [p6-AO] the bigGoal WORDS the PORT wrote (InitCurBigGoal's -1 legs +
    // op220's positive str @0x152e26 [p6-AS]), only while they differ from
    // fresh zeros — the native carry is the K
    // lane's own 0x320 bytes, and the port's kData is an opaque carrier it
    // never re-encodes, so the changed words ride here (the `epi` precedent).
    ...(rop6BigGoalDirty(gs) ? { bg: bytesToB64(new Uint8Array(gs.bigGoal.buffer, gs.bigGoal.byteOffset, gs.bigGoal.byteLength)) } : {}),
    // [p6-AS] the CLEAR pool bytes the port wrote (op220/op223 latch them) —
    // only while they differ from fresh zeros. The native carry is the K
    // lane's own 0x2ef bytes @GS+0x31663 (@0x151836), and the port's kData is
    // an opaque carrier it never re-encodes, so the pool rides here (the `bg`
    // precedent). The goal-state pool @0x31374 rides the D payload's own
    // 0x2ef leg (SaveDData @0x153be2 — synced, gate AV1l DEFECT 1).
    ...(rop6ClearGoalsDirty(gs) ? { cg: bytesToB64(gs.clearGoals) } : {}),
    // [p6-AS step 6] H-CB1: the SUMMARY pool bits the port wrote (op200
    // first-sets) + the co-carried maxEpi word — only while the bits differ
    // from fresh zeros. The native carry is the K lane's own 0x3f bytes
    // @GS+0x32966 (@0x151850), and the port's kData is an opaque carrier it
    // never re-encodes, so the pool rides here (the `cg` precedent). GS+8 is
    // in NO save leg — max is raise-only and moves only with a bit set, so
    // co-carrying it is exactly max-over-set-bits (handoff: P6-CG's kData
    // decode will mirror native spans on load; until then native-K unlocks
    // stay opaque, like clearGoals).
    ...(rop6SummaryDirty(gs) ? { sum: { b: bytesToB64(gs.summaryBits), m: gs.summaryMaxEpi | 0 } } : {}),
    // [p6-AS step 6] H-CC2: the EXTRA pools the port wrote (op111/112/198
    // first-sets + collection releases) — only while they differ from fresh
    // zeros. The native carry is the K lane's own 0x99 bytes @GS+0x31c0a
    // (@0x151822); same opaque-kData precedent as `sum`.
    ...(rop6ExtraDirty(gs) ? { ext: gs.extra.map((p) => bytesToB64(p)) } : {}),
    // [p6-AS step 8] the offline server's snapshot string (P6-EA serialize;
    // NO native lane — the server is the bridge). Only while non-null: a
    // fresh (never-exchanged) server needs no carry, and envelopes written
    // before this step load with a fresh server.
    ...rop6SerializePortKCarry(gs),
    // [p6-AO round 10] the CHARACTER pools (op106's writes) as the NATIVE K
    // profile section — only while dirty (fresh = zeros, and a missing `cp`
    // keeps fresh/zeroed pools, never a throw).
    ...(rop6CharPoolsDirty(gs) ? { cp: bytesToB64(rop6EncodeCharProfile(gs)) } : {}),
    // [p6-AO round 10] the live inventory when the loop passes it (27 bytes,
    // Item::SaveInven @0x14def0's shape: 9 x (i16LE id + u8 first-flag);
    // fresh-empty sessions pass nothing and the key stays absent).
    ...(extra.inv instanceof Uint8Array && extra.inv.length === 27 ? { inv: bytesToB64(extra.inv) } : {}),
    // [p6-RS] the D tail's Map leg (Map+8, Map+0xc — SaveDData @0x1eff7c/
    // @0x1eff8e) when the loop passes it; absent = a pre-RS envelope.
    ...(extra.map ? { map: bytesToB64(rop6EncodeMapTail(extra.map)) } : {}),
    // [p6-SF2] the D span's script bank (SaveScpVariable @0x18ec85) when
    // the loop passes a DIRTY one (an Int32Array(32) with a nonzero slot;
    // the `inv`/`cp` dirty precedent — absent = fresh zeros = a pre-SF2
    // envelope, and the load side reads both as the all-zero bank).
    ...(rop6VarsDirty(extra.vars) ? { vars: bytesToB64(rop6EncodeVars(extra.vars)) } : {}),
  };
  // [P6-C01] the native Save-case dispatch (see ROP6_SAVE_CASES). `prior`
  // is the stored envelope object (writeRoP6Save supplies it).
  // [audit-fix muse A-03] a present-but-unknown case is refused by name:
  // native Save compares the case against 9 and writes NOTHING above it
  // (cmp r5,#9 @0x1f0c44 / bhi @0x1f0c46), so degrading to the legacy
  // full serialise would re-open the C01 overwrite. `saveCase` is a
  // port-internal enum (never external input), so the codec refuses it
  // like every other out-of-range lane value.
  if (extra.saveCase !== undefined && !rop6SaveCaseDef(extra.saveCase)) {
    fail(`rop6 save case ${String(extra.saveCase)} outside 0..9 (GameUtilSave::Save @0x1f0c44 writes nothing there)`);
  }
  // [P6-C09] `prior` is the stored envelope in ANY accepted shape; it is
  // normalised to v2 so the other episodes' D files ride along untouched. A
  // corrupt/foreign prior counts as none (the read side refuses it by name).
  let prior = null;
  if (extra.prior && typeof extra.prior === 'object') {
    try { prior = rop6NormalizeSaveEnvelope(extra.prior); } catch { prior = null; }
  }
  // The D file this write targets: Save case 0 = SaveDFile(11, ldrsb [GS+0xa])
  // @0x1f0c86-0x1f0c92 -> GetNewFileName(1, epi) @0x1ef81c.
  const dName = rop6DFileName(gs.epiNum);
  const recordOf = (flat) => {
    const rec = {};
    for (const key of ROP6_D_RECORD_KEYS) if (flat[key] !== undefined) rec[key] = flat[key];
    return rec;
  };
  const joinLive = (flat) => {
    const out = { format: ROP6_SAVE_FORMAT };
    for (const key of Object.keys(flat)) {
      if (key === 'format' || ROP6_D_RECORD_KEYS.includes(key)) continue;
      out[key] = flat[key];
    }
    out.dFiles = { ...(prior ? prior.dFiles : {}), [dName]: recordOf(flat) };
    return out;
  };
  const caseDef = rop6SaveCaseDef(extra.saveCase)
    ?? (Array.isArray(extra.saveASlots) ? { writeD: false, aSlots: extra.saveASlots } : null);
  // No case (host/legacy writers): the historical full serialise of the live
  // episode's file; every other episode's file is kept.
  if (!caseDef) return joinLive(live);
  const priorABytes = () => {
    if (prior && typeof prior.a === 'string') {
      try { return b64ToBytes(prior.a); } catch { return null; }
    }
    return null;
  };
  const storedA = priorABytes();
  const mergedA = mergeRoP6ASlots(gs, a, storedA ?? freshRoP6ABytes(gs), caseDef.aSlots,
    storedA ? prior.aGeometry : live.aGeometry);
  const installA = (env) => {
    env.a = bytesToB64(mergedA.bytes);
    if (mergedA.geometry) env.aGeometry = mergedA.geometry;
    else delete env.aGeometry;
  };
  if (caseDef.writeD) {
    // Cases 0/1: D from live + fresh savedAtMs (the live envelope), and
    // only the case's A slots refresh — the rest of the A file (and the
    // K carries when slot k is not written) stays as stored. With no
    // usable stored A, the merge runs over the zeroed fresh container
    // (SaveAData's absent-file leg @0x1f0a26): case 1 then creates no
    // A data at all and case 0 writes exactly A{3,4,6}. [P6-C09] Only the
    // live episode's d_%03d record is replaced; the other files are kept.
    installA(live);
    if (!caseDef.aSlots.includes('k')) keepPriorKCarries(live, prior);
    return joinLive(live);
  }
  // A-only cases 2..9: every D file (payload, position/Map/vars/Item tails
  // and savedAtMs) is carried verbatim; only the case's A slots (plus the
  // K carries when slot k is among them) refresh from live.
  if (!prior) {
    // No stored envelope: no D file exists on the device either, so the
    // write lands as an A-only envelope (no dFiles) — options/K/tutorial
    // persist, but no Continue checkpoint is created.
    const env = {
      format: ROP6_SAVE_FORMAT,
      a: bytesToB64(mergedA.bytes),
      aGeometry: mergedA.geometry,
      dFiles: {},
    };
    if (caseDef.aSlots.includes('k')) takeLiveKCarries(env, live);
    if (typeof gs.netServer === 'string' && gs.netServer.length) env.srv = gs.netServer;
    return env;
  }
  const env = { ...prior };
  installA(env);
  if (caseDef.aSlots.includes('k')) takeLiveKCarries(env, live);
  // The server snapshot has no native lane (the bridge owns it); every
  // landed port write carries the loop's fresh snapshot, as before.
  if (typeof gs.netServer === 'string' && gs.netServer.length) env.srv = gs.netServer;
  return env;
}

function rop6AnyNonZero(bytes) {
  for (let i = 0; i < bytes.length; i += 1) if (bytes[i] !== 0) return true;
  return false;
}

/** [p6-AO] true when any bigGoal word left fresh zero (port-side writers:
 *  InitCurBigGoal's -1 clears + op220's positive str @0x152e26 [p6-AS]). */
export function rop6BigGoalDirty(gs) {
  for (let i = 0; i < gs.bigGoal.length; i += 1) if (gs.bigGoal[i] !== 0) return true;
  return false;
}
/** [p6-AS] true when any clear-pool byte left fresh zero (an op220/op223 latch). */
export function rop6ClearGoalsDirty(gs) {
  for (let i = 0; i < gs.clearGoals.length; i += 1) if (gs.clearGoals[i] !== 0) return true;
  return false;
}
/** [p6-AO round 10] the native K profile-section sizes (mallocs @0x15162c /
 *  @0x151658: pool + the +1 slack byte). countA = GetCharCnt @0x151618
 *  (SET_13 rows, 59 shipped -> A = 8); countB = GetCharProfileCnt @0x151644
 *  (SET_14 rows, 597 shipped -> B = 150). */
export function rop6CharPoolBytes(countA) { return ((countA | 0) >> 3) + 1; }
export function rop6CharProfileBytes(countB) { return ((countB | 0) >> 2) + 1; }
/** [p6-AO round 10] true when any char-pool byte left fresh zero (an op106 write). */
export function rop6CharPoolsDirty(gs) {
  for (let i = 0; i < gs.charBits.length; i += 1) if (gs.charBits[i] !== 0) return true;
  for (let i = 0; i < gs.charProfile.length; i += 1) if (gs.charProfile[i] !== 0) return true;
  return false;
}
/** [p6-AO round 10] encode the K profile section NATIVELY: [i32 countA][A
 *  bytes poolA][i32 countB][B bytes poolB] (SaveSwitchCharProfile @0x151714:
 *  Int32ToByte_LE @0x193ee0 @0x151734/@0x15176c, memcpy poolA @0x151754,
 *  memcpy poolB @0x15178a; total = SaveSize = A+8+B @0x151a5c-5e). */
export function rop6EncodeCharProfile(gs) {
  const a = gs.charCount | 0;
  const b = gs.profileCount | 0;
  const na = rop6CharPoolBytes(a);
  const nb = rop6CharProfileBytes(b);
  const out = new Uint8Array(8 + na + nb);
  writeI32LE(out, 0, a);
  out.set(gs.charBits.subarray(0, na), 4);
  writeI32LE(out, 4 + na, b);
  out.set(gs.charProfile.subarray(0, nb), 8 + na);
  return out;
}
/** [p6-AO round 10] decode a `cp` section back into gs (counts + pools).
 *  Fail-closed: a length mismatch keeps the store untouched and returns
 *  false (never a throw — same tolerance as the `bg`/`cg` lanes). */
export function rop6DecodeCharProfile(gs, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 8) return false;
  const a = readI32LE(bytes, 0);
  const na = rop6CharPoolBytes(a);
  if (!Number.isInteger(a) || a < 0 || bytes.length < 8 + na) return false;
  const b = readI32LE(bytes, 4 + na);
  const nb = rop6CharProfileBytes(b);
  if (!Number.isInteger(b) || b < 0 || bytes.length !== 8 + na + nb) return false;
  gs.charCount = a;
  gs.profileCount = b;
  gs.charBits = new Uint8Array(na);
  gs.charBits.set(bytes.subarray(4, 4 + na));
  gs.charProfile = new Uint8Array(nb);
  gs.charProfile.set(bytes.subarray(8 + na, 8 + na + nb));
  return true;
}
/** [p6-AS step 6] H-CB1: true when any summary-pool byte left fresh zero (an op200 first-set). */
export function rop6SummaryDirty(gs) {
  for (let i = 0; i < gs.summaryBits.length; i += 1) if (gs.summaryBits[i] !== 0) return true;
  return false;
}
/** [p6-AS step 6] H-CC2: true when any Extra-pool byte left fresh zero (an op111/112/198 first-set or a collection release). */
export function rop6ExtraDirty(gs) {
  for (const pool of gs.extra) for (let i = 0; i < pool.length; i += 1) if (pool[i] !== 0) return true;
  return false;
}

/** [p6-AO round 10] the continue stamp the hub prints, RE-DERIVED (the
 *  step-7 "unmapped %s weekday" is REFUTED — there is no weekday). The device
 *  formats u64 GS+0x34258 (GetLastSaveEpiNumAndClear @0x153474: exists byte
 *  @+0x3424f = the RETURN @0x1534a2, epi u32 @+0x34250 @0x153480, clear byte
 *  @+0x34254 @0x153496, stamp u64 @+0x34258 @0x1534a4-4c ldm) via
 *  "%.2d.%.2d.%.2d %s %.2d:%.2d" @0x7b23f8 (NUL @0x7b2413): the u64 is
 *  MILLISECONDS (MainMenu divides by the u64 1000 @0x1916c2-@0x1916d8 via
 *  int64 /= @0x190914, then blx @0x10e230 = localtime — the struct tm fields
 *  land at +4/+8/+0xc/+0x10/+0x14 = min/hour/mday/mon/year @0x1916e8-708),
 *  and the %s is "AM" @0x7b23e8 / "PM" @0x7b23ec (byte-read; the lr
 *  literals @0x191712/@0x1918b4 resolve to exactly those bytes), chosen by
 *  hour>11 (@0x1916ec cmp / @0x19170a ble): 12-hour r7 (0 -> 12 @0x191700-04),
 *  YY = year-100 (@0x1916fe), MM = mon+1 (@0x191706), DD = mday, mm = min,
 *  inner sprintf @0x191724, outer sprintf @0x19174e with the SET_07 row-76
 *  string (bl @0x1922ac) and epi+1 (@0x191744-48). `rop6-stamp-weekday-
 *  unmapped` is RETIRED. The port envelope keeps the write instant as
 *  `savedAtMs` (ms epoch — EXACTLY the native u64 unit, no conversion).
 *  Non-finite input -> '' (the hub's `save.stamp` default for envelopes
 *  written before the stamp round). */
export function rop6ContinueStamp(savedAtMs) {
  if (!Number.isFinite(savedAtMs)) return '';
  const d = new Date(savedAtMs);
  if (!Number.isFinite(d.getTime())) return '';
  const p2 = (n) => String(n).padStart(2, '0');
  const h24 = d.getHours();
  const ap = h24 > 11 ? 'PM' : 'AM'; // @0x1916ec cmp r1,#0xb / @0x19170a ble
  let h12 = h24 > 11 ? h24 - 12 : h24; // it-gt/it-le @0x1916f0-fc
  if (h12 === 0) h12 = 12; // @0x191700-04
  return `${p2(d.getFullYear() % 100)}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${ap} ${p2(h12)}:${p2(d.getMinutes())}`;
}

/** Install an envelope back into a fresh store. Returns { gs, vm }.
 *  [p6-AS step 7] H-CG1: `opts.into` installs into the LIVE store instead
 *  (the menu-load leg's memcpy-into-singleton shape), and `opts.aSlots`
 *  restricts the A lanes (the load leg passes ['k'] — A{3} only @0x19c9ce).
 *  [P6-C09] `opts.epi` selects WHICH episode's D file installs (the
 *  EpisodeMenu Continue = Load(1,row) @0x1d99fe); absent = the K-lane
 *  episode (MainMenu Continue / in-game Load = Load(1,-1) @0x1e2d4c).
 *  The result also carries `epi`, `dName`, `dBytes` (the decoded D payload,
 *  null without a file) and `dLegacy` (a record migrated from a v1 slot). */
function rop6InstallKGoalCarries(gs, env, kInto) {
  if (typeof env.bg !== 'string' && kInto && gs.kData.length < 8 + 0x320) gs.bigGoal.fill(0);
  if (typeof env.bg === 'string') {
    const bg = b64ToBytes(env.bg);
    if (bg.length === 4 * ROP6_BIGGOAL_WORDS) {
      gs.bigGoal.set(new Int32Array(bg.buffer, bg.byteOffset, ROP6_BIGGOAL_WORDS));
    }
  }
  if (typeof env.cg !== 'string' && kInto) gs.clearGoals.fill(0);
  if (typeof env.cg === 'string') {
    const cg = b64ToBytes(env.cg);
    if (cg.length === ROP6_GOAL_POOL_BYTES) gs.clearGoals.set(cg);
  }
  if (!(env.sum && typeof env.sum === 'object' && typeof env.sum.b === 'string') && kInto) gs.summaryBits.fill(0);
  if (env.sum && typeof env.sum === 'object' && typeof env.sum.b === 'string') {
    const bits = b64ToBytes(env.sum.b);
    if (bits.length === ROP6_SUMMARY_POOL_BYTES) gs.summaryBits.set(bits);
    if (Number.isInteger(env.sum.m)) gs.summaryMaxEpi = env.sum.m;
  }
}

function rop6InstallKExtraAndProfile(gs, env, kInto) {
  if (!Array.isArray(env.ext) && kInto) for (const pool of gs.extra) pool.fill(0);
  if (Array.isArray(env.ext)) {
    for (let k = 0; k < ROP6_EXTRA_KINDS; k += 1) {
      if (typeof env.ext[k] === 'string') {
        const pool = b64ToBytes(env.ext[k]);
        if (pool.length === ROP6_EXTRA_POOL_BYTES) gs.extra[k].set(pool);
      }
    }
  }
  if (typeof env.cp === 'string' && env.cp.length) {
    rop6DecodeCharProfile(gs, b64ToBytes(env.cp));
  } else if (kInto) {
    gs.charBits.fill(0);
    gs.charProfile.fill(0);
  }
}

function rop6InstallKCarries(gs, env, kInto) {
  if (env.epi && typeof env.epi === 'object') {
    if (Number.isInteger(env.epi.n)) gs.epiNum = env.epi.n | 0;
    if (typeof env.epi.s === 'string' && env.epi.s.length === ((ROP6_EPI_STATE_BYTES + 2) / 3 | 0) * 4) {
      const st = b64ToBytes(env.epi.s);
      if (st.length === ROP6_EPI_STATE_BYTES) gs.epiStates.set(st);
    }
  }
  rop6InstallPortKCarry(gs, env, kInto);
  rop6InstallKGoalCarries(gs, env, kInto);
  rop6InstallKExtraAndProfile(gs, env, kInto);
}

function rop6DecodeSaveEnvelope(input, opts) {
  const norm = rop6NormalizeSaveEnvelope(input);
  const epiSel = rop6ResolveEpisode(norm, opts.epi);
  const dName = rop6DFileName(epiSel);
  const env = rop6SlotViewOf(norm, epiSel);
  const dLegacy = Boolean(norm.dFiles[dName]?.legacy);
  const dBytes = typeof env.d === 'string' && env.d.length ? b64ToBytes(env.d) : env.d;
  const a = typeof env.a === 'string' ? b64ToBytes(env.a) : env.a;
  if (!(a instanceof Uint8Array)) fail('envelope.a missing');
  const geometry = rop6StoredAGeometry(a, env.aGeometry);
  const gs = opts.into ?? createRoP6GameSwitch({
    ...opts,
    charCount: opts.charCount ?? geometry?.charCount,
    kSize: opts.kSize ?? geometry?.kLen,
  });
  return { norm, epiSel, dName, env, dLegacy, dBytes, a, geometry, gs };
}

function rop6DecodeCarriedTails(env) {
  // [p6-AO round 10] the carried inventory (27 bytes, Item::LoadInven
  // @0x14df34's shape) rides back out for the LOOP (the session owns the
  // Item singleton, not the store — installRoP6Save only decodes it).
  // Fail-closed: a corrupt (length != 27) `inv` and a missing key both
  // return null (= fresh-empty). The u8 flag normalizes to (b==1)?1:0
  // HERE (the ==1 idiom @0x14df64-6a, no remap — trap #1 read).
  let inv = null;
  if (typeof env.inv === 'string' && env.inv.length) {
    try { // [p6-INV] V-K-INV must-fix: illegal base64 fails closed (null = fresh-empty) like map/vars, never a throw
      const raw = b64ToBytes(env.inv);
      if (raw.length === 27) {
        inv = new Uint8Array(raw);
        for (let s = 0; s < 9; s += 1) inv[s * 3 + 2] = inv[s * 3 + 2] === 1 ? 1 : 0;
      }
    } catch { inv = null; }
  }
  // [p6-RS] the carried Map leg (LoadDData @0x1f0398/@0x1f03b2) rides back
  // out for the HOST's continue (the Map singleton is the loop's lastMap,
  // not the store). Missing (pre-RS envelope) or corrupt -> null: the host
  // then resumes the legacy way, named — never a throw.
  let map = null;
  if (typeof env.map === 'string' && env.map.length) {
    try { map = rop6DecodeMapTail(b64ToBytes(env.map)); } catch { map = null; }
  }
  // [p6-SF2] the carried script bank (LoadScpVariable @0x18ec4d) rides back
  // out for the LOOP (the bank is the session's sc.global, not the store).
  // Missing (pre-SF2 envelope) or corrupt -> null (= the legacy all-zero
  // bank); never a throw.
  let vars = null;
  if (typeof env.vars === 'string' && env.vars.length) {
    try { vars = rop6DecodeVars(b64ToBytes(env.vars)); } catch { vars = null; }
  }
  return { inv, map, vars };
}

export function installRoP6Save(input, opts = {}) {
  const { norm, epiSel, dName, env, dLegacy, dBytes, a, geometry, gs } = rop6DecodeSaveEnvelope(input, opts);
  // [P6-C01] `d: null` is an A-only envelope (a native Save case 2..9 on a
  // session with no D file yet): the A lanes install and the D lane stays
  // fresh, exactly like LoadDFile's missing-file leg. `hasD` reports the
  // D checkpoint's existence (IsExistContinueFile @0x1efbcc is a
  // D-existence predicate, not an A one).
  const hasD = dBytes instanceof Uint8Array && dBytes.length > 0;
  if (hasD) loadRoP6DData(gs, dBytes);
  const aRead = loadRoP6AFile(gs, a, opts.aSlots ?? null, geometry ? rop6AShape(geometry.kLen, geometry.charCount) : gs);
  // [P6-C02] LoadKData @0x1a2688 memcpys EVERY K span into the live singleton.
  // Only install K-lane carries and charProfile when `opts.aSlots` includes 'k'
  // (or is omitted), so non-K partial reloads never clobber live K/charProfile state.
  const loadK = !opts.aSlots || opts.aSlots.includes('k');
  const kInto = Boolean(opts.into) && loadK;
  if (loadK) rop6InstallKCarries(gs, env, kInto);
  // [P6-C08] LoadLastDSaveInfo runs only when this install reads A slot 4 (the boot's Load(5)); Load case 1's
  // K-only install (aSlots ['k'], LoadAData(3) @0x1f0de6) leaves the runtime record alone.
  if (!opts.aSlots || opts.aSlots.includes('lastDSaveInfo')) rop6LoadLastDSaveInfo(gs, norm, aRead.includes('lastDSaveInfo'));
  const vm = typeof env.vm === 'string' ? b64ToBytes(env.vm) : (env.vm ?? new Uint8Array(0));
  // [p6-AS step 7] H-CI3: the envelope's write instant rides back out for the
  // hub's continue line (pre-stamp envelopes keep savedAtMs null, stamp '').
  const savedAtMs = Number.isFinite(env.savedAtMs) ? env.savedAtMs : null;
  const { inv, map, vars } = rop6DecodeCarriedTails(env);
  return {
    gs, vm, savedAtMs, stamp: savedAtMs === null ? '' : rop6ContinueStamp(savedAtMs), inv, map, vars, hasD, aPresent: gs.aSlotsPresent ?? null,
    epi: epiSel, dName, dBytes: hasD ? dBytes : null, dLegacy, // [P6-C09] which episode's file this was + its decoded payload
  };
}

/** [P6-C09] The stored envelope as a normalised v2 object, or null (missing /
 *  not JSON / foreign format / unnormalisable). Never throws. */
function rop6ReadStoredNormalized(storage) {
  try {
    const raw = storage && typeof storage.getItem === 'function' ? storage.getItem(`${ROP6_SAVE_NS}save`) : null;
    if (raw === null || raw === undefined) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.format !== ROP6_SAVE_FORMAT_V1 && parsed.format !== ROP6_SAVE_FORMAT)) return null;
    return rop6NormalizeSaveEnvelope(parsed);
  } catch {
    return null;
  }
}

/** Write to injected localStorage-like storage (never a direct reference).
 *  [p6-AO round 10] `extra` carries the session-side `inv` (see serialize).
 *  [P6-C01] with `extra.saveCase`/`extra.saveASlots` the stored envelope is
 *  read back first and handed to the serialise as `prior`, so an A-only
 *  case merges into it instead of replacing the D checkpoint. A corrupt or
 *  foreign stored value counts as no prior (the read side already refuses
 *  it by name).
 *  [P6-C09] The stored envelope is ALWAYS read back (also for a no-case
 *  write): the write replaces only the live episode's d_%03d record and every
 *  other episode's D file stays. */
export function writeRoP6Save(storage, gs, vmBlob, savedAtMs = Date.now(), extra = {}) {
  if (!storage || typeof storage.setItem !== 'function') fail('storage needs setItem');
  const key = `${ROP6_SAVE_NS}save`;
  const prior = rop6ReadStoredNormalized(storage);
  const env = serializeRoP6Save(gs, vmBlob, savedAtMs, { ...extra, prior });
  storage.setItem(key, JSON.stringify(env));
  // [P6-C08] SaveLastDSaveInfo's tail (SetLastSaveEpiNumAndClear(1, ...) @0x1f06c2) follows the landed slot-4 write
  const writeSlots = rop6WriteASlots(extra);
  if (writeSlots === null || writeSlots.includes('lastDSaveInfo')) rop6NoteLastDSave(gs, env);
  return [key];
}

/** Read the key `writeRoP6Save` wrote. Missing -> { gs:null }.
 *  [P6-C09] `opts.epi` picks the episode's D file (default: the K-lane episode). */
export function readRoP6Save(storage, opts = {}) {
  if (!storage || typeof storage.getItem !== 'function') fail('storage needs getItem');
  const key = `${ROP6_SAVE_NS}save`;
  const raw = storage.getItem(key);
  if (raw === null || raw === undefined) return { gs: null, vm: null, missing: key, savedAtMs: null, stamp: '', inv: null, map: null, vars: null, hasD: false, aPresent: null, epi: null, dName: null, dBytes: null, dLegacy: false };
  let env;
  try { env = JSON.parse(raw); } catch { fail(`key ${key} is not JSON`); }
  if (!env || (env.format !== ROP6_SAVE_FORMAT_V1 && env.format !== ROP6_SAVE_FORMAT)) fail(`key ${key} format ${String(env?.format)} is foreign`);
  const { gs, vm, savedAtMs, stamp, inv, map, vars, hasD, aPresent, epi, dName, dBytes, dLegacy } = installRoP6Save(env, opts);
  return { gs, vm, missing: null, savedAtMs, stamp, inv: inv ?? null, map: map ?? null, vars: vars ?? null, hasD, aPresent, epi, dName, dBytes, dLegacy }; // [p6-RS] map = the D tail's Map leg (null on pre-RS envelopes) // [p6-SF2] vars = the script bank (null on pre-SF2 envelopes) // [P6-C01] hasD = a D checkpoint exists // [audit-fix] aPresent = written A slots (LoadAData flags) // [P6-C09] epi/dName/dBytes/dLegacy = the episode's D file
}

/** [P6-C09] The episodes whose D file exists as a Continue file: the sorted
 *  episode numbers of every `dFiles` record that carries a D payload under a
 *  device name (`d_%03d`) — IsExistContinueFile @0x1efbcc applied to every
 *  episode. Never throws; missing / corrupt -> []. */
export function readRoP6SaveContinueEpis(storage) {
  const norm = rop6ReadStoredNormalized(storage);
  if (!norm) return [];
  const out = [];
  for (const [name, rec] of Object.entries(norm.dFiles)) {
    const n = rop6DFileEpisode(name);
    if (n !== null && rop6RecordHasD(rec)) out.push(n);
  }
  return out.sort((x, y) => x - y);
}
/** [P6-C08] GameUtilSave::DeleteDFile(epi, false) @0x1efa40 as SetSwitchClear calls it (@0x198ca6-0x198cae):
 *  DeleteFileName(GetFileName(1,epi)) @0x1efa4c/@0x1efa58 (the old d_014_%03d — the port never has one) and, since
 *  r2 = 0 (cbz r6 @0x1efa62), DeleteFileName(GetNewFileName(1,epi)) @0x1efa6c/@0x1efa7a. NOT lock-gated (no
 *  +0x36 read). The port removes dFiles[d_%03d] with ONE setItem of the envelope: the shared A lanes, every port
 *  carry and every other episode's record stay byte-identical (a v1 envelope migrates to v2 like any write).
 *  Never throws. { removed:true, dName } | { removed:false, dName, skip } (no envelope / foreign or corrupt value /
 *  no such file: nothing written) | { removed:false, dName, refusal } (no storage / read or write threw). */
export function removeEpisodeCheckpoint(storage, epi) {
  const dName = rop6DeleteDFileName(epi);
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    return { removed: false, dName, refusal: 'rop6-delete-d-no-storage' };
  }
  const key = `${ROP6_SAVE_NS}save`;
  let raw;
  try { raw = storage.getItem(key); } catch (err) {
    return { removed: false, dName, refusal: `rop6-delete-d-read-failed:${String(err?.message ?? err).slice(0, 80)}` };
  }
  if (raw === null || raw === undefined) return { removed: false, dName, skip: 'rop6-delete-d-no-envelope' };
  const norm = rop6ReadStoredNormalized(storage);
  if (!norm) return { removed: false, dName, skip: 'rop6-delete-d-foreign-envelope' };
  if (!Object.prototype.hasOwnProperty.call(norm.dFiles, dName)) return { removed: false, dName, skip: 'rop6-delete-d-no-file' };
  const dFiles = { ...norm.dFiles };
  delete dFiles[dName];
  try {
    storage.setItem(key, JSON.stringify({ ...norm, dFiles }));
  } catch (err) {
    return { removed: false, dName, refusal: `rop6-delete-d-write-failed:${String(err?.message ?? err).slice(0, 80)}` };
  }
  return { removed: true, dName };
}

/** [p6-RS] Read ONLY the stored Map leg (no store install): the loop's
 *  unarmed writes carry it forward (the D file a hub-time A-lane save never
 *  rewrites). Missing / foreign / corrupt -> null; never throws.
 *  [P6-C09] `epi` picks the episode's D file (default: the K-lane episode). */
export function readRoP6SaveMapTail(storage, epi = null) {
  try {
    const norm = rop6ReadStoredNormalized(storage);
    if (!norm) return null;
    const env = rop6SlotViewOf(norm, rop6ResolveEpisode(norm, epi));
    if (typeof env.map !== 'string' || !env.map.length) return null;
    return rop6DecodeMapTail(b64ToBytes(env.map));
  } catch {
    return null;
  }
}

/** [p6-SF2] Read ONLY the stored script bank (no store install): op116
 *  (A-only) writes carry it forward verbatim (the RS map-tail precedent).
 *  Missing / foreign / corrupt -> null; never throws. [P6-C09] per episode. */
export function readRoP6SaveVarsTail(storage, epi = null) {
  try {
    const norm = rop6ReadStoredNormalized(storage);
    if (!norm) return null;
    const env = rop6SlotViewOf(norm, rop6ResolveEpisode(norm, epi));
    if (typeof env.vars !== 'string' || !env.vars.length) return null;
    return rop6DecodeVars(b64ToBytes(env.vars));
  } catch {
    return null;
  }
}

/** [p6-KINV] Read ONLY the stored Item span (no store install): A-lane writes
 *  (OptionMenu case 3 @0x1cb9f2 + op116 case 2 @0x1f0cb0 write A only — the D
 *  file keeps its Item span) carry it forward verbatim (the RS map-tail
 *  precedent). Missing / foreign / corrupt -> null; never throws. The u8 flag
 *  normalizes to (b==1)?1:0 HERE (sub+rsbs+adc @0x19e78c-98 inside
 *  Item::LoadInven @0x19e75c). [P6-C09] per episode. */
export function readRoP6SaveInvTail(storage, epi = null) {
  try {
    const norm = rop6ReadStoredNormalized(storage);
    if (!norm) return null;
    const env = rop6SlotViewOf(norm, rop6ResolveEpisode(norm, epi));
    if (typeof env.inv !== 'string' || !env.inv.length) return null;
    const bytes = b64ToBytes(env.inv);
    if (bytes.length !== 27) return null;
    const out = new Uint8Array(bytes);
    for (let s = 0; s < 9; s += 1) out[s * 3 + 2] = out[s * 3 + 2] === 1 ? 1 : 0;
    return out;
  } catch {
    return null;
  }
}
