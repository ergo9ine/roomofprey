/** RoP5 (회색도시) save codec: `GameUtilSave` slots + lane maps + storage keys.
 *
 * Pure codec. The native side keeps three save files under the documents dir
 * (`SaveFile`/`LoadFile` @0x18986c/@0x1898c2), all addressed by
 * `GetFileName(slot, arg)` @0x189a85 (slot 0/1/2 = a/b/dg; names embed the
 * Kakao USN u64 and, for dg, the chapter `%03d`):
 * - SfA (`a_030_<usn>`, 1702454 B): 15 flag-prefixed sub-slots. Sub-slot
 *   offsets come from `FindSfAOffset` @0x189a09 (1 flag byte + payload):
 *   0 OptData 5B, 1 EGame 153471B, 2 DCompare 30B, 3 KGame 999B, 4 User
 *   13239B, 5..14 EGame 153471B each. Total == `GetSfFileSize(0)` =
 *   `FindSfAOffset(15)` = 1702454 (verified by summation in tests).
 * - SfB (`b_030_<usn>`, 153479 B per chapter): `FindSfBOffset` @0x189a50 is
 *   chapter*153479; each record = 1 flag byte + `MakeDGameData` (8-byte
 *   stamp + the 153470-byte EandD payload). Written by `SaveSfBFile`
 *   @0x18ad01 via `SaveDFirstGameData` @0x18acb5 (skips when flag==1 and
 *   the chapter's save-done flag is set).
 * - SfDg (`dg_030_<ch>_<usn>`, 153478 B): `MakeDGameData` at +0, no flag
 *   byte (`SaveSfDgFile` @0x18abad, size literal 0x25786 @0x18ac04).
 * - `ua` (4 B): one LE u32 = GameSwitch+0x2c1c4, the user-agreements
 *   version (`SaveUserAgreementsData` @0x18b2a5 / `Load...` @0x18b3bd;
 *   fresh 0 via `InitUserAgreementsVer` @0x119f55). The pack ships a 4-byte
 *   `ua` entry (u32 2) — plausibly the seed content (UNCONFIRMED).
 *
 * The EandD payload (153470 B, `SaveEandDGameData` @0x189df5 /
 * `LoadEandDGameData` @0x18a401, entered at +8 past the stamp by
 * `MakeDGameData` @0x18ab60) is fully mapped below: every byte is either a
 * proven scalar (width + writer cite) or an opaque span (exact offset/size
 * + memcpy source). The map sums to exactly 153470 (test-pinned); the
 * voice bus is NOT persisted (save loop runs fp=0..1 only, BGM 1ch + FX
 * 3ch — the `cmp fp,#2; bne` @0x189fc8 exits before bus 2).
 *
 * Encoding: little-endian scalars via `GameUtilUtil::Int{16,32,64}ToByte_LE`
 * (@0x18c84c/@0x18c82c/@0x18c752), raw `memcpy` spans, one flag byte per
 * slot/record (1 = present; load derives `uninitialized = (flag==0)` and
 * re-saves fresh memory over it — see `LoadSfAFile` @0x18b098).
 *
 * When the game writes/reads (`SaveDataType` @0x18b308 / `LoadDataType`
 * @0x18b408; both gated on GameSwitch+0x27 == 0, else init-only):
 * save 0 = chapter checkpoint (K + Dg(ch) + DCompare + User), 1 = options,
 * 2 = K-data, 3 = EGame slot 5+chapter (chapter<=9), 4 = user,
 * 5 = DCompare, 6 = agreements; load 0 = K + D-init + snapshot,
 * 1 = Dg(chapter), 2 = options, 3 = K, 4 = EGame slot, 5 = DCompare,
 * 6 = user, 7 = init K+D, 8 = agreements. Script opcodes driving them:
 * op83/op208 chapter-clear (save 2), op119 (save, dynamic type), op121
 * (save, dynamic), op122 (save 3, chapter-indexed), op120/op123 (load).
 *
 * Port storage (plan §9): namespace `roomofprey5.*`, one key per native
 * file/slot, JSON envelopes with base64 payloads (chunked codec below — no
 * Buffer, browser-safe). The ~11 MB+ multi-chapter footprint is backed
 * structurally by IndexedDB (`src/platform/adapters/storage-idb.js`,
 * synchronous in-memory mirror + durable IDB writes + first-boot migration of
 * pre-existing `localStorage` keys) so saves never hit the ~5 MB `localStorage`
 * ceiling.
 *
 * ROUND 5 (P5-P) additions — what the RUNNING game writes and what a play
 * position must carry:
 * - Write dispatch proven case-by-case (file maps `ROP5_SAVE_TYPES` /
 *   `ROP5_LOAD_TYPES`): SaveDataType(0) = SfaA[3] K + SfaDg(GameSwitch+0
 *   chapter) + SfaA[2] DCompare + SfaA[4] User, in that order
 *   (@0x18b343/@0x18b34f/@0x18b359/@0x18b389); type 1 = SfaA[0] (no flag gate,
 *   @0x18b35f); type 2 = SfaA[3] (@0x18b36d); type 3 = SfaA[5+arg], arg = s8
 *   command byte, REJECTS arg > 9 (@0x18b37b); type 4 = SfaA[4] (@0x18b389);
 *   type 5 = SfaA[2] with arg -1 (@0x18b38f); type 6 = `ua` (@0x18b3a1).
 *   Script/host write points (`rop5WritePointsForScriptOpcode` /
 *   `ROP5_HOST_WRITE_POINTS`): op83/op208 chapter-clear → type 2
 *   (@0x11117d/@0x112de8); op119 auto checkpoint → type 0 with the loading
 *   view + [state+0x11]=1 + net save119 (@0x11190b-@0x111943); op121 →
 *   type 2 + net save121 (@0x1119f5-@0x111a2d); op122 → type 3 ch=@8
 *   (@0x111aab-@0x111ab9); the in-game menu SAVE (CommonPopup type 0
 *   confirm) → type 0 in `_cusUIDraw__OnProcess` @0x12e2f9; SystemMenu
 *   back-to-main YES → type 4 @0x15242d; options close → type 1
 *   (@0x14dc22); main-menu construct → type 4 (@0x16009e).
 *   Reads: op120 → LoadDataType(1, 0) + SetLoadNextMap(-1) (@0x1119d8-e0);
 *   op123 → LoadDataType(4, s8@8) + SetLoadNextMap(-1) (@0x111ad6-f4;
 *   LoadSfAFile(5 + arg, 0) @0x18b4e6-fa, cmp r2,#9 @0x18b4ee); GameMenu
 *   LoadingBtn → SetDead(1) + LoadDataType(1,0) + SetGameState(4,1)
 *   (@0x149f98-ca).
 *   Chapter boot (RealRunNewGame @0x15184b-@0x15187b): new game →
 *   SetNewGame ([0x18]/[0x1c]/[0x1e] = -1, [0x24] = 0) + optional
 *   [0x14]/[0x18] args + [0x20] = -1 + LoadDataType(0) + LoadDataType(6);
 *   continue → LoadDataType(1) + LoadDataType(6). Both then
 *   SetGameState(3, 1).
 * - Gates: [GameSwitch+0x27] is the title guest flag (`CallBack_TitleGuestQuestQ`
 *   @0x1781be); every type returns @0x18b320 except 2, whose `GetFileName`
 *   @0x189b22 returns NULL. The second gate is `[cGameInGameState+0x2f]`
 *   (RunEnding @0x1517f0); NULL state reads 0 (@0x18b3ac-b0); types 0/2/3/4/5
 *   skip while [state+0x2f] != 0; types 1 and 6 ignore that byte.
 * - The engine NEVER persists the interpreter's block/cursor/call-stack:
 *   the EandD map above tiles all 153470 bytes with no such field, and the
 *   resume story is exactly (state_loadNextMap/state_defScriptOffset +
 *   scvars + audio slots) re-entered from the chapter head — `LoadField`
 *   @0x14f111 feeds the state scalars into the world map load and re-seeds
 *   defOffset from the loaded record (@0x14f145). The PORT play position
 *   (`ROP5_PLAY_POS_FORMAT`) therefore keeps the native lane fields AND a
 *   faithful VM section (block/PC/call-stack, the shape vm.js `state()`
 *   reports), so the port can resume mid-scene where the device restarts
 *   the chapter. Nothing here guesses native semantics for that section —
 *   it is labelled port-only.
 * - Mid-duck saves persist the ducked BGM volume (ChSetVolBgm @0x10ef45
 *   overwrites the +0x58 slot the sound lane reads @0x189f3a) — the
 *   audio section mirrors that, so a save taken while a voice speaks
 *   resumes ducked, like the device.
 *
 * MOVE-BACK NOTE: none — this module owns the save codec + keys; P5-H owns
 * boot orchestration (fresh-boot init values live in GameSwitch, not here).
 */

const fail = (msg) => {
  throw new Error(`rop5 save: ${msg}`);
};

/** Port storage namespace (plan §9; never the pack-1..4 keys). */
export const ROP5_SAVE_NS = 'roomofprey5.';

/** Envelope tag for save payloads. */
export const ROP5_SAVE_FORMAT = 'roomofprey5.save/1';

/** Exact native file/record sizes (derivation in the header comment). */
export const ROP5_SAVE_SIZES = Object.freeze({
  sfa: 1702454, // FindSfAOffset(15) @0x189a09
  bRecord: 153479, // FindSfBOffset stride 0x25787 @0x189a64
  dg: 153478, // literal 0x25786 @0x18ac04
  eandd: 153470, // EGame payload (Dg/B minus stamp/flag)
  agree: 4, // Int32 @0x18b2a5
});

/** SfA sub-slot payload sizes by subtype (`FindSfAOffset` @0x189a09). */
export const ROP5_SFA_SUBSIZES = Object.freeze({
  0: 4, 1: 153470, 2: 29, 3: 998, 4: 13238,
  5: 153470, 6: 153470, 7: 153470, 8: 153470, 9: 153470,
  10: 153470, 11: 153470, 12: 153470, 13: 153470, 14: 153470,
});

/** SfA sub-slot kind by subtype (save/load dispatch @0x18af82/@0x18b0a4). */
export const ROP5_SFA_SUBKINDS = Object.freeze({
  0: 'opt', 1: 'egame', 2: 'dcompare', 3: 'kgame', 4: 'user',
  5: 'egame', 6: 'egame', 7: 'egame', 8: 'egame', 9: 'egame',
  10: 'egame', 11: 'egame', 12: 'egame', 13: 'egame', 14: 'egame',
});

/** SfA sub-slot file offsets (1 flag byte + payload each, chained). */
export function rop5SfAOffset(sub) {
  if (!Number.isInteger(sub) || sub < 0 || sub > 15) {
    fail(`SfA subtype ${String(sub)} outside 0..15`);
  }
  let off = 0;
  for (let i = 0; i < sub; i += 1) off += 1 + ROP5_SFA_SUBSIZES[i];
  return off;
}

/**
 * Top-level lanes (pack-4 `ROP4_SAVED_LANES` shape): the named state groups
 * the codec carries. `UNKNOWN_*` lanes are exact-span opaque carriers whose
 * value semantics are unproven — never invented meanings.
 */
export const ROP5_SAVED_LANES = Object.freeze([
  'opt', // SfA/0: flag + vib/BG/Eff/Voice option bytes
  'dcompare', // SfA/2: chapter + compare bytes + main-menu clear effect
  'kgame', // SfA/3: K-game record (12 spans, GameSwitch sources)
  'user', // SfA/4: UserData record (11 spans: profile + 9 stage blocks)
  'egame', // SfA/1,5..14 + B + Dg: D-payloads (sparse by slot/chapter)
  'scvars', // D-payload: 32 script-var value words (SaveScpVariable)
  'sndEvt', // D-payload: BGM/FX event values (index/vol/loop per channel)
  'fxRepeat', // D-payload: FX repeat frames + loop bytes
  'timerLimit1', // D-payload: GetTimerLimit int64 (unit unproven: opaque 8B)
  'timerLimit2', // D-payload: GetTimerLimit2 int64 (opaque 8B)
  'mainChar', // D-payload: GetMainCharacter s16
  'ingameEvt', // D-payload: cGameInGameEvent::SaveData 21 B
  'item', // D-payload: Item::SaveItem 15x(s16,s16)
  'slmBg', // D-payload: stGameBGEffectSaveData 104 B (opaque)
  'screenFx', // D-payload: stGameScreenEffectSaveData 12 B (opaque)
  'agree', // `ua`: agreements-version u32
  'UNKNOWN_EANDD_HEAD', // D-payload scalar head, unresolved bases (exact spans)
  'UNKNOWN_EANDD_ENV', // D-payload env-block bytes (exact spans)
  'UNKNOWN_GSWITCH_SPANS', // D/K/User memcpy spans (exact spans + GS sources)
  'UNKNOWN_B_STAMP', // B/Dg MakeD int64 stamp (opaque 8 B)
]);

/**
 * Byte-exact field table. Each row: lane, name, container, offset, size,
 * kind (u8/s8/u16/s16/u32/s32/bytes), source cite. Containers: sfa0 (SfA
 * slot 0 payload), sfa2, sfa3, sfa4, ed (EandD payload), brec (B record),
 * dg, agree. Offsets are container-relative (payload starts after flag).
 */
export const ROP5_SAVE_FIELDS = Object.freeze([
  // SfA/0 OptData (`SaveOptData` @0x18aef1 / `LoadOptData` @0x18affd).
  Object.freeze({ lane: 'opt', name: 'flag', c: 'sfa0', off: -1, size: 1, kind: 'u8', src: 'slot flag @0x18aef2 (1=present)' }),
  Object.freeze({ lane: 'opt', name: 'vib', c: 'sfa0', off: 0, size: 1, kind: 'u8', src: 'GameSwitch+0x2c1c0 @0x18aefe' }),
  Object.freeze({ lane: 'opt', name: 'bg', c: 'sfa0', off: 1, size: 1, kind: 's8', src: 'GameSwitch+0x2c1c1 @0x18af0c' }),
  Object.freeze({ lane: 'opt', name: 'eff', c: 'sfa0', off: 2, size: 1, kind: 's8', src: 'GameSwitch+0x2c1c2 @0x18af14' }),
  Object.freeze({ lane: 'opt', name: 'voice', c: 'sfa0', off: 3, size: 1, kind: 's8', src: 'GameSwitch+0x2c1c3 @0x18af1c' }),
  // SfA/2 DCompare (`SaveDCompareGameData` @0x18ac0d, 30 B).
  Object.freeze({ lane: 'dcompare', name: 'flag', c: 'sfa2', off: -1, size: 1, kind: 'u8', src: 'slot flag @0x18ac14' }),
  Object.freeze({ lane: 'dcompare', name: 'chapter', c: 'sfa2', off: 0, size: 2, kind: 's16', src: 'GameSwitch+0x0 Int16 @0x18ac2c' }),
  Object.freeze({ lane: 'dcompare', name: 'cmp', c: 'sfa2', off: 2, size: 26, kind: 'bytes', src: 'GameSwitch+0x4 26B @0x18ac40' }),
  Object.freeze({ lane: 'dcompare', name: 'clearFx', c: 'sfa2', off: 28, size: 1, kind: 'u8', src: 'GetMainMenuClearEffect @0x18ac46' }),
  // SfA/3 KGame (`SaveKGameData` @0x189bd5, 999 B; all GameSwitch sources).
  Object.freeze({ lane: 'kgame', name: 'flag', c: 'sfa3', off: -1, size: 1, kind: 'u8', src: 'slot flag @0x189bde' }),
  Object.freeze({ lane: 'kgame', name: 'k0', c: 'sfa3', off: 0, size: 1, kind: 'u8', src: 'GS+0x259ae @0x189bf0' }),
  Object.freeze({ lane: 'kgame', name: 'k1', c: 'sfa3', off: 1, size: 104, kind: 'bytes', src: 'GS+0x25946 @0x189bfc' }),
  Object.freeze({ lane: 'kgame', name: 'k2', c: 'sfa3', off: 105, size: 26, kind: 'bytes', src: 'GS+0x259af @0x189c0e' }),
  Object.freeze({ lane: 'kgame', name: 'k3', c: 'sfa3', off: 131, size: 2, kind: 'bytes', src: 'GS+0x2c1be @0x189c20' }),
  Object.freeze({ lane: 'kgame', name: 'k4', c: 'sfa3', off: 133, size: 8, kind: 'bytes', src: 'GS+0x25720 @0x189c36' }),
  Object.freeze({ lane: 'kgame', name: 'k5', c: 'sfa3', off: 141, size: 1, kind: 'u8', src: 'GS+0x25728 @0x189c4c' }),
  Object.freeze({ lane: 'kgame', name: 'k6', c: 'sfa3', off: 142, size: 504, kind: 'bytes', src: 'GS+0x25527 @0x189c5a' }),
  Object.freeze({ lane: 'kgame', name: 'k7', c: 'sfa3', off: 646, size: 12, kind: 'bytes', src: 'GS+0x25729 @0x189c6e' }),
  Object.freeze({ lane: 'kgame', name: 'k8', c: 'sfa3', off: 658, size: 144, kind: 'bytes', src: 'GS+0x25736 @0x189c82' }),
  Object.freeze({ lane: 'kgame', name: 'k9', c: 'sfa3', off: 802, size: 8, kind: 'bytes', src: 'GS+0x257c6 @0x189c96' }),
  Object.freeze({ lane: 'kgame', name: 'k10', c: 'sfa3', off: 810, size: 188, kind: 'bytes', src: 'GS+0x2588a @0x189cb0' }),
  // SfA/4 User (`UserData::SaveUserData` @0x11b979, 13238 B; this-relative).
  Object.freeze({ lane: 'user', name: 'flag', c: 'sfa4', off: -1, size: 1, kind: 'u8', src: 'slot flag (SaveSfAFile @0x18af82 path)' }),
  Object.freeze({ lane: 'user', name: 'profile', c: 'sfa4', off: 0, size: 38, kind: 'bytes', src: 'this+0x6 38B @0x11b9b2' }),
  Object.freeze({ lane: 'user', name: 'u1', c: 'sfa4', off: 38, size: 2400, kind: 'bytes', src: 'this+0x2c 2400B @0x11b9d4' }),
  Object.freeze({ lane: 'user', name: 'stage0', c: 'sfa4', off: 2438, size: 1200, kind: 'bytes', src: 'this+0x98c @0x11ba0c (stage 0)' }),
  Object.freeze({ lane: 'user', name: 'stage1', c: 'sfa4', off: 3638, size: 1200, kind: 'bytes', src: 'this+0xe3c @0x11ba34 (stage 1)' }),
  Object.freeze({ lane: 'user', name: 'stage2', c: 'sfa4', off: 4838, size: 1200, kind: 'bytes', src: 'this+0x12ec @0x11ba5c (stage 2)' }),
  Object.freeze({ lane: 'user', name: 'stage3', c: 'sfa4', off: 6038, size: 1200, kind: 'bytes', src: 'this+0x179c @0x11ba84 (stage 3)' }),
  Object.freeze({ lane: 'user', name: 'stage4', c: 'sfa4', off: 7238, size: 1200, kind: 'bytes', src: 'this+0x1c4c @0x11baac (stage 4)' }),
  Object.freeze({ lane: 'user', name: 'stage5', c: 'sfa4', off: 8438, size: 1200, kind: 'bytes', src: 'this+0x20fc @0x11bad4 (stage 5)' }),
  Object.freeze({ lane: 'user', name: 'stage6', c: 'sfa4', off: 9638, size: 1200, kind: 'bytes', src: 'this+0x25ac @0x11bafc (stage 6)' }),
  Object.freeze({ lane: 'user', name: 'stage7', c: 'sfa4', off: 10838, size: 1200, kind: 'bytes', src: 'this+0x2a5c @0x11bb24 (stage 7)' }),
  Object.freeze({ lane: 'user', name: 'stage8', c: 'sfa4', off: 12038, size: 1200, kind: 'bytes', src: 'this+0x2f0c @0x11bb4c (stage 8, inverted gate)' }),
  // [p5-S09] EandD head scalars: all bases resolved (r5 = gp_GameInGameStateIntance, r6 = gClGameSwitch).
  // Field names and `lane` tags stay identical so `tests/fixtures/rop5-save/census.json` remains pinned.
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'state_0x14', c: 'ed', off: 0, size: 4, kind: 's32', src: 'cGameInGameState+0x14 Int32 @0x189e22 (current map)' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'state_loadNextMap', c: 'ed', off: 4, size: 4, kind: 's32', src: 'cGameInGameState+0x18 Int32 @0x189e34' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'state_defScriptOffset', c: 'ed', off: 8, size: 4, kind: 's32', src: 'cGameInGameState+0x20 Int32 @0x189e46' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'state_0x1c', c: 'ed', off: 12, size: 2, kind: 'u16', src: 'cGameInGameState+0x1c Int16 @0x189e5a' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'state_0x1e', c: 'ed', off: 14, size: 2, kind: 'u16', src: 'cGameInGameState+0x1e Int16 @0x189e6e' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_016', c: 'ed', off: 16, size: 2, kind: 'u16', src: 'GS+0x1e goal scalars (r6 = gClGameSwitch, GOT 0x2b4878) Int16 @0x189e8a' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_018', c: 'ed', off: 18, size: 2, kind: 'u16', src: 'GS+0x20 goal scalars (r6 = gClGameSwitch, GOT 0x2b4878) Int16 @0x189e9e' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_020', c: 'ed', off: 20, size: 2, kind: 'u16', src: 'GS+0x22 goal scalars (r6 = gClGameSwitch, GOT 0x2b4878) Int16 @0x189eb2' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_022', c: 'ed', off: 22, size: 2, kind: 'u16', src: 'GS+0x24 goal scalars (r6 = gClGameSwitch, GOT 0x2b4878) Int16 @0x189ec6' }),
  Object.freeze({ lane: 'mainChar', name: 'mainChar', c: 'ed', off: 24, size: 2, kind: 's16', src: 'GetMainCharacter @0x11a800 Int16 @0x189ee2' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_026', c: 'ed', off: 26, size: 2, kind: 'u16', src: 'GS+0x28 Int16 @0x189ef8' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_HEAD', name: 'u16_028', c: 'ed', off: 28, size: 2, kind: 'u16', src: 'GS+0x2a Int16 @0x189f0c' }),
  // EandD sound event values (BGM 1ch + FX 3ch; voice NOT persisted).
  Object.freeze({ lane: 'sndEvt', name: 'bgm', c: 'ed', off: 30, size: 8, kind: 'snd1', src: 'fp=0 loop @0x189f3a (idx s16, vol s32, loop s16)' }),
  Object.freeze({ lane: 'sndEvt', name: 'fx', c: 'ed', off: 38, size: 24, kind: 'snd3', src: 'fp=1 loop @0x189f3a (3x8B)' }),
  Object.freeze({ lane: 'fxRepeat', name: 'fxRepeat', c: 'ed', off: 62, size: 9, kind: 'fxrep3', src: 'sb loop @0x189fda (3x(s16+u8))' }),
  // [p5-S09] EandD env block: cGameInGameState+0x44/46/48 InitRGB, cGameInGameEvent+0x185, GameEvSpClue [state+0x1c4], and scenario timers.
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u16_071', c: 'ed', off: 71, size: 2, kind: 'u16', src: 'cGameInGameState+0x44 InitRGB (SetInitRGB @0x14f39c) Int16 @0x18a038' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u16_073', c: 'ed', off: 73, size: 2, kind: 'u16', src: 'cGameInGameState+0x46 InitRGB (SetInitRGB @0x14f39c) Int16 @0x18a04c' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u16_075', c: 'ed', off: 75, size: 2, kind: 'u16', src: 'cGameInGameState+0x48 InitRGB (SetInitRGB @0x14f39c) Int16 @0x18a060' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_077', c: 'ed', off: 77, size: 1, kind: 'u8', src: 'cGameInGameEvent+0x185 insight candles @0x18a076' }),
  Object.freeze({ lane: 'scvars', name: 'scvars', c: 'ed', off: 78, size: 128, kind: 'scvar32', src: 'SaveScpVariable @0x10c535 (32x value words; signs not saved)' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_206', c: 'ed', off: 206, size: 1, kind: 'u8', src: 'GameEvSpClue [state+0x1c4]+0x24 @0x18a096' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_207', c: 'ed', off: 207, size: 1, kind: 'u8', src: 'GameEvSpClue [state+0x1c4]+0x2e @0x18a0a4' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_208', c: 'ed', off: 208, size: 1, kind: 'u8', src: 'GameEvSpClue [state+0x1c4]+0x2a @0x18a0b0' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_209', c: 'ed', off: 209, size: 1, kind: 'u8', src: 'GameEvSpClue [state+0x1c4]+0x2b @0x18a0bc' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u16_210', c: 'ed', off: 210, size: 2, kind: 'u16', src: '[clue+0x32] icon set Int16 @0x18a0d0' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u16_212', c: 'ed', off: 212, size: 2, kind: 'u16', src: '[clue+0x30] fire id Int16 @0x18a0e8' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_214_5', c: 'ed', off: 214, size: 5, kind: 'bytes', src: '[clue+0x25..0x29] loop @0x18a0f6' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_219', c: 'ed', off: 219, size: 1, kind: 'u8', src: 'state+0x180 timer show @0x18a11c' }),
  Object.freeze({ lane: 'timerLimit1', name: 'timerLimit1', c: 'ed', off: 220, size: 8, kind: 'bytes', src: 'GetTimerLimit Int64 @0x18a138' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u32_228', c: 'ed', off: 228, size: 4, kind: 'u32', src: 'state+0x184 timer id Int32 @0x18a14c' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u64_232', c: 'ed', off: 232, size: 8, kind: 'bytes', src: 'state+0x188 checkpoint ms (int64) @0x18a172' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u8_240', c: 'ed', off: 240, size: 1, kind: 'u8', src: 'state+0x194 @0x18a184' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u32_241', c: 'ed', off: 241, size: 4, kind: 'u32', src: 'state+0x190 Int32 @0x18a190' }),
  Object.freeze({ lane: 'timerLimit2', name: 'timerLimit2', c: 'ed', off: 245, size: 8, kind: 'bytes', src: 'GetTimerLimit2 Int64 @0x18a1b2' }),
  Object.freeze({ lane: 'UNKNOWN_EANDD_ENV', name: 'u32_253', c: 'ed', off: 253, size: 4, kind: 'u32', src: 'state+0x1b4 timer2 id Int32 @0x18a1c6' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'gs_2c1b0', c: 'ed', off: 257, size: 1, kind: 'u8', src: 'GS+0x2c1b0 @0x18a1de' }),
  // EandD memcpy spans (GameSwitch sources; all chain-verified, r5=253).
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm1', c: 'ed', off: 258, size: 6, kind: 'bytes', src: 'GS+0x2c pass-char ids 6B @0x18a1e6' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm2', c: 'ed', off: 264, size: 1251, kind: 'bytes', src: 'GS+0x32 @0x18a1fa' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm3', c: 'ed', off: 1515, size: 751, kind: 'bytes', src: 'GS+0x25238 @0x18a216' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm4', c: 'ed', off: 2266, size: 188, kind: 'bytes', src: 'GS+0x257ce @0x18a230' }),
  Object.freeze({ lane: 'ingameEvt', name: 'ingameEvt', c: 'ed', off: 2454, size: 21, kind: 'bytes', src: 'cGameInGameEvent::SaveData @0x13e780 (byte+6x s16+6x byte)' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm5', c: 'ed', off: 2475, size: 63, kind: 'bytes', src: 'GS+0x515 map-first bits @0x18a254' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm6', c: 'ed', off: 2538, size: 4376, kind: 'bytes', src: 'GS+0x554 ObjShow bits @0x18a26c' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm7', c: 'ed', off: 6914, size: 8751, kind: 'bytes', src: 'GS+0x166c @0x18a286' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm8', c: 'ed', off: 15665, size: 4376, kind: 'bytes', src: 'GS+0x1e3db @0x18a29e' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm9', c: 'ed', off: 20041, size: 17501, kind: 'bytes', src: 'GS+0x1f4f3 @0x18a2b6' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm10', c: 'ed', off: 37542, size: 2000, kind: 'bytes', src: 'GS+0x24a68 map-back 500 x BE i32 @0x18a2d2' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm11', c: 'ed', off: 39542, size: 4376, kind: 'bytes', src: 'GS+0x389b @0x18a2ec' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm12', c: 'ed', off: 43918, size: 35000, kind: 'bytes', src: 'GS+0x49b3 @0x18a306' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm13', c: 'ed', off: 78918, size: 35000, kind: 'bytes', src: 'GS+0xd26b @0x18a31e' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm14', c: 'ed', off: 113918, size: 35000, kind: 'bytes', src: 'GS+0x15b23 @0x18a334' }),
  Object.freeze({ lane: 'UNKNOWN_GSWITCH_SPANS', name: 'm15', c: 'ed', off: 148918, size: 4376, kind: 'bytes', src: 'GS+0x23950 @0x18a34e' }),
  Object.freeze({ lane: 'item', name: 'item', c: 'ed', off: 153294, size: 60, kind: 'item15', src: 'Item::SaveItem @0x11cb00 (15x(s16,s16))' }),
  Object.freeze({ lane: 'slmBg', name: 'slmBg', c: 'ed', off: 153354, size: 104, kind: 'bytes', src: 'Slm GetSaveData @0x10da2c' }),
  Object.freeze({ lane: 'screenFx', name: 'screenFx', c: 'ed', off: 153458, size: 12, kind: 'bytes', src: 'ScreenEffect GetSaveData @0x11f60c' }),
  // B record flag (the record itself is assembled structurally: flag + stamp
  // + EandD; stamps are 8 opaque bytes each, `MakeDGameData` Int64 @0x18ab90,
  // clock unit unproven — lane UNKNOWN_B_STAMP).
  Object.freeze({ lane: 'egame', name: 'bFlag', c: 'brec', off: -1, size: 1, kind: 'u8', src: 'B record flag (SaveDFirst @0x18ace0)' }),
  Object.freeze({ lane: 'agree', name: 'agree', c: 'agree', off: 0, size: 4, kind: 'u32', src: 'GS+0x2c1c4 Int32 @0x18b2da (terms version)' }),
]);

/** Container payload sizes (flag bytes live at off -1, outside payloads). */
const CONTAINER_SIZES = { sfa0: 4, sfa2: 29, sfa3: 998, sfa4: 13238, ed: 153470, agree: 4 };

// --- base64 (chunked, no Buffer: browser + node safe) ---
const B64ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64ABC[(n >> 18) & 63] + B64ABC[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64ABC[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64ABC[n & 63] : '=';
  }
  return out;
}

function b64ToBytes(s) {
  if (typeof s !== 'string' || s.length % 4 !== 0) fail('base64 length is not a multiple of 4');
  const rev = {};
  for (let i = 0; i < 64; i += 1) rev[B64ABC[i]] = i;
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const eqIdx = s.indexOf('=');
  if (eqIdx !== -1 && eqIdx < s.length - pad) fail("unexpected '=' padding inside base64 payload");
  const out = new Uint8Array(((s.length / 4) * 3) - pad);
  let j = 0;
  for (let i = 0; i < s.length; i += 4) {
    const q = [s[i], s[i + 1], s[i + 2], s[i + 3]];
    for (const ch of q) {
      if (ch !== '=' && !(ch in rev)) fail(`bad base64 char ${JSON.stringify(ch)}`);
    }
    const n = (rev[q[0]] << 18) | (rev[q[1]] << 12)
      | ((rev[q[2]] ?? 0) << 6) | (rev[q[3]] ?? 0);
    out[j] = (n >> 16) & 255;
    if (j + 1 < out.length) out[j + 1] = (n >> 8) & 255;
    if (j + 2 < out.length) out[j + 2] = n & 255;
    j += 3;
  }
  return out;
}

// --- field accessors over one container payload ---
function getField(payload, f) {
  const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  switch (f.kind) {
    case 'u8': return v.getUint8(f.off);
    case 's8': return v.getInt8(f.off);
    case 'u16': return v.getUint16(f.off, true);
    case 's16': return v.getInt16(f.off, true);
    case 'u32': return v.getUint32(f.off, true);
    case 's32': return v.getInt32(f.off, true);
    case 'bytes': return Array.from(payload.subarray(f.off, f.off + f.size));
    case 'scvar32': {
      const a = [];
      for (let i = 0; i < 32; i += 1) a.push(v.getInt32(f.off + i * 4, true));
      return a;
    }
    case 'snd1': return [{ idx: v.getInt16(f.off, true), vol: v.getInt32(f.off + 2, true), loop: v.getInt16(f.off + 6, true) }];
    case 'snd3': {
      const a = [];
      for (let i = 0; i < 3; i += 1) {
        a.push({
          idx: v.getInt16(f.off + i * 8, true),
          vol: v.getInt32(f.off + i * 8 + 2, true),
          loop: v.getInt16(f.off + i * 8 + 6, true),
        });
      }
      return a;
    }
    case 'fxrep3': {
      const a = [];
      for (let i = 0; i < 3; i += 1) {
        a.push({ frames: v.getInt16(f.off + i * 3, true), isLoop: v.getUint8(f.off + i * 3 + 2) });
      }
      return a;
    }
    case 'item15': {
      const a = [];
      for (let i = 0; i < 15; i += 1) {
        a.push([v.getInt16(f.off + i * 4, true), v.getInt16(f.off + i * 4 + 2, true)]);
      }
      return a;
    }
    default: fail(`field kind ${f.kind} not implemented`);
  }
}

function setField(payload, f, value) {
  const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const num = (x, lo, hi, what) => {
    if (!Number.isInteger(x) || x < lo || x > hi) fail(`${what} ${String(x)} outside [${lo},${hi}]`);
    return x;
  };
  switch (f.kind) {
    case 'u8': v.setUint8(f.off, num(value, 0, 255, f.name)); return;
    case 's8': v.setInt8(f.off, num(value, -128, 127, f.name)); return;
    case 'u16': v.setUint16(f.off, num(value, 0, 65535, f.name), true); return;
    case 's16': v.setInt16(f.off, num(value, -32768, 32767, f.name), true); return;
    case 'u32': v.setUint32(f.off, num(value, 0, 4294967295, f.name), true); return;
    case 's32': v.setInt32(f.off, num(value, -2147483648, 2147483647, f.name), true); return;
    case 'bytes': {
      if (!Array.isArray(value) && !(value instanceof Uint8Array)) fail(`${f.name} wants bytes`);
      if (value.length !== f.size) fail(`${f.name} wants ${f.size} bytes, got ${value.length}`);
      payload.set(value, f.off);
      return;
    }
    case 'scvar32': {
      if (!Array.isArray(value) || value.length !== 32) fail('scvars wants 32 s32');
      value.forEach((x, i) => v.setInt32(f.off + i * 4, num(x, -2147483648, 2147483647, `scvar${i}`), true));
      return;
    }
    case 'snd1':
    case 'snd3': {
      const n = f.kind === 'snd1' ? 1 : 3;
      if (!Array.isArray(value) || value.length !== n) fail(`${f.name} wants ${n} entries`);
      value.forEach((e, i) => {
        v.setInt16(f.off + i * 8, num(e.idx, -32768, 32767, 'idx'), true);
        v.setInt32(f.off + i * 8 + 2, num(e.vol, -2147483648, 2147483647, 'vol'), true);
        v.setInt16(f.off + i * 8 + 6, num(e.loop, -32768, 32767, 'loop'), true);
      });
      return;
    }
    case 'fxrep3': {
      if (!Array.isArray(value) || value.length !== 3) fail('fxRepeat wants 3 entries');
      value.forEach((e, i) => {
        v.setInt16(f.off + i * 3, num(e.frames, -32768, 32767, 'frames'), true);
        v.setUint8(f.off + i * 3 + 2, num(e.isLoop, 0, 255, 'isLoop'));
      });
      return;
    }
    case 'item15': {
      if (!Array.isArray(value) || value.length !== 15) fail('item wants 15 pairs');
      value.forEach((p, i) => {
        v.setInt16(f.off + i * 4, num(p[0], -32768, 32767, `item${i}a`), true);
        v.setInt16(f.off + i * 4 + 2, num(p[1], -32768, 32767, `item${i}b`), true);
      });
      return;
    }
    default: fail(`field kind ${f.kind} not implemented`);
  }
}

const fieldsOf = (c) => ROP5_SAVE_FIELDS.filter((f) => f.c === c && f.off >= 0);

/** Decode one container payload (flag handled by the caller). */
export function decodeRoP5Payload(container, bytes) {
  const size = CONTAINER_SIZES[container];
  if (size === undefined) fail(`unknown container ${String(container)}`);
  if (!(bytes instanceof Uint8Array) || bytes.length !== size) {
    fail(`${container} wants ${size} bytes, got ${bytes?.length}`);
  }
  const out = {};
  for (const f of fieldsOf(container)) out[f.name] = getField(bytes, f);
  return out;
}

/** Encode one container payload from its field object (missing fields fail). */
export function encodeRoP5Payload(container, fields) {
  const size = CONTAINER_SIZES[container];
  if (size === undefined) fail(`unknown container ${String(container)}`);
  if (!fields || typeof fields !== 'object') fail(`${container} needs a field object`);
  const out = new Uint8Array(size);
  for (const f of fieldsOf(container)) {
    if (!(f.name in fields)) fail(`${container}.${f.name} is missing`);
    setField(out, f, fields[f.name]);
  }
  return out;
}

/**
 * Zero-filled field object for one container: the DECODED FRESH BUFFER
 * (native missing-file path allocates + memsets, e.g. `SaveSfBFile`
 * @0x18ad6c, `SaveSfAFile` @0x18af78). NOTE: this is buffer-zero, not
 * live-fresh — live init differs per field (e.g. sound indices are -1 via
 * `InitBgmFxVoice` @0x10ecd4, option vols are 40/60/100/1). Callers overlay
 * live values on top; nothing here invents them.
 */
export function createRoP5EmptyPayload(container) {
  const size = CONTAINER_SIZES[container];
  if (size === undefined) fail(`unknown container ${String(container)}`);
  return decodeRoP5Payload(container, new Uint8Array(size));
}

/** List persisted chapter indices for `dg` or `b` lanes from any Storage-like handle. */
export function rop5ListSavedChapters(storage, kind = 'dg') {
  if (kind !== 'dg' && kind !== 'b') fail(`unknown chapter lane ${String(kind)} (want dg/b)`);
  const prefix = `${ROP5_SAVE_NS}${kind}.`;
  const chapters = new Set();
  const collect = (k) => {
    if (typeof k !== 'string' || !k.startsWith(prefix)) return;
    const suffix = k.slice(prefix.length);
    if (!/^(0|[1-9]\d{0,2})$/.test(suffix)) return;
    chapters.add(Number(suffix));
  };
  if (!storage) return [];
  try {
    if (typeof storage.keys === 'function') {
      for (const k of storage.keys()) collect(k);
      return [...chapters].sort((a, b) => a - b);
    }
    const len = Number(storage.length) || 0;
    for (let i = 0; i < len; i += 1) {
      collect(typeof storage.key === 'function' ? storage.key(i) : null);
    }
  } catch { /* expected: storage blocked: fresh boot, no lanes */ }
  return [...chapters].sort((a, b) => a - b);
}

/** Storage key for one native file/slot (all under `roomofprey5.*`). */
export function rop5SaveKey(kind, arg = null) {
  switch (kind) {
    case 'sfa': return `${ROP5_SAVE_NS}sfa`;
    case 'agree': return `${ROP5_SAVE_NS}agree`;
    case 'b':
    case 'dg': {
      if (!Number.isInteger(arg) || arg < 0 || arg > 999) {
        fail(`${kind} chapter ${String(arg)} outside 0..999`);
      }
      return `${ROP5_SAVE_NS}${kind}.${arg}`;
    }
    default: fail(`unknown save kind ${String(kind)} (want sfa/b/dg/agree)`);
  }
}

/**
 * Serialize live state to a JSON-ready envelope. State shape (all sparse;
 * absent = empty slot, flag 0):
 * `{ sfa: { [sub]: fields }, b: { [ch]: { stamp, ed } }, dg: { [ch]:
 * { stamp, ed } }, agree: u32|null }`, where `fields`/`ed` are
 * `encodeRoP5Payload` inputs for the slot's container and `stamp` is 8
 * bytes. EGame slots (SfA 1,5..14) carry `ed` payloads.
 */
export function serializeRoP5Save(state, savedAtMs = Date.now()) {
  if (!state || typeof state !== 'object') fail('state must be an object');
  const sfa = new Uint8Array(ROP5_SAVE_SIZES.sfa); // flags default 0 = empty
  for (const [subKey, fields] of Object.entries(state.sfa ?? {})) {
    const sub = Number(subKey);
    if (!Number.isInteger(sub) || sub < 0 || sub > 14) fail(`SfA sub ${subKey} outside 0..14`);
    const kind = ROP5_SFA_SUBKINDS[sub];
    const container = kind === 'opt' ? 'sfa0' : kind === 'dcompare' ? 'sfa2' : kind === 'kgame' ? 'sfa3' : kind === 'user' ? 'sfa4' : 'ed';
    const payload = encodeRoP5Payload(container, fields);
    const off = rop5SfAOffset(sub);
    sfa[off] = 1;
    sfa.set(payload, off + 1);
  }
  const files = { sfa: bytesToB64(sfa), b: {}, dg: {} };
  for (const [chKey, rec] of Object.entries(state.b ?? {})) {
    const ch = Number(chKey);
    rop5SaveKey('b', ch);
    const out = new Uint8Array(ROP5_SAVE_SIZES.bRecord);
    out[0] = 1;
    if (!rec || rec.stamp?.length !== 8) fail(`b[${chKey}].stamp wants 8 bytes`);
    out.set(rec.stamp, 1);
    out.set(encodeRoP5Payload('ed', rec.ed), 9);
    files.b[chKey] = bytesToB64(out);
  }
  for (const [chKey, rec] of Object.entries(state.dg ?? {})) {
    const ch = Number(chKey);
    rop5SaveKey('dg', ch);
    const out = new Uint8Array(ROP5_SAVE_SIZES.dg);
    if (!rec || rec.stamp?.length !== 8) fail(`dg[${chKey}].stamp wants 8 bytes`);
    out.set(rec.stamp, 0);
    out.set(encodeRoP5Payload('ed', rec.ed), 8);
    files.dg[chKey] = bytesToB64(out);
  }
  return {
    format: ROP5_SAVE_FORMAT,
    savedAtMs,
    files,
    agree: state.agree ?? null,
  };
}

/**
 * Install an envelope (object or JSON string) or a raw file-bytes map
 * (`{ sfa?, b?, dg?, agree? }` with Uint8Array values) back to live state.
 * Flag-0 slots decode to null (empty). Anything malformed throws naming
 * the file/slot/field; the caller's state is never touched (pure).
 */
function parseRoP5SaveInput(input, what) {
  if (typeof input !== 'string') return input;
  try {
    return JSON.parse(input);
  } catch (err) {
    fail(`${what} JSON parse error: ${err?.message ?? err}`);
  }
}

function readRoP5SaveBytes(b64, size, what) {
  if (b64 === undefined || b64 === null) return null;
  const bytes = typeof b64 === 'string' ? b64ToBytes(b64) : b64;
  if (!(bytes instanceof Uint8Array) || bytes.length !== size) {
    fail(`${what} wants ${size} bytes, got ${bytes?.length}`);
  }
  return bytes;
}

const ROP5_SFA_KIND_TO_CONTAINER = Object.freeze({
  opt: 'sfa0',
  dcompare: 'sfa2',
  kgame: 'sfa3',
  user: 'sfa4',
});

function decodeRoP5SaveSfaMap(sfa) {
  const out = {};
  if (!sfa) return out;
  for (let sub = 0; sub <= 14; sub += 1) {
    const off = rop5SfAOffset(sub);
    const flag = sfa[off];
    if (flag === 0) continue;
    if (flag !== 1) fail(`sfa[${sub}].flag is ${flag} (want 0/1)`);
    const kind = ROP5_SFA_SUBKINDS[sub];
    const container = ROP5_SFA_KIND_TO_CONTAINER[kind] ?? 'ed';
    out[sub] = decodeRoP5Payload(container, sfa.subarray(off + 1, off + 1 + CONTAINER_SIZES[container]));
  }
  return out;
}

function decodeRoP5SaveChapterMap(rawMap, kind, recSize, hasFlag) {
  const out = {};
  for (const [chKey, b64] of Object.entries(rawMap ?? {})) {
    if (!/^(0|[1-9]\d{0,2})$/.test(chKey)) fail(`${kind}[${chKey}] invalid chapter key`);
    rop5SaveKey(kind, Number(chKey));
    const rec = readRoP5SaveBytes(b64, recSize, `${kind}[${chKey}]`);
    if (!rec) continue;
    if (hasFlag && rec[0] === 0) continue;
    if (hasFlag && rec[0] !== 1) fail(`${kind}[${chKey}].flag is ${rec[0]} (want 0/1)`);
    const stampOff = hasFlag ? 1 : 0;
    const edOff = stampOff + 8;
    out[chKey] = {
      stamp: Array.from(rec.subarray(stampOff, edOff)),
      ed: decodeRoP5Payload('ed', rec.subarray(edOff, edOff + CONTAINER_SIZES.ed)),
    };
  }
  return out;
}

export function installRoP5Save(input) {
  const env = parseRoP5SaveInput(input, 'save');
  if (!env || typeof env !== 'object') fail('input must be an envelope or bytes map');
  const files = env.files ?? env;
  if (env.format !== undefined && env.format !== ROP5_SAVE_FORMAT) {
    fail(`envelope format ${String(env.format)} is not ${ROP5_SAVE_FORMAT}`);
  }
  const sfa = readRoP5SaveBytes(files.sfa, ROP5_SAVE_SIZES.sfa, 'sfa');
  const state = {
    sfa: decodeRoP5SaveSfaMap(sfa),
    b: decodeRoP5SaveChapterMap(files.b, 'b', ROP5_SAVE_SIZES.bRecord, true),
    dg: decodeRoP5SaveChapterMap(files.dg, 'dg', ROP5_SAVE_SIZES.dg, false),
    agree: null,
  };
  const agree = env.agree ?? files.agree ?? null;
  if (agree !== null && agree !== undefined) {
    if (typeof agree === 'number') {
      if (!Number.isInteger(agree) || agree < 0 || agree > 4294967295) fail(`agree ${agree} is not a u32`);
      state.agree = agree;
    } else {
      const bytes = readRoP5SaveBytes(agree, 4, 'agree');
      state.agree = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    }
  }
  return state;
}

/**
 * Write one envelope to injected localStorage-like storage (pack-4 shape:
 * never a direct `localStorage` reference). Keys are per-file so chapters
 * land sparsely. Returns the key list written.
 */
export function writeRoP5Save(storage, state, savedAtMs = Date.now()) {
  if (!storage || typeof storage.setItem !== 'function') fail('storage needs setItem');
  const env = serializeRoP5Save(state, savedAtMs);
  const entries = [
    [rop5SaveKey('sfa'), JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs: env.savedAtMs, sfa: env.files.sfa })],
  ];
  for (const [ch, b64] of Object.entries(env.files.b)) {
    entries.push([rop5SaveKey('b', Number(ch)), JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs: env.savedAtMs, rec: b64 })]);
  }
  for (const [ch, b64] of Object.entries(env.files.dg)) {
    entries.push([rop5SaveKey('dg', Number(ch)), JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs: env.savedAtMs, rec: b64 })]);
  }
  if (env.agree !== null) {
    entries.push([rop5SaveKey('agree'), JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs: env.savedAtMs, agree: env.agree })]);
  }
  const canRead = typeof storage.getItem === 'function';
  const prior = new Map();
  if (canRead) {
    for (const [key] of entries) {
      let prev = null;
      try {
        prev = storage.getItem(key);
      } catch (err) {
        fail(`storage snapshot failed ${key} (${String(err?.message ?? err).slice(0, 80)})`);
      }
      prior.set(key, prev === undefined ? null : prev);
    }
  }
  const written = [];
  const rollback = () => {
    // Remove newly created keys first to reclaim quota before restoring prior values.
    for (let i = written.length - 1; i >= 0; i -= 1) {
      const key = written[i];
      if (!prior.has(key) || prior.get(key) === null) {
        rop5StorageDelete(storage, key, env.savedAtMs);
      }
    }
    for (let i = written.length - 1; i >= 0; i -= 1) {
      const key = written[i];
      if (prior.has(key) && prior.get(key) !== null) {
        rop5StorageSet(storage, key, prior.get(key));
      }
    }
  };
  for (const [key, value] of entries) {
    const r = rop5StorageSet(storage, key, value);
    if (!r.ok) {
      rollback();
      fail(`storage refused ${key} (${r.reason})`);
    }
    written.push(key);
  }
  return written;
}

/**
 * Read back what `writeRoP5Save` wrote. `chapters` lists the B/Dg chapters
 * to attempt (native files are per-chapter; the shell tracks its own set).
 * Returns `{ state, missing }`; corrupt envelopes throw naming the key.
 */
export function readRoP5Save(storage, chapters = []) {
  if (!storage || typeof storage.getItem !== 'function') fail('storage needs getItem');
  const missing = [];
  const get = (key) => {
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      missing.push(key);
      return null;
    }
    if (raw === null || raw === undefined) {
      missing.push(key);
      return null;
    }
    let env;
    try {
      env = JSON.parse(raw);
    } catch {
      fail(`key ${key} is not JSON`);
    }
    if (env?.format === ROP5_SAVE_TOMBSTONE_FORMAT) {
      missing.push(key);
      return null;
    }
    if (env?.format !== ROP5_SAVE_FORMAT) fail(`key ${key} format ${String(env?.format)} is foreign`);
    return env;
  };
  const files = { b: {}, dg: {} };
  const sfaEnv = get(rop5SaveKey('sfa'));
  if (sfaEnv) files.sfa = sfaEnv.sfa;
  for (const ch of chapters) {
    const bEnv = get(rop5SaveKey('b', ch));
    if (bEnv) files.b[ch] = bEnv.rec;
    const dgEnv = get(rop5SaveKey('dg', ch));
    if (dgEnv) files.dg[ch] = dgEnv.rec;
  }
  const agreeEnv = get(rop5SaveKey('agree'));
  return { state: installRoP5Save({ format: ROP5_SAVE_FORMAT, files, agree: agreeEnv?.agree ?? null }), missing };
}

/* ---------------- [p5-S08] P5-C08 / P5-C11: native-shaped per-file writes ---------------- */

const sfaContainerOf = (sub) => {
  if (sub === 0) return 'sfa0';
  if (sub === 2) return 'sfa2';
  if (sub === 3) return 'sfa3';
  if (sub === 4) return 'sfa4';
  return 'ed';
};

/** What a deleting writer leaves when the adapter has no `removeItem` (src/app.js `rop5PlayStorage` is
 *  {getItem,setItem} until A02). readRoP5Save / parseRoP5SfAEnvelope / boot.js positionOf read it as absent. */
export const ROP5_SAVE_TOMBSTONE_FORMAT = 'roomofprey5.deleted/1';

/** One storage write with the shipped failure shapes folded in (P5-C11). A throw (quota, blocked storage) or an
 *  explicit `false` (src/app.js setItem catches and returns false) fails; `undefined` (Web Storage) and `true`
 *  succeed. Never throws. Native SaveFile @0x18986c is void: this report is a host adaptation. */
export function rop5StorageSet(storage, key, value) {
  if (!storage || typeof storage.setItem !== 'function') {
    return Object.freeze({ ok: false, key, reason: 'rop5-save-storage-unavailable' });
  }
  try {
    if (storage.setItem(key, value) === false) {
      return Object.freeze({ ok: false, key, reason: 'rop5-save-storage-refused (setItem returned false)' });
    }
  } catch (err) {
    return Object.freeze({ ok: false, key, reason: `rop5-save-storage-threw (${String(err?.message ?? err).slice(0, 80)})` });
  }
  return Object.freeze({ ok: true, key });
}

/** GameUtilSave::DeleteFile @0x189958 mirror: removeItem, else a tombstone written through setItem. Never throws. */
export function rop5StorageDelete(storage, key, savedAtMs = Date.now()) {
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(key);
      return Object.freeze({ ok: true, key, via: 'removeItem' });
    } catch (err) {
      return Object.freeze({ ok: false, key, via: 'removeItem', reason: `rop5-save-storage-threw (${String(err?.message ?? err).slice(0, 80)})` });
    }
  }
  const r = rop5StorageSet(storage, key, JSON.stringify({ format: ROP5_SAVE_TOMBSTONE_FORMAT, savedAtMs }));
  return Object.freeze({ ...r, via: 'tombstone' });
}

/** LoadFile @0x1898c2 for the SfA envelope string. Missing or tombstone -> {bytes:null, refusal:null}.
 *  Non-JSON / foreign / bad base64 / wrong size -> {bytes:null, refusal} (the port treats it as a missing file;
 *  natively a short file is patched past its end, S08 §1.2). Never throws. */
export function parseRoP5SfAEnvelope(raw) {
  if (raw === null || raw === undefined) return { bytes: null, refusal: null };
  let env;
  try { env = JSON.parse(raw); } catch { return { bytes: null, refusal: 'rop5-save-sfa-not-json' }; }
  if (env?.format === ROP5_SAVE_TOMBSTONE_FORMAT) return { bytes: null, refusal: null };
  if (env?.format !== ROP5_SAVE_FORMAT || typeof env.sfa !== 'string') return { bytes: null, refusal: 'rop5-save-sfa-foreign' };
  let bytes;
  try { bytes = b64ToBytes(env.sfa); } catch { return { bytes: null, refusal: 'rop5-save-sfa-base64' }; }
  if (bytes.length !== ROP5_SAVE_SIZES.sfa) return { bytes: null, refusal: `rop5-save-sfa-size-${bytes.length}` };
  return { bytes, refusal: null };
}

export function readRoP5SfA(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { bytes: null, refusal: 'rop5-save-storage-unavailable' };
  let raw;
  try { raw = storage.getItem(rop5SaveKey('sfa')); } catch (err) {
    return { bytes: null, refusal: `rop5-save-sfa-unreadable (${String(err?.message ?? err).slice(0, 60)})` };
  }
  return parseRoP5SfAEnvelope(raw);
}

/** One resident sub-slot decoded, or null. LoadSfAFile @0x18b098-a0: uninit = (flag == 0); a nonzero flag loads. */
export function rop5SfASlot(bytes, sub) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== ROP5_SAVE_SIZES.sfa) return null;
  const off = rop5SfAOffset(sub);
  if (bytes[off] === 0) return null;
  const c = sfaContainerOf(sub);
  return decodeRoP5Payload(c, bytes.subarray(off + 1, off + 1 + CONTAINER_SIZES[c]));
}

/** SaveSfAFile @0x18af34 for one or more sub-slots (Unicorn-run, S08 §1.2). Start from the resident bytes (a copy:
 *  the input is never mutated) or a zeroed GetSfFileSize(0) = 1702454 buffer. For each patched sub write flag 1 +
 *  payload at FindSfAOffset(sub). `patches[sub]` is a field object for the sub's container, or `{ keep: true }`:
 *  flag 1, payload kept when the resident flag was nonzero, else zeroed (SfA/4: gClUserData has no port model). */
export function patchRoP5SfA(resident, patches) {
  const out = new Uint8Array(ROP5_SAVE_SIZES.sfa);
  if (resident instanceof Uint8Array && resident.length === ROP5_SAVE_SIZES.sfa) out.set(resident);
  for (const [subKey, p] of Object.entries(patches ?? {})) {
    const sub = Number(subKey);
    if (!Number.isInteger(sub) || sub < 0 || sub > 14) fail(`SfA sub ${subKey} outside 0..14`);
    const off = rop5SfAOffset(sub);
    const c = sfaContainerOf(sub);
    if (p && p.keep === true) {
      if (out[off] === 0) out.fill(0, off + 1, off + 1 + CONTAINER_SIZES[c]);
    } else {
      out.set(encodeRoP5Payload(c, p), off + 1);
    }
    out[off] = 1;
  }
  return out;
}

/** The SfA envelope writer (same shape writeRoP5Save produces). Returns rop5StorageSet's result plus `raw` on success. */
export function writeRoP5SfA(storage, bytes, savedAtMs = Date.now()) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== ROP5_SAVE_SIZES.sfa) fail(`sfa wants ${ROP5_SAVE_SIZES.sfa} bytes`);
  const raw = JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs, sfa: bytesToB64(bytes) });
  const r = rop5StorageSet(storage, rop5SaveKey('sfa'), raw);
  return r.ok ? Object.freeze({ ...r, raw }) : r;
}

/** SaveSfDgFile @0x18abac: stamp(8) + EandD at +8, the whole 153478-byte record rewritten. */
export function writeRoP5Dg(storage, chapter, stamp, ed, savedAtMs = Date.now()) {
  const key = rop5SaveKey('dg', chapter);
  if (!stamp || stamp.length !== 8) fail('dg stamp wants 8 bytes');
  const out = new Uint8Array(ROP5_SAVE_SIZES.dg);
  out.set(stamp, 0);
  out.set(encodeRoP5Payload('ed', ed), 8);
  return rop5StorageSet(storage, key, JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs, rec: bytesToB64(out) }));
}

/** SaveUserAgreementsData @0x18b2a4: Int32LE(GS+0x2c1c4). */
export function writeRoP5Agree(storage, agree, savedAtMs = Date.now()) {
  if (!Number.isInteger(agree) || agree < 0 || agree > 4294967295) fail(`agree ${String(agree)} is not a u32`);
  return rop5StorageSet(storage, rop5SaveKey('agree'), JSON.stringify({ format: ROP5_SAVE_FORMAT, savedAtMs, agree }));
}

/** [p5-S09] The EandD lanes the port carries rather than models, as the InitEandDGameData @0x18aa58 /
 *  InitSaveDGameData @0x119d38 image (Unicorn R3). Spans are Uint8Arrays; scalars are signed. */
export function createRoP5EandDPass() {
  const fill = (n, b) => new Uint8Array(n).fill(b);
  return {
    goal: [-1, -1, -1, -1], // GS+0x1e/+0x20/+0x22/+0x24 strh 0xffff @0x119d60-66 (u16_016..u16_022)
    gs28: -1, gs2a: -1, // GS+0x28/+0x2a @0x119d6c-6e
    initRgb: [0, 0, 0], // state+0x44/46/48: SetInitRGB(0,0,0) @0x18aafc
    fightByte: 10, // GS+0x2c1b0 @0x119d56
    m1: fill(6, 0xff), m3: fill(751, 0), m4: fill(188, 0), m5: fill(63, 0), m6: fill(4376, 0xff),
    m7: fill(8751, 0xaa), m8: fill(4376, 0), m9: fill(17501, 0), m11: fill(4376, 0), m12: fill(35000, 0),
    m13: fill(35000, 0), m14: fill(35000, 0), m15: fill(4376, 0),
    slmBg: fill(104, 0), screenFx: fill(12, 0), // GetSaveData @0x10da2c/@0x11f60c memset base: no live BG/screen effect
    evFade: fill(16, 0), // ingameEvt bytes 5..20 = [ev+0xd4..0xdb], [ev+0xe0..0xe7] (no reset in InitEandD)
  };
}
/** GameUtilUtil::Int64ToByte_LE @0x18c752 for the 8-byte timer lanes; v is a safe integer (or -1). */
export function rop5Int64LE(v) {
  let x = BigInt.asUintN(64, BigInt(v));
  const out = [];
  for (let i = 0; i < 8; i += 1) { out.push(Number(x & 0xffn)); x >>= 8n; }
  return out;
}
/** ByteToInt64_LE @0x18c7d4 inverse; returns a Number (the port's timer lanes stay in the safe range). */
export function rop5Int64FromLE(bytes) {
  let x = 0n;
  for (let i = 7; i >= 0; i -= 1) x = (x << 8n) | BigInt(bytes[i] & 0xff);
  return Number(BigInt.asIntN(64, x));
}
/** [p5-S09] A pre-S09 port Dg: doSave wrote a zero payload with only bgm/fx/scvars/m2/def/item live, so
 *  m1/m6/m7/m10 are all zero. Natively they are ff/ff/aa/ff fills (InitSaveDGameData) that no ordinary
 *  play zeroes all at once. */
export function isLegacyRoP5EandD(ed) {
  const zero = (a) => Array.isArray(a) && a.every((b) => b === 0);
  return zero(ed?.m1) && zero(ed?.m6) && zero(ed?.m7) && zero(ed?.m10);
}
/** [p5-S09] LoadSfDgFile @0x18b174's LoadFile leg for one chapter: {rec:{stamp,ed}|null, refusal|null}.
 *  Missing/tombstone -> {null,null} (InitDGameData leg). Never throws. */
export function readRoP5Dg(storage, chapter) {
  if (!storage || typeof storage.getItem !== 'function') return { rec: null, refusal: null };
  let raw;
  try { raw = storage.getItem(rop5SaveKey('dg', chapter)); } catch (err) {
    return { rec: null, refusal: `rop5-save-dg-unreadable (${String(err?.message ?? err).slice(0, 60)})` };
  }
  if (raw === null || raw === undefined) return { rec: null, refusal: null };
  let env;
  try { env = JSON.parse(raw); } catch { return { rec: null, refusal: 'rop5-save-dg-not-json' }; }
  if (env?.format === ROP5_SAVE_TOMBSTONE_FORMAT) return { rec: null, refusal: null };
  if (env?.format !== ROP5_SAVE_FORMAT || typeof env.rec !== 'string') return { rec: null, refusal: 'rop5-save-dg-foreign' };
  let bytes;
  try { bytes = b64ToBytes(env.rec); } catch { return { rec: null, refusal: 'rop5-save-dg-base64' }; }
  if (bytes.length !== ROP5_SAVE_SIZES.dg) return { rec: null, refusal: `rop5-save-dg-size-${bytes.length}` };
  return { rec: { stamp: bytes.slice(0, 8), ed: decodeRoP5Payload('ed', bytes.subarray(8)) }, refusal: null };
}

/* ---------------- round 5 (P5-P): when the engine writes ---------------- */

/** GameSwitch offsets gating file I/O (see header comment). */
export const ROP5_GS_SAVE_DISABLE_OFF = 0x27; // [GameSwitch+0x27] title guest flag (CallBack_TitleGuestQuestQ @0x1781be); every type returns @0x18b320 except 2, whose GetFileName @0x189b22 returns NULL
export const ROP5_GS_SAVE_BLOCK_OFF = 0x2f; // [cGameInGameState+0x2f] (RunEnding @0x1517f0); NULL state reads 0 (@0x18b3ac-b0)

/**
 * SaveDataType(type) file map (`SaveDataType` @0x18b308, tbb @0x18b32d;
 * the G record's summary, re-read case by case). `chapter` = s16
 * GameSwitch+0 (the dg filename input @0x18b34b), `arg` = the s8 second
 * parameter the case passes. `gated` = the [GS+0x2f] return.
 */
export const ROP5_SAVE_TYPES = Object.freeze({
  0: Object.freeze({
    name: 'checkpoint',
    writes: Object.freeze([ // Unicorn-run order (S08 §1.1)
      Object.freeze({ file: 'sfa', sub: 3 }), // K @0x18b342
      Object.freeze({ file: 'dg', chapter: true }), // SaveSfDgFile(GS+0) @0x18b34e
      Object.freeze({ file: 'sfa', sub: 2 }), // DCompare @0x18b358 (SaveSfAFile ignores r2: mov r2,r1 @0x18af3e)
      Object.freeze({ file: 'sfa', sub: 4 }), // User: b @0x18b35c -> @0x18b388
    ]),
    gated: true,
  }),
  1: Object.freeze({ name: 'options', writes: Object.freeze([Object.freeze({ file: 'sfa', sub: 0 })]), gated: false }), // @0x18b35f
  2: Object.freeze({ name: 'kgame', writes: Object.freeze([Object.freeze({ file: 'sfa', sub: 3 })]), gated: true }), // @0x18b36d
  3: Object.freeze({ name: 'egame-chapter', writes: Object.freeze([Object.freeze({ file: 'sfa', subFrom: 5, usesArg: true })]), gated: true, maxArg: 9 }), // @0x18b379-@0x18b385
  4: Object.freeze({ name: 'user', writes: Object.freeze([Object.freeze({ file: 'sfa', sub: 4 })]), gated: true }), // @0x18b387
  5: Object.freeze({ name: 'dcompare', writes: Object.freeze([Object.freeze({ file: 'sfa', sub: 2 })]), gated: true }), // @0x18b38f
  6: Object.freeze({ name: 'agreements', writes: Object.freeze([Object.freeze({ file: 'ua' })]), gated: false }), // @0x18b39b
});

/** LoadDataType(type) shape (`LoadDataType` @0x18b408; G record re-read). */
export const ROP5_LOAD_TYPES = Object.freeze({
  0: Object.freeze({
    name: 'boot-k-dinit-snapshot',
    reads: Object.freeze(['sfa/3']),
    writes: Object.freeze(['sfa/2', 'dg(chapter)']),
    cite: '@0x18b492-@0x18b4be (InitNonSaveGameData, LoadSfAFile(3), InitDGameData, SaveSfAFile(2,-1), SaveSfDgFile(GS+0); the writes bypass the [state+0x2f] gate)',
  }),
  1: Object.freeze({
    name: 'load-dg-chapter',
    reads: Object.freeze(['dg(chapter)', 'sfa/3']),
    cite: '@0x18b4c2-@0x18b4ce (InitNonSaveGameData, LoadSfDgFile(GS+0)), then type 3 @0x18b4dc',
  }),
  2: Object.freeze({ name: 'load-opt', reads: Object.freeze(['sfa/0']), cite: '@0x18b4d4 (LoadSfAFile(0, 0) via @0x18b4fa; a flag-0 slot re-saves InitOptData @0x18b0ba)' }),
  3: Object.freeze({ name: 'load-k', reads: Object.freeze(['sfa/3']), cite: '@0x18b4dc (LoadSfAFile(3, 0); also the tail of type 1)' }),
  4: Object.freeze({ name: 'load-egame-slot', reads: Object.freeze(['sfa/(5+arg)']), cite: '@0x18b4e2-@0x18b4ea (LoadSfAFile(5 + arg); arg > 9 returns; LoadEGameData @0x18aee6 loads nothing for a flag-0 slot; Item::InitValue @0x18b108 runs for every E sub)' }),
  5: Object.freeze({ name: 'load-dcompare', reads: Object.freeze(['sfa/2']), cite: '@0x18b4ee (LoadSfAFile(2, 0))' }),
  6: Object.freeze({ name: 'load-user', reads: Object.freeze(['sfa/4']), cite: '@0x18b4f4 (LoadSfAFile(4, 0))' }),
  7: Object.freeze({ name: 'init-k-d-snapshot', reads: Object.freeze([]), cite: '@0x18b502-@0x18b512 (InitNonSaveGameData, InitKGameData, InitDGameData)' }),
  8: Object.freeze({ name: 'agreements', reads: Object.freeze(['ua']), cite: '@0x18b408-@0x18b414 (cmp r1,#8 before the [GS+0x27] read -> b.w LoadUserAgreementsData @0x18b3bc)' }),
});

/**
 * Concrete file keys one SaveDataType call writes. `ctx.chapter` (type 0)
 * and `ctx.arg` (type 3) are REQUIRED where the native case reads them —
 * unknown stays an error, never a default.
 */
export function rop5SaveFilesForType(type, ctx = {}) {
  const row = ROP5_SAVE_TYPES[type];
  if (!row) fail(`unknown save type ${String(type)} (want 0..6)`);
  const out = [];
  for (const w of row.writes) {
    if (w.file === 'ua') { out.push({ file: 'ua', key: rop5SaveKey('agree') }); continue; }
    if (w.file === 'dg') {
      if (!Number.isInteger(ctx.chapter)) fail(`save type ${type} needs ctx.chapter (GameSwitch+0) for the Dg file`);
      out.push({ file: 'dg', chapter: ctx.chapter, key: rop5SaveKey('dg', ctx.chapter) });
      continue;
    }
    let sub = w.sub;
    if (w.subFrom !== undefined) {
      if (!Number.isInteger(ctx.arg) || ctx.arg < 0 || ctx.arg > row.maxArg) {
        fail(`save type ${type} needs ctx.arg 0..${row.maxArg} (chapter <= 9 @0x18b37b), got ${String(ctx.arg)}`);
      }
      sub = w.subFrom + ctx.arg;
    }
    out.push({ file: 'sfa', sub, key: rop5SaveKey('sfa') });
  }
  return Object.freeze(out);
}

/** Do the native gates let this type write? (flags = GameSwitch bytes) */
export function rop5WriteEnabled(flags, type) {
  const row = ROP5_SAVE_TYPES[type];
  if (!row) fail(`unknown save type ${String(type)} (want 0..6)`);
  const disabled = flags?.saveDisabled;
  const blocked = flags?.saveBlocked;
  if (!Number.isInteger(disabled) || !Number.isInteger(blocked)) {
    fail('flags need integers saveDisabled ([GS+0x27]) and saveBlocked ([GS+0x2f])');
  }
  if (disabled !== 0) return false;
  if (row.gated && blocked !== 0) return false;
  return true;
}

/**
 * Save/READ points fired by script opcodes (vm `save-data` / `network` /
 * `loading-view` / `scene` events map onto these). Cited in the header.
 */
export function rop5WritePointsForScriptOpcode(op, argv = []) {
  switch (op) {
    case 83: return Object.freeze([
      Object.freeze({ saveType: 5, onlyIfChanged: 'SetMainMenuClearEffect(1) @0x11116e -> @0x119fa4' }),
      Object.freeze({ saveType: 2 }), // @0x11117c
    ]);
    case 208: return Object.freeze([
      Object.freeze({ saveType: 5, onlyIfChanged: 'SetMainMenuClearEffect(1) @0x112dda -> @0x119fa4' }),
      Object.freeze({ saveType: 2 }), // @0x112de8
    ]);
    case 119: return Object.freeze([Object.freeze({ saveType: 0, loadingView: true, net: 'save119', state0x11: 1 })]); // @0x11190b
    case 121: return Object.freeze([Object.freeze({ saveType: 2, net: 'save121', state0x11: 1 })]); // @0x1119f5
    case 122: return Object.freeze([Object.freeze({ saveType: 3, arg: argv[0] })]); // ch = s8@8 @0x111ab3
    default: fail(`opcode ${String(op)} is not a save point (83/119/121/122/208 only)`);
  }
}

export function rop5ReadPointsForScriptOpcode(op, argv = []) {
  switch (op) {
    case 120: return Object.freeze([Object.freeze({ loadType: 1, loadingView: true })]); // @0x1119d9
    case 123: return Object.freeze([Object.freeze({ loadType: 4, arg: argv[0] })]); // @0x111ae9
    default: fail(`opcode ${String(op)} is not a load point (120/123 only)`);
  }
}

/** Host (non-script) write points, each proven at its call site. */
export const ROP5_HOST_WRITE_POINTS = Object.freeze({
  menuSave: Object.freeze({ saveType: 0, via: 'cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2f9' }),
  backToMain: Object.freeze({ saveType: 4, via: 'cGameInSystemMenu::PopupCB_BackToMainMenu @0x15242d' }),
  optionsClose: Object.freeze({ saveType: 1, via: 'cGameInOptionMenu @0x14dc22 (only when an option byte moved since OnConstruct @0x14c8e0; compares @0x14dbe2-0x14dc14)' }),
  mainMenuConstruct: Object.freeze({ saveType: 4, via: 'cGameMainMenuForm::OnSpriteEnd_MainForm @0x16009e (selector 1, the options button: PlusCntValueByGoal(8) @0x160090, then cGameInOptionMenu::CreateForm(1) @0x1600a4)' }),
  mainMenuClearEffectOff: Object.freeze({ saveType: 5, via: 'cGameMainMenuForm::OnSpriteEnd_MainForm @0x15ff28 -> SetMainMenuClearEffect(0) (only when GS+3 changes)' }),
  extraMenuItemRead: Object.freeze({ saveType: 2, via: 'cGameExtraMenu_Handler1::__Proc_ItemSelected @0x1320f4' }),
  extraMenuFileRead: Object.freeze({ saveType: 2, via: 'cGameExtraMenu_Handler2::__Proc_FileSelected @0x133d8a' }),
  provisionClose: Object.freeze({ saveType: 6, via: 'cGameProvisionPopup::__CloseForm @0x16e714 / cGameProvisionPopupNew::CloseForm @0x16f4c2' }),
  slmRandomToken: Object.freeze({ saveType: 0, via: 'cflSlmContainer::GetRandomTokenCB @0x1941a8' }),
  collectionClose: Object.freeze({ saveType: 2, via: 'collection close @0x129dba' }),
  profileClose: Object.freeze({ saveType: 2, via: 'profile dtor @0x16d880' }),
});

/* ---------------- round 5 (P5-P): the PORT play position ---------------- */

/** Envelope tag for the port play position (native lanes keep their own). */
export const ROP5_PLAY_POS_FORMAT = 'roomofprey5.playpos/1';

/** Required VM-section keys — the cflScript state shape vm.js reports
 *  (block/cursor + the tSCP_STACK_ENTRY snapshots Push @0x1d7e39 copies
 *  cursor/flag/state/pump/tf/file/block/chunk/control). PORT-ONLY section:
 *  the native save never carries the interpreter position (see header). */
export const ROP5_PLAY_POS_VM_KEYS = Object.freeze([
  'block', 'cursor', 'state', 'pump', 'control', 'chunk', 'file', 'tf',
  'groupOpen', 'threadOps', 'sametimeOps', 'netFlag', 'gmFired', 'flags',
  'pending', 'queue', 'stacked', 'waiter', 'localsDepth', 'stack', 'globals', 'locals',
]);

/** Required GAME-section keys: chapter + the identified cGameInGameState
 *  scalars + the opaque per-chapter scene lanes the Dg file carries. */
export const ROP5_PLAY_POS_GAME_KEYS = Object.freeze([
  'chapter', 'mainChar', 'loadNextMap', 'defScriptOffset', 'defLocked',
  'ingameEvt', 'slmBg', 'screenFx', 'item',
]);

const isInt = Number.isInteger;

function checkPosition(pos) {
  if (!pos || typeof pos !== 'object') fail('play position must be an object');
  for (const k of ['vm', 'game', 'audio', 'progress']) {
    if (!pos[k] || typeof pos[k] !== 'object') fail(`play position needs object member ${k}`);
  }
  for (const k of ROP5_PLAY_POS_VM_KEYS) {
    if (!(k in pos.vm)) fail(`play position vm section missing ${k}`);
  }
  if (!isInt(pos.vm.block) || !isInt(pos.vm.cursor) || !isInt(pos.vm.state) || !isInt(pos.vm.pump)
    || !isInt(pos.vm.control) || !isInt(pos.vm.chunk) || !isInt(pos.vm.file)
    || typeof pos.vm.tf !== 'boolean' || typeof pos.vm.groupOpen !== 'boolean'
    || typeof pos.vm.netFlag !== 'boolean' || typeof pos.vm.gmFired !== 'boolean'
    || !isInt(pos.vm.flags) || !isInt(pos.vm.pending) || !isInt(pos.vm.localsDepth)
    || typeof pos.vm.waiter !== 'boolean') {
    fail('play position vm scalars have the wrong types (block/cursor/state/pump/control/chunk/file integers, tf/groupOpen/netFlag/gmFired/waiter booleans)');
  }
  if (!Array.isArray(pos.vm.stack) || !Array.isArray(pos.vm.threadOps)
    || !Array.isArray(pos.vm.sametimeOps) || !Array.isArray(pos.vm.queue)
    || !Array.isArray(pos.vm.stacked) || !Array.isArray(pos.vm.globals)
    || !Array.isArray(pos.vm.locals)) {
    fail('play position vm arrays (stack/threadOps/sametimeOps/queue/stacked/globals/locals) malformed');
  }
  if (pos.vm.globals.length !== 32) fail(`play position globals need 32 slots, got ${pos.vm.globals.length}`);
  for (const g of pos.vm.globals) {
    if (!Array.isArray(g) || g.length !== 2 || !isInt(g[0]) || !isInt(g[1])) {
      fail('play position global slot needs [value, sign] integers');
    }
  }
  for (const frame of pos.vm.locals) {
    if (!Array.isArray(frame) || frame.length !== 8) fail('play position local frame needs 8 slots');
    for (const g of frame) {
      if (!Array.isArray(g) || g.length !== 2 || !isInt(g[0]) || !isInt(g[1])) fail('play position local slot needs [value, sign]');
    }
  }
  for (const e of pos.vm.stack) {
    for (const k of ['cursor', 'flag', 'state', 'pump', 'file', 'block', 'chunk', 'control']) {
      if (!isInt(e?.[k])) fail(`play position stack node missing integer ${k}`);
    }
    if (typeof e?.tf !== 'boolean') fail('play position stack node needs boolean tf');
  }
  for (const k of ROP5_PLAY_POS_GAME_KEYS) {
    if (!(k in pos.game)) fail(`play position game section missing ${k}`);
  }
  if (!isInt(pos.game.chapter) || !isInt(pos.game.mainChar)
    || !isInt(pos.game.loadNextMap) || !isInt(pos.game.defScriptOffset)
    || typeof pos.game.defLocked !== 'boolean') {
    fail('play position game scalars malformed (chapter/mainChar/loadNextMap/defScriptOffset ints, defLocked boolean)');
  }
  for (const [k, n] of [['ingameEvt', 21], ['slmBg', 104], ['screenFx', 12]]) {
    if (!Array.isArray(pos.game[k]) || pos.game[k].length !== n
      || pos.game[k].some((b) => !isInt(b) || b < 0 || b > 255)) {
      fail(`play position game.${k} needs ${n} byte values`);
    }
  }
  if (!Array.isArray(pos.game.item) || pos.game.item.length !== 15
    || pos.game.item.some((p) => !Array.isArray(p) || p.length !== 2 || !isInt(p[0]) || !isInt(p[1]))) {
    fail('play position game.item needs 15 s16 pairs');
  }
  const a = pos.audio;
  if (!a.opt || !Array.isArray(a.channels) || a.channels.length !== 6) {
    fail('play position audio section needs {opt, channels[6]}');
  }
  for (const c of a.channels) {
    if (!isInt(c?.index) || !isInt(c?.vol) || !isInt(c?.loop) || typeof c?.playing !== 'boolean'
      || !c?.fade || !c?.repeat) {
      fail('play position audio channel malformed (index/vol/loop/playing/fade/repeat)');
    }
  }
  if (typeof a.ducked !== 'boolean' || !isInt(a.duckRef)
    || typeof a.voicePlaying !== 'boolean' || typeof a.voiceLine !== 'boolean') {
    fail('play position audio flags malformed (ducked/duckRef/voicePlaying/voiceLine)');
  }
  if (a.heldBgm !== null && !isInt(a.heldBgm)) fail('play position audio.heldBgm must be int or null');
  const p = pos.progress;
  if (!isInt(p.curChapter) || !Array.isArray(p.clearChapters) || !Array.isArray(p.openChapters)
    || !p.completion || typeof p.completion !== 'object') {
    fail('play position progress needs {curChapter, clearChapters[], openChapters[], completion{}} (route screen inputs)');
  }
  return pos;
}

/**
 * Create + validate a play position from the live sections (vm state via
 * the P5-M seam, audio state via audio.js, route progress via
 * screens.js). Pure: returns a frozen plain object.
 */
export function createRoP5PlayPosition({ vm, game, audio, progress }) {
  if (!vm || !game || !audio || !progress) fail('createRoP5PlayPosition needs { vm, game, audio, progress }');
  checkPosition({ vm, game, audio, progress }); // before ANY member access: refusals must name the offender
  return Object.freeze({
    vm: {
      ...vm,
      stack: vm.stack.map((e) => ({ ...e })),
      globals: vm.globals.map((g) => [...g]),
      locals: vm.locals.map((f) => f.map((g) => [...g])),
      threadOps: [...vm.threadOps], sametimeOps: [...vm.sametimeOps],
      queue: [...vm.queue], stacked: [...vm.stacked],
    },
    game: {
      ...game,
      ingameEvt: [...game.ingameEvt], slmBg: [...game.slmBg],
      screenFx: [...game.screenFx], item: game.item.map((p) => [...p]),
    },
    audio: {
      opt: { ...audio.opt },
      channels: audio.channels.map((c) => ({ ...c, fade: { ...c.fade }, repeat: { ...c.repeat } })),
      ducked: audio.ducked, duckRef: audio.duckRef,
      voicePlaying: audio.voicePlaying, voiceLine: audio.voiceLine,
      heldBgm: audio.heldBgm ?? null,
    },
    progress: {
      curChapter: progress.curChapter,
      clearChapters: [...progress.clearChapters],
      openChapters: [...progress.openChapters],
      completion: { ...progress.completion },
    },
  });
}

/** Envelope for storage (JSON-safe). */
export function serializeRoP5PlayPosition(pos, savedAtMs = Date.now()) {
  checkPosition(pos);
  return { format: ROP5_PLAY_POS_FORMAT, savedAtMs, pos };
}

/** Install an envelope (object or JSON string) back to a validated position. */
export function installRoP5PlayPosition(input) {
  const env = parseRoP5SaveInput(input, 'play position');
  if (!env || typeof env !== 'object') fail('play position input must be an envelope or object');
  if (env.format !== undefined && env.format !== ROP5_PLAY_POS_FORMAT) {
    fail(`play position format ${String(env.format)} is not ${ROP5_PLAY_POS_FORMAT}`);
  }
  return createRoP5PlayPosition(env.pos ?? env);
}

/**
 * Map a play position onto the NATIVE lanes so the port's Dg save holds
 * the same values the device would persist:
 * - scvars: the 32 global VALUE words (native SaveScpVariable @0x10c535
 *   stores values only — the sign words are NOT persisted).
 * - sndEvt/fxRepeat: bgm+fx event vol slots (+0x58..; voice NOT saved —
 *   the save loop exits at fp==2 @0x189fc8). A mid-duck save therefore
 *   persists the DUCKED bgm event vol (ChSetVolBgm @0x10ef45 wrote it).
 * - the identified state scalars + mainChar + the opaque scene spans.
 * Opaque memcpy spans (m1..m15, env bytes, kgame/user) are NOT derivable
 * from a position: the shell copies them from the previous saved payload —
 * `rop5PlayPositionEdOverlay` merges a position over a previous `ed`.
 */
export function rop5PlayPositionEdOverlay(prevEd, pos) {
  checkPosition(pos);
  const base = prevEd === undefined ? createRoP5EmptyPayload('ed') : prevEd;
  if (!base || typeof base !== 'object') fail('rop5PlayPositionEdOverlay needs a previous ed field object');
  const ch = pos.audio.channels;
  const merged = {
    ...base,
    scvars: pos.vm.globals.map((g) => g[0]),
    bgm: [{ idx: ch[0].index, vol: ch[0].vol, loop: ch[0].loop }],
    fx: [1, 2, 3].map((i) => ({ idx: ch[i].index, vol: ch[i].vol, loop: ch[i].loop })),
    fxRepeat: [1, 2, 3].map((i) => ({ frames: ch[i].repeat.frames, isLoop: ch[i].repeat.isLoop })),
    mainChar: pos.game.mainChar,
    state_loadNextMap: pos.game.loadNextMap,
    state_defScriptOffset: pos.game.defScriptOffset,
    state_0x1c: pos.game.state_0x1c ?? base.state_0x1c ?? 0xffff,
    state_0x1e: pos.game.state_0x1e ?? base.state_0x1e ?? 0xffff,
    state_0x14: pos.game.state_0x14 ?? base.state_0x14 ?? 0,
    ingameEvt: [...pos.game.ingameEvt],
    slmBg: [...pos.game.slmBg],
    screenFx: [...pos.game.screenFx],
    item: pos.game.item.map((p) => [...p]),
  };
  return merged;
}

/**
 * Read back what the NATIVE lanes can resume (partial position): the audio
 * state that must resume, the script variables and the identified scene
 * scalars. No VM section — the device restarts the chapter script from its
 * head (`ROP5_NATIVE_RESUME_LIMITATION`); the port may still carry one.
 */
export function rop5PlayPositionFromNativeLanes({ ed, opt } = {}) {
  if (!ed || !opt) fail('rop5PlayPositionFromNativeLanes needs { ed, opt } (decoded dg + sfa0 payloads)');
  if (!Array.isArray(ed.fx) || ed.fx.length !== 3 || !Array.isArray(ed.fxRepeat) || ed.fxRepeat.length !== 3
    || !Array.isArray(ed.bgm) || ed.bgm.length !== 1 || !Array.isArray(ed.scvars) || ed.scvars.length !== 32) {
    fail('rop5PlayPositionFromNativeLanes ed lanes malformed (bgm[1]/fx[3]/fxRepeat[3]/scvars[32])');
  }
  const idle = () => ({ playing: false, fade: { target: 0, left: 0, interval: 0, step: 0 }, repeat: { frames: 0, counter: 0, isLoop: 0, guard: 0 } });
  return {
    audio: {
      opt: { bg: opt.bg, eff: opt.eff, voice: opt.voice, vib: opt.vib },
      channels: [
        { ...idle(), index: ed.bgm[0].idx, vol: ed.bgm[0].vol, loop: ed.bgm[0].loop },
        ...ed.fx.map((f, i) => ({
          ...idle(), index: f.idx, vol: f.vol, loop: f.loop,
          repeat: { frames: ed.fxRepeat[i].frames, counter: 0, isLoop: ed.fxRepeat[i].isLoop, guard: 0 },
        })),
        { ...idle(), index: -1, vol: 100, loop: 1 }, // voice NOT persisted (fresh 100 @0x11b298)
        { ...idle(), index: -1, vol: 100, loop: 1 },
      ],
      ducked: false, duckRef: -1, voicePlaying: false, voiceLine: false, heldBgm: null,
    },
    game: {
      chapter: ed.state_0x14, // 0 is also the fresh-init value: caller decides
      mainChar: ed.mainChar,
      loadNextMap: ed.state_loadNextMap,
      defScriptOffset: ed.state_defScriptOffset,
      defLocked: false,
      state_0x1c: ed.state_0x1c,
      state_0x1e: ed.state_0x1e,
      state_0x14: ed.state_0x14,
      ingameEvt: [...ed.ingameEvt],
      slmBg: [...ed.slmBg],
      screenFx: [...ed.screenFx],
      item: ed.item.map((p) => [...p]),
    },
    scvars: [...ed.scvars],
  };
}

/** Native resume limitation, verbatim, for shells that ask the lanes for a PC. */
export const ROP5_NATIVE_RESUME_LIMITATION =
  'UNKNOWN_NATIVE_RESUME:LoadField @0x14f111 restarts via world map load + defScriptOffset reseed; the engine never stores block/cursor/stack';
