// Pack 6 play-loop save lane: persist legs, checkpoint restore, block-start
// snapshots and manual save/load, moved out of the factory onto `rt`.
import { createRoP6GameSwitch, ROP6_SAVE_NS, writeRoP6Save, readRoP6Save, installRoP6Save, readRoP6SaveMapTail, readRoP6SaveVarsTail, readRoP6SaveInvTail, loadRoP6DData, rop6DFileName, rop6NormalizeSaveEnvelope, removeEpisodeCheckpoint, rop6DeleteDFileName, rop6NoteLastDSave, serializeRoP6Save } from '../core/save.js';
import { roP6SaveLeg, roP6LoadLeg } from '../ui/save-load.js';


// ---- offline save: the flag store is the whole point of the port ----
// GameSwitch::SaveDData @0x153ad5 memcpy's the event-bit table verbatim (round 2
// proved a script-set bit survives a save/reload byte-identically), so persisting
// boot.gameSwitch through `writeRoP6Save` is the autosave op114 is for. The engine
// persists no script PC, so the port stores its own position blob (block/frame)
// alongside — save.js treats that blob as opaque and only round-trips it.
function rop6LoopPositionBytes(rt, extra = {}) {
  // [p6-CT] the countdown rides the position blob (EventTimer::SaveTimerData
  // @0x1b3918 is inside GameUtilSave::SaveDData @0x1eff68, every D write):
  // `timer` = {initialMs, remainingMs, show, script} x3, absent when no slot
  // is armed (the device's all -1 payload). pauseFirst:false — timer.js.
  // [p6-FAN] gap 4: the device's save[0] cover level (GetEffectSaveData
  // @0x1a64b8: busy ? level : 0xff) + the exact lane state as a PORT extension
  // (the port's same-tick release routinely saves mid-wipe, unreachable on
  // the device; Coverd-alone would strand the player behind black — FAN1 §2.4).
  // [p6-INT6] merge: both carries ride the blob (CT timer + FAN cover).
  const t = rt.timer.saveData(rt.frame, { pauseFirst: false });
  return new globalThis.TextEncoder().encode(JSON.stringify({
    block: rt.block, frame: rt.frame, clear: rt.ROP6_PLAY_CLEAR_COLOR, ...(t ? { timer: t } : {}), cover: rt.coverLane.saveLevel(), coverSnap: rt.coverLane.snapshot(), ...extra,
  }));
}
// [p6-AS step 8] the server snapshot rides the envelope's `srv` field:
// every store write syncs gs.netServer first (serialize() is a pure
// JSON stringify — never throws on the module's own state).
function rop6LoopSyncNetServer(rt) {
  rt.session.gameSwitch.netServer = rt.net.serialize();
}
// [p6-INT4] INT4b: the session refusal the safe storage latched (null on a
// persisting store; 'storage-denied'/'storage-full' on a memory session).
// A raw store (unit tests, pre-RB callers) has no such property: persisting.
function rop6LoopStorageSessionRefusal(rt) {
  try {
    const r = rt.storage ? rt.storage.rop6MemoryRefusal : null;
    return typeof r === 'string' && r ? r : null;
  } catch { return null; }
}
// [p6-INT4] INT4b: every LANDED save says whether it persists. A memory
// session lands the write AND names the session refusal (saved:true,
// persistent:false, refusal set) — the loop never stays silent either way.
function rop6LoopWithSessionPersistence(rt, result) {
  const mem = rt.storageSessionRefusal();
  result.persistent = mem === null;
  if (mem !== null) result.refusal = mem;
  return result;
}
function rop6SaveCaseOf(caseArg, slotsArg, rest) {
  if (Number.isInteger(caseArg)) return caseArg;
  if (Array.isArray(slotsArg)) return undefined;
  if (rest?.via === 'opt') return 3;
  if (rest?.via === 'chapter-clear') return 0;
  if (rest?.auto === false && (rest?.via === null || rest?.via === undefined)) return 2;
  if (rest?.via === 'net-leg') return 2;
  return undefined;
}

function rop6IsALaneWrite(rest) {
  return (rest?.auto === false && rest?.via == null) || rest?.via === 'opt' || rest?.via === 'net-leg';
}

function rop6PersistInvLeg(rt, rest) {
  if (!rop6IsALaneWrite(rest)) return rt.session.inventorySave();
  return rt.storage ? readRoP6SaveInvTail(rt.storage, rt.session.gameSwitch.epiNum) : null; // [P6-C09] the live episode's D file (per-episode record)
}

function rop6PersistMapLeg(rt, rest) {
  if (!rop6IsALaneWrite(rest)) return rt.mapLegForWrite(); // [p6-RS] the D tail's Map leg (SaveDData @0x1eff7c/@0x1eff8e)
  return rt.storage ? readRoP6SaveMapTail(rt.storage, rt.session.gameSwitch.epiNum) : null; // [P6-C09] per-episode record
}

function rop6LoopPersistStore(rt, extra) {
  rt.syncNetServer();
  // [P6-C01] the native Save case (GameUtilSave::Save @0x1f0c20 tbb
  // @0x1f0c48) rides every write explicitly: an explicit saveCase wins;
  // the option write is Save(3) (OptionMenu::__SaveOptionData
  // @0x1cb9e6), the op116 shape (auto:false, no via) is Save(2)
  // @0x19b994 (the op198 Save(2) @0x19b584 rides the same shape, P6-C10),
  // a chapter clear is Save(0) @0x198c8e, and a net leg
  // without a named case falls back to Save(2) (net.js passes the real
  // case per leg). A-only cases merge only their A slots into the
  // stored envelope and leave its D checkpoint untouched (save.js).
  const { saveCase: caseArg, saveASlots: slotsArg, ...rest } = extra ?? {};
  const saveCase = rop6SaveCaseOf(caseArg, slotsArg, rest);
  // [p6-AO round 10] the live inventory rides inv (27 bytes,
  // Item::SaveInven @0x14def0's shape; null when fresh-empty keeps the
  // key absent — the device persists it in the D per-slot span
  // (SaveDData @0x19be78, after the 2xi32 @0x19be50-6e, before the name
  // prep @0x19b884/@0x155684 + 0x80 memcpy @0x19be98); the port's D does
  // NOT mirror the full native D layout, so the envelope carries it.
  // [p6-KINV] ...except on an A-lane write, which must not touch the D Item
  // span (OptionMenu case 3 @0x1cb9f2, op116 case 2 @0x1f0cb0, and the T37
  // net leg's Save(7)+Save(6)+Save(9) @0x1ee360-0x1ee37c all write A only: the D file
  // keeps its span, so the envelope carries the STORED span forward
  // verbatim; a D write — op114 autosave / explicit / manual, cases
  // 0/1 — carries the LIVE span, the map/vars precedent below).
  const inv = rop6PersistInvLeg(rt, rest);
  // [p6-TLC] F1: op116 is A-only on device (Save case 2 @0x1f0cb0 =
  // SaveAData(3)+SaveAData(6), no D write — op116 case @0x19b990-9c) so it
  // must not arm or invent the D tail's Map leg: carry the STORED leg
  // forward instead of the live Map+8 (op116 <=> auto:false with no via —
  // autosave's script-save shape; op114/manual/explicit keep RS's rule).
  // In band 267 the live leg is {243,-1} (dead 243000 stub) while the stored
  // leg is the last op114's (map 267 → 267000 → session replay, the device).
  const map = rop6PersistMapLeg(rt, rest);
  const vars = rt.varsLegForWrite(rest); // [p6-SF2] the D span's script bank (SaveScpVariable @0x18ec85)
  // [p6-INT6] merge: TLC map discriminator (HEAD) + SF2 vars leg (same discriminator shape, disjoint keys — V-SF2 claim 9: no conflict)
  // [P6-C01] the resolved Save case (or a multi-Save leg's A-slot list)
  // dispatches the write in save.js; A-only cases ignore the
  // position/tails computed above and carry the stored ones forward.
  const keys = writeRoP6Save(rt.storage, rt.session.gameSwitch, rt.positionBytes(rest), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), ...(saveCase !== undefined ? { saveCase } : {}), ...(Array.isArray(slotsArg) ? { saveASlots: slotsArg } : {}) });
  rt.rbNoteSaved(); // [p6-RB] PH-14: a landed save outranks the current block-start snapshot
  return rt.withSessionPersistence({ saved: true, keys, block: rt.block, frame: rt.frame, map, ...rest }); // [p6-INT4] INT4b
}
// [p6-RS] THE MAP SINGLETON'S WORDS, port side. lastMap IS Map+8 (the
// k:'map' ChangeMap store @0x1b022c, the StartGame arm @0x1c79da, and the
// continue restore below = LoadDData @0x1f0398); unarmed it is -1 (Map::Init
// @0x1c780e). Map+0xc is -1 on every shipped path: ChangeMap's three
// THEATER callers pass r2 = -1 (@0x19ab92, @0x19abbe, @0x19b93e), the
// StartGame arm stores -1 (@0x1c79e2), and the only other writer —
// ShowSubField's SetMapInfo (@0x1c7a4c/@0x1c7a8e) — runs only from T
// op238/op239 (GameScript cases @0x19a890/@0x19a8ae), which ship ZERO
// commands (census, RS1 §2).
function rop6LoopMapTail(rt) {
  return { id: rt.lastMap !== null ? rt.lastMap : -1, sub: -1 };
}
/** [p6-RS] The Map leg a store write carries. GameUtilSave::Save @0x1f0c20
 *  writes the D file (and its Map words) only in case 0 (SaveDFile(11,epi)
 *  + A{3,4,6} @0x1f0c82-@0x1f0caa) and case 1 (SaveDFile(slot) @0x1f0c56-
 *  @0x1f0c6a); of its 35 callers only FOUR pass those cases, all IN-SCENE:
 *  GameScript::SetSwitchClear @0x198c96 (r1 = #0 @0x198c8e), the two
 *  SetThreadFunc save ops @0x19b9de (#0 @0x19b9d0) / @0x19b97e (#1
 *  @0x19b964), and InGameMenu::SaveNetCB @0x1c9eb8 (r1 = r2 = 0 on its
 *  success leg); the other 31 (OptionMenu @0x1cb9f2, the ScreenRate exit
 *  @0x1cf6d8, the network legs, the menus) pass A-lane cases 2-9 and leave
 *  the D file untouched. The port rewrites the whole envelope on every
 *  write, so: an armed Map+8 is written; with none armed in this process
 *  the STORED words are carried forward verbatim (the D file the device
 *  would not have rewritten); a pre-RS envelope has none and stays legacy
 *  (never an invented map). */
function rop6LoopMapLegForWrite(rt) {
  if (rt.lastMap !== null) return { id: rt.lastMap, sub: -1 };
  return rt.storage ? readRoP6SaveMapTail(rt.storage, rt.session.gameSwitch.epiNum) : null; // [P6-C09] the file this write rewrites
}
/** [p6-SF2] The script bank a store write carries. SaveDData @0x1eff58
 *  calls SaveScpVariable on EVERY D write, so op114 / explicit / net-leg
 *  / chapter-clear writes carry the LIVE bank. op116 is A-only (TLC-F1:
 *  no D span is rewritten), so an op116-shape write (extra.auto === false
 *  with no via — autosave's script-save shape) carries the STORED bank
 *  forward verbatim (TLC's op116 rule, applied to vars; a pre-SF2
 *  envelope has none and the key stays absent, never an invented bank).
 *  [p6-KINV] the options write is A-only too (OptionMenu case 3 @0x1cb9f2,
 *  SaveAData only — the D file keeps its bank), so via 'opt' carries the
 *  STORED bank forward as well (a hub ScreenRate/options write over a
 *  reloaded save must not wipe the bank the next Continue restores). The
 *  T37 net leg's Save(7)+Save(6)+Save(9) @0x1ee360-0x1ee37c is A-only too, so via
 *  'net-leg' carries the STORED bank forward as well (a boot-login exchange
 *  over a progress file must not wipe the bank either). */
function rop6LoopVarsLegForWrite(rt, extra = {}) {
  if (extra && ((extra.auto === false && (extra.via === null || extra.via === undefined)) || extra.via === 'opt' || extra.via === 'net-leg')) {
    return rt.storage ? readRoP6SaveVarsTail(rt.storage, rt.session.gameSwitch.epiNum) : null; // [P6-C09] per-episode record
  }
  return rt.session.scriptVarsSave();
}
/** [p6-RS] THE DEVICE CONTINUE (record RS1-resume.md). Both Continue legs
 *  call StartGame with newGame 0 — EpisodeMenu mode 5 (@0x1db170 /
 *  @0x1da70a) -> `bl StartGame` @0x1d9a10 (r1 = #0 @0x1d9a0c), MainMenu
 *  @0x1e2d4e (r1 = #0 @0x1e2d3a) — so StartGame SKIPS the map arm (`cmp
 *  r7,#0; bne` @0x1c8ea0-a2), runs Load(save, 1, ...) @0x1c8ed4 -> case 1
 *  @0x1f0dd2 -> LoadDFile @0x1f0e08 -> LoadDData restores Map+8/+0xc
 *  (@0x1f0398/@0x1f03b2), then SetIngameState(5) @0x1c8ee0 ->
 *  LoadIngameState case 5 @0x1c8cec: Map::ShowField @0x1c8cfe +
 *  Item::InitCursorValue @0x1c8d08. ShowField @0x1c9084 shows Map+8 (its
 *  itte @0x1c9096 picks (Map+8, -1) while Map+0xc == -1; cSlm::ShowField
 *  @0x1c90aa — the camera comes from the field object's own position,
 *  GetPosition @0x204a26 + vtbl+0x2c @0x204a34: NO camera is saved), arms
 *  the shown record's band (+0x20) while [Event+8] is clear (cbnz
 *  @0x1c90b6, SetScriptOffset @0x1c90c4, strb 0 @0x1c90cc), and tail-calls
 *  RunMapFirstScript(0) @0x1c90d6: slot [Map+0x18] == -1 -> RunEventScript
 *  (0, 0) @0x1c9064 -> RunSavedScriptNum adds [Event+4] (@0x1c8f80-82) =
 *  the BAND script; an armed slot fires raw (@0x1c9034). `restoreOnly`
 *  stops after the Map+8 restore (the episode entry's own fireStart then
 *  runs the same ShowField moment through mapFirstScript). A tail the
 *  port cannot show refuses BY NAME (the host then resumes the legacy
 *  way): an inner field (Map+0xc != -1: cSlm::ShowField(Map+0xc, Map+8,
 *  [Map+0x10], [Map+0x14]) shows a parent + inner pair the port has no
 *  view for), or a negative map. A record not yet resident returns
 *  { pending } so the host can land the fetch first (the device's records
 *  are resident from boot; the port fetches). */
function rop6LoopContinueSaved(rt, tail, { restoreOnly = false, inv } = {}) {
  if (!tail || !Number.isInteger(tail.id) || !Number.isInteger(tail.sub)) return { refusal: 'rop6-continue-no-map-tail' };
  if (tail.sub !== -1) return { refusal: `rop6-continue-inner-field-unmodelled:${tail.id}/${tail.sub} (Map+0xc != -1: ShowField @0x1c9096 would show parent ${tail.sub} + inner ${tail.id}; no shipped command arms an inner field)` };
  if (tail.id < 0) return { refusal: `rop6-continue-map-negative:${tail.id} (Map+8 never armed — Map::Init @0x1c780e stores -1)` };
  rt.lastMap = tail.id; // LoadDData `str r0,[r7,#8]` @0x1f0398
  rt.fieldHold = null; // a menu entry is a new scene (the startEpisode precedent)
  rt.selectClose = null; // [P6-C03] a menu entry drops any close in flight
  // [p6-KINV] LoadDData's Item leg (Item::LoadInven THEATER @0x19e75c, called
  // from LoadDData @0x1f03b8 after the Map words): [P6-C02] the host Continue
  // restores the Item leg in `loadCheckpoint` (Load case 1) and passes no
  // `inv`; an `inv` passed here restores it (the kinv contract). A corrupt
  // carry refuses with the session untouched (installRoP6Save already
  // fail-closes corrupt to null, so a non-null carry is always 27 valid bytes).
  if (inv !== undefined && inv !== null) rt.restoreInventory(inv);
  // The new scene starts at restore time on BOTH legs (the episode leg's
  // fireStart only fires the ShowField moment): the per-scene counters, the
  // TL no-form stop, and the item cursor.
  rt.chases = 0; // StartGame's SetIngameState(5) begins a NEW scene (the per-scene tripwire, startEpisode's precedent)
  rt.unattended = 0; // [p6-INT3] RB x RS: a scene start begins a fresh unattended chain (startBlock's rule, PH-01)
  rt.talentUiStop = null; // [p6-INT3] TL x RS: the new scene clears TL's no-form stop (startBlock/startEpisode's rule) ...
  rt.talentSceneOpened = false; // [p6-INT3] ... and its opened-form mark, so a no-form talent op of THIS scene stops BY NAME
  rt.session.initItemCursor(); // LoadIngameState case 5 @0x1c8d08 (Item::InitCursorValue THEATER @0x19e1fc)
  const fs = rt.session.fieldState();
  const resident = rt.fieldRecords.has(tail.id) || (fs.loaded && fs.fieldNo === tail.id);
  if (restoreOnly) return { restored: true, map: tail.id, resident };
  if (!resident) return { pending: true, map: tail.id };
  const r = rt.mapFirstScript(); // ShowField @0x1c9084 -> record swap + band arm -> RunMapFirstScript @0x1c90d6
  const shown = rt.session.fieldState();
  return { ...r, map: tail.id, fieldNo: shown.fieldNo, band: shown.band };
}
/** [P6-C09] THE CONTINUE'S D FILE. Load case 1 @0x1f0dd2 ends in LoadDFile(11, ldrsb [GS+0xa])
 *  @0x1f0dfe-0x1f0e08 -> GameUtilSave::LoadDData @0x1f0260 -> GameSwitch::LoadDData (bl @0x1f035c
 *  -> 0x1a4f58): the selected episode's GameSwitch payload (the event bits etc.) replaces the live
 *  store's. The episode word is what Load case 1 leaves: LoadKData's [GS+0xa] (@0x1a26c8) on the hub
 *  leg (Load(1,-1)), SetCurEpisodeIdx(epi) (@0x1f0df4) on the row leg (Load(1,row)). Nothing else
 *  here: InitNonSaveGameData, the K install, the init-mode leg and the vars/inv rules are Load
 *  case 1's other legs (RS/SF2/KINV keep theirs). `bytes` = the record's decoded D payload
 *  (readRoP6Save().dBytes). A corrupt payload refuses by name with the live store untouched.
 *  [P6-C02] the host legs use `loadCheckpoint`; this GameSwitch-payload-only seam stays for the C09 tests R2/R4. */
function rop6LoopLoadSavedD(rt, bytes, { epi = null } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { loaded: false, skip: 'rop6-continue-no-d-file' };
  try {
    loadRoP6DData(createRoP6GameSwitch({ patchPolicy: rt.patchPolicy }), bytes); // dry run: never a half-written live store
  } catch (err) {
    return { loaded: false, refusal: `rop6-continue-d-corrupt:${String(err?.message ?? err).slice(0, 80)}` };
  }
  loadRoP6DData(rt.session.gameSwitch, bytes);
  if (Number.isInteger(epi)) rt.session.setCurEpisodeIdx(epi);
  return { loaded: true, bytes: bytes.length, epi: Number.isInteger(epi) ? epi : null };
}
/** [P6-C02] GameUtilSave::InitDData @0x1efe10: the LoadDData init leg (@0x1f0274-0x1f0276 -> @0x1f03e4) and the
 *  Load case 0 tail (b.w @0x1f0d94). InitSaveDGameData @0x1efe1a, InitScpVariable @0x1efe24, InitTimer(-1)
 *  @0x1efe34, Item::Init @0x1efe40 (InitCursorValue + InitInven), ClearEffectList @0x1efe50. */
function rop6LoopInitDData(rt) {
  const r = rt.session.gameSwitch.initSaveDGameData();
  rt.session.scriptVarsLoad(null); // 32 globals = 0 (@0x18ec34)
  rt.timer.init(-1); rt.timerHud = false; // InitTimer(-1) @0x1b36e4
  rt.session.inventoryLoad(null); // InitInven @0x19e184: 9 x (-1, 0)
  rt.session.initItemCursor(); // InitCursorValue @0x19e1fc
  rt.coverLane.reset(); rt.coverNudgePending = null; // ClearEffectList @0x1a6290 (the port's one effect object; P6-C74 owns the rest)
  rt.rop6ResetSceneFx(rt.sceneFx);
  rt.rop6SyncAudioVib(rt.audio, rt.session.gameSwitch);
  return r;
}
/** [P6-C02] U1: GameUtilSave::Load case 0 @0x1f0d7e, the load every StartGame(new=1) runs (Load(sxtb(new^1))
 *  @0x1c8eba-0x1c8ed4; EpisodeMenu's one new=1 site @0x1d99b0 = NewStart, mission row and side row Start):
 *  InitNonSaveGameData(1) @0x1f0d88, then InitDData (tail b.w @0x1f0d94). [GS+0xa] is already the new episode
 *  (StartGame's SetCurEpisodeIdx @0x1c8f2e runs before the Load), so InitCurBigGoal(1) clears ITS bigGoal word. */
function rop6LoopNewGameLoad(rt) {
  rt.saveLocked = 0; // strb 0,[GameUtilSave+0x36] @0x1a43fe
  rt.session.gameSwitch.initNonSaveGameData(true); // r1 = 1 @0x1f0d80: + ReturnScriptCosData per char @0x1a441c-0x1a4432
  return rt.initDData();
}
/** [P6-C02] THE CHECKPOINT INSTALL: GameUtilSave::Load case 1 @0x1f0dd2, the one path every Continue
 *  (EpisodeMenu Load(1,row) @0x1d9a10, MainMenu Load(1,-1) @0x1e2d4e) and the in-game Load (Load(1,-1,-1)
 *  @0x1c9e0e) takes:
 *   1. InitNonSaveGameData(0) @0x1f0dde;
 *   2. LoadAData(3) @0x1f0de6 -> LoadKData @0x1a2688 (every K span; [GS+0xa] = K header #2 @0x1a26c8);
 *   3. epi != -1 -> SetCurEpisodeIdx(epi) @0x1f0df4;
 *   4. LoadDFile(11, ldrsb [GS+0xa]) @0x1f0dfe-0x1f0e08: no file -> zeroed buffer @0x1f04d0-0x1f04ec -> slot bit
 *      clear (GetBitSwitch @0x1f049e) -> InitDData @0x1f03e4; else LoadDData: GameSwitch::LoadDData @0x1f035c,
 *      LoadScpVariable @0x1f036a, LoadTimerData @0x1f0378, Map+8/+0xc @0x1f0398/@0x1f03b2 (returned: the host's
 *      continueSaved / loadManual writes Map+8 before the ShowField), Item::LoadInven @0x1f03b8, SetEffect_bySaveData
 *      @0x1f03da (the position's cover rides back; P6-C74 owns that restore).
 *  A record without `legacy` is what the current writer wrote: an absent `vars` is the all-zero bank and an absent
 *  `inv` the empty inventory (both are omitted only when empty). A migrated v1 record (`legacy: 1`) keeps the
 *  pre-C02 rule for absent tails ('keep' = live; loadManual passes 'reset'). The lanes no Load reads stay live:
 *  episode states (GS+0x32554), GS+8 and the bridge server snapshot. A refused read changes NOTHING. */
function rop6CheckpointRead(rt, epi) {
  let raw = null;
  let rd = null;
  try {
    raw = rt.storage ? rt.storage.getItem(ROP6_SAVE_NS + 'save') : null;
    // dry run: parse + foreign check + decode into a FRESH store (throws on a corrupt A or D payload)
    if (raw !== null && raw !== undefined) rd = readRoP6Save(rt.storage, Number.isInteger(epi) ? { epi } : {});
  } catch (err) {
    return { refusal: 'rop6-load-read-failed:' + String(err?.message ?? err).slice(0, 80) };
  }
  return { raw, rd };
}

function rop6CheckpointInstallK(rt, raw, rd) {
  if (!rd) return null;
  const g = rt.session.gameSwitch;
  const keep = { states: Uint8Array.from(g.epiStates), maxEpi: g.summaryMaxEpi, srv: g.netServer };
  g.netServer = null;
  installRoP6Save(JSON.parse(raw), { into: g, aSlots: ['k'], epi: rd.epi });
  const srv = typeof g.netServer === 'string' && g.netServer.length ? g.netServer : null;
  g.epiStates.set(keep.states); g.summaryMaxEpi = keep.maxEpi; g.netServer = keep.srv;
  return srv;
}

function rop6CheckpointPositionOf(rd) {
  if (!rd.vm || !rd.vm.length) return null;
  let position = null;
  try { position = JSON.parse(new globalThis.TextDecoder('utf-8').decode(rd.vm)); } catch { position = null; }
  return position && typeof position === 'object' ? position : null;
}

function rop6CheckpointDTails(rt, rd, explicit) {
  let vars = 'kept'; // LoadScpVariable @0x1f036a (32 words, str [r6,#4]! @0x18ec74)
  if (rd.vars) { rt.session.scriptVarsLoad(rd.vars); vars = 'loaded'; } else if (explicit) { rt.session.scriptVarsLoad(null); vars = 'zero'; }
  const position = rop6CheckpointPositionOf(rd); // the port position blob (block/frame/timer/cover)
  const timerCarried = Boolean(position && position.timer);
  const timerLeg = rt.loadTimerCarry(timerCarried ? position.timer : null); // LoadTimerData @0x1f0378 (absent = all -1)
  let inv = 'kept'; // Item::LoadInven @0x1f03b8 (9 slots, cmp r5,#0x24 @0x19e796)
  if (rd.inv) { rt.restoreInventory(rd.inv); inv = 'loaded'; } else if (explicit) { rt.restoreInventory(null); inv = 'empty'; }
  return { vars, position, inv, timerLeg, timerCarried };
}

function rop6LoopLoadCheckpoint(rt, { epi = null, legacyTails = 'keep' } = {}) {
  const read = rop6CheckpointRead(rt, epi);
  if (read.refusal) return { loaded: false, refusal: read.refusal };
  const { raw, rd } = read;
  const g = rt.session.gameSwitch;
  // 1. InitNonSaveGameData(0) @0x1f0dde (movs r1,#0 @0x1f0dd4)
  rt.saveLocked = 0; // strb 0,[GameUtilSave+0x36] @0x1a43fe
  g.initNonSaveGameData(false);
  // 2. LoadAData(3) @0x1f0de6: the K install (+ the record's GameSwitch payload when it has one; disjoint lanes)
  const srv = rop6CheckpointInstallK(rt, raw, rd);
  // 3. epi != -1 -> SetCurEpisodeIdx(epi) @0x1f0df4 (the EpisodeMenu leg)
  if (Number.isInteger(epi)) rt.session.setCurEpisodeIdx(epi);
  const epiNow = g.epiNum | 0;
  // 4. LoadDFile(11, ldrsb [GS+0xa]): no file for the episode -> InitDData
  if (!rd || (!rd.hasD && !rd.dLegacy)) {
    rt.initDData();
    return { loaded: true, installed: Boolean(rd), init: true, legacy: false, epi: epiNow, dName: rop6DFileName(epiNow), bytes: 0,
      map: null, position: null, vars: 'init', inv: 'init', timer: null, timerCarried: false, srv };
  }
  const explicit = !rd.dLegacy || legacyTails === 'reset';
  const tails = rop6CheckpointDTails(rt, rd, explicit);
  return { loaded: true, installed: true, init: false, legacy: rd.dLegacy, epi: epiNow, dName: rd.dName, bytes: rd.dBytes ? rd.dBytes.length : 0,
    map: rd.map, position: tails.position, vars: tails.vars, inv: tails.inv, timer: tails.timerLeg, timerCarried: tails.timerCarried, srv };
}
// ---- [p6-RB] PH-14: THE LIFECYCLE SAVE. A browser discards a hidden tab
// without warning; the device's suspend lane saves NOTHING
// (cGfMain::HandleAppSuspend @0x149398 -> cGameManager::NotifySuspend
// @0x18faec: cSoundEngineController::NotifySuspend @0x18d588 + each state's
// NotifySuspend; IngameMain::NotifySuspend @0x1c7728 only pauses IngameEvent
// @0x1b2f9c and sets [+0x17] — no Save call in the lane). So the port adds a
// save on hide, and writes ONLY a state the device itself could have written:
// the store as it stood when the CURRENT block was fired — exactly what an
// op114 opening that block writes (303 of the 806 shipped op114 sites are the
// first command after the block's op1 marker). Never a mid-block store: a
// reload restarts the block (the engine persists no PC), so a mid-block
// store would replay the block's first half on top of its own effects (block
// 4040's item pickup would run twice). Written only when that snapshot is
// newer than the last landed save, and never over a save another writer
// landed (a transfer import, a second tab). ----
function rop6LoopRbReadStored(rt) {
  try { return rt.storage ? rt.storage.getItem(`${ROP6_SAVE_NS}save`) : null; } catch { return null; }
}
function rop6LoopRbNoteSaved(rt) {
  rt.rbSeq += 1;
  rt.rbSavedSeq = rt.rbSeq;
  rt.rbKnownSave = rt.rbReadStored();
}
// [p6-INT3] RB x RS: the lifecycle leg writes "exactly what an op114 opening that block
// writes" — and every op114 write now carries RS's D-tail Map leg (SaveDData
// @0x1eff7c/@0x1eff8e). Same rule as mapLegForWrite: an armed Map+8 (lastMap) is
// written; with none armed in this process the STORED words are carried forward. The
// stored envelope is the one this session knows (rbKnownSave: the lifecycle write
// refuses whenever storage no longer equals it), parsed once per change. Without
// the leg a hide-time save would turn the next Continue into the named legacy lane.
function rop6LoopRbSnapMapLeg(rt) {
  if (rt.lastMap !== null) return { id: rt.lastMap, sub: -1 };
  const raw = rt.rbKnownSave ?? null;
  const epi = rt.session.gameSwitch.epiNum; // [P6-C09] the record of the file this write rewrites
  if (rt.rbSnapTail.raw !== raw || rt.rbSnapTail.epi !== epi) rt.rbSnapTail = { raw, epi, tail: raw === null ? null : readRoP6SaveMapTail({ getItem: () => raw }, epi) };
  return rt.rbSnapTail.tail;
}
/** [P6-C09] The stored envelope this session knows (rbKnownSave) as a v2 object, parsed once per
 *  change: the snapshot's `prior`, so the lifecycle write replaces ONLY the live episode's D file
 *  and keeps every other episode's. A foreign/corrupt value is no prior (as writeRoP6Save). */
function rop6LoopRbPriorEnv(rt) {
  const raw = rt.rbKnownSave ?? null;
  if (rt.rbSnapPrior.raw !== raw) {
    let env = null;
    if (raw !== null) {
      try { env = rop6NormalizeSaveEnvelope(raw); } catch { env = null; }
    }
    rt.rbSnapPrior = { raw, env };
  }
  return rt.rbSnapPrior.env;
}
function rop6LoopRbSnapBlockStart(rt) {
  if (!rt.storage) { rt.rbStartSnap = null; return; }
  try {
    if (rt.rbKnownSave === undefined) rt.rbKnownSave = rt.rbReadStored();
    const inv = rt.session.inventorySave();
    const map = rt.rbSnapMapLeg(); // [p6-INT3] RB x RS: the block-START write carries the D-tail Map leg like op114's
    const vars = rt.session.scriptVarsSave(); // [p6-SF2] RB x SF2: the block-START bank (captured at the snapshot, like the store — never the mid-block bank)
    const env = serializeRoP6Save(rt.session.gameSwitch, rt.positionBytes({ via: 'lifecycle', auto: true }), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), prior: rt.rbPriorEnv() });
    // the srv lane exactly as syncNetServer + writeRoP6Save would carry it,
    // without touching gs.netServer (a snapshot must not change the store)
    const srv = rt.net.serialize();
    if (typeof srv === 'string' && srv.length) env.srv = srv;
    else delete env.srv;
    rt.rbSeq += 1;
    rt.rbStartSnap = { env, dName: rop6DFileName(rt.session.gameSwitch.epiNum), lastD: { ...rt.session.gameSwitch.lastDSave }, block: rt.block, frame: rt.frame, seq: rt.rbSeq };
  } catch (err) {
    // a snapshot never breaks the fire, and is never silently lost: the
    // lifecycle save of THIS block names the failure (never an older block's state)
    rt.rbSeq += 1;
    rt.rbStartSnap = { failed: `rop6-life-snapshot-failed:${String(err?.message ?? err).slice(0, 120)}`, block: rt.block, frame: rt.frame, seq: rt.rbSeq };
  }
}
/** Persist the current block's START state (see above). Returns
 *  { saved:true, keys, block, frame, via } | { saved:false, skip|refusal }. */
function rop6LoopLifecycleSave(rt, { via = 'lifecycle' } = {}) {
  if (!rt.storage) return { saved: false, refusal: 'rop6-save-no-storage' };
  // [p6-TLC] F2: a live talent form means the session is mid-interrogation —
  // the device suspend lane saves nothing (HandleAppSuspend @0x149398 calls
  // NotifySuspend @0x18faec with no Save bl; IngameMain::NotifySuspend
  // @0x1c7728 only sets [+0x17] and pauses IngameEvent), and any mid-session
  // write invents D-state (Map leg and/or in-session flags) no device op114
  // could hold — in band 267 it writes {243,-1} and Continue strands on the
  // dead 243000 stub. Skip: the next Continue replays the last real save's
  // band, exactly the device's cost (replay what the device replays).
  if (rt.talentUi?.state()?.alive) return { saved: false, skip: 'rop6-life-talent-live (a talent interrogation is open — the device suspend lane saves nothing; the stored save stays the newest state)', block: rt.rbStartSnap?.block ?? rt.block };
  if (!rt.rbStartSnap) return { saved: false, skip: 'rop6-life-no-block (no block started this session — the stored save is already the newest state)' };
  if (rt.rbStartSnap.seq <= rt.rbSavedSeq) return { saved: false, skip: 'rop6-life-up-to-date (a save landed after the current block started)', block: rt.rbStartSnap.block };
  if (rt.rbStartSnap.failed) return { saved: false, refusal: rt.rbStartSnap.failed, block: rt.rbStartSnap.block };
  if (rt.saveLocked) return { saved: false, refusal: 'rop6-save-locked:+0x36 (THEATER GameUtilSave::Save @0x1f0c20: ldrb [+0x36] @0x1f0c26, nonzero -> return @0x1f0c32 — the lifecycle write is skipped too)' }; // [p6-RB] verify:RB mustFix 2 (was the ORIGINAL blob's @0x19c83e)
  if (rt.rbReadStored() !== (rt.rbKnownSave ?? null)) return { saved: false, skip: 'rop6-life-foreign-save (the stored save changed under this session — never overwritten)', block: rt.rbStartSnap.block };
  const key = `${ROP6_SAVE_NS}save`;
  let written;
  try {
    // [P6-C09] the write instant stamps the record of the file this snapshot rewrites (the former top-level savedAtMs)
    const snapEnv = rt.rbStartSnap.env;
    const snapRec = snapEnv.dFiles ? snapEnv.dFiles[rt.rbStartSnap.dName] : null;
    written = snapRec ? { ...snapEnv, dFiles: { ...snapEnv.dFiles, [rt.rbStartSnap.dName]: { ...snapRec, savedAtMs: Date.now() } } } : snapEnv;
    rt.storage.setItem(key, JSON.stringify(written));
  } catch (err) {
    rt.lastSave = { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}`, auto: true, via };
    return rt.lastSave;
  }
  rt.rbNoteSaved();
  // [P6-C08] the snapshot's A carries the slot-4 body its serialise assembled (SaveLastDSaveInfo @0x1f0628):
  // the runtime record follows the landed write (SetLastSaveEpiNumAndClear(1, ...) @0x1f06c2)
  if (rt.rbStartSnap.lastD) rop6NoteLastDSave(rt.session.gameSwitch, written, rt.rbStartSnap.lastD);
  rt.lastSave = rt.withSessionPersistence({ saved: true, keys: [key], block: rt.rbStartSnap.block, frame: rt.rbStartSnap.frame, auto: true, via }); // [p6-INT4] INT4b
  return rt.lastSave;
}
/** [p6-AO round 10] restore the carried inventory into the live session
 *  (Item::LoadInven @0x14df34: ids verbatim, flags (b==1)?1:0). Called by
 *  the load leg AND the app's resume hunk (both pass installRoP6Save's
 *  `inv`, null when the envelope predates it); a corrupt payload refuses
 *  BY NAME with the session untouched. Exported for the resume path. */
function rop6LoopRestoreInventory(rt, inv) {
  return rt.session.inventoryLoad(inv ?? null);
}
/** [p6-SF2] restore the carried script bank into the live session
 *  (cflScript::LoadScpVariable @0x18ec4d: 32 x i32 verbatim). Called by
 *  the app's resume hunk (which passes installRoP6Save's `vars`, null
 *  when the envelope predates it). [P6-C02] A carried bank overwrites
 *  (the device stores all 32 words unconditionally); null keeps live for
 *  callers without tail information (the Continue legs use `loadCheckpoint`).
 *  A corrupt payload refuses BY NAME with the session untouched.
 *  Exported for the resume path. */
function rop6LoopRestoreScriptVars(rt, vars) {
  if (vars === null || vars === undefined) return { restored: false, fresh: true };
  return rt.session.scriptVarsLoad(vars); // LoadScpVariable @0x18ec4c stores all 32 words (str [r6,#4]! @0x18ec74)
}
function rop6LoopSetSaveLock(rt, v) {
  rt.saveLocked = v ? 1 : 0;
  return { saveLocked: rt.saveLocked };
}
/** op114 autosave: persist the flag store + the port position. Best-effort — no
 *  storage is a named refusal, never a throw (the block continues regardless).
 *  [p6-AS step 7] H-CG1: the +0x36 lock suppresses the write SILENTLY (Save
 *  @0x1f0c20 returns void @0x1f0c26-32 — the row-184 false-OK belongs to
 *  the SaveNetCB path only, and op114 shows no popup). */
function rop6LoopAutosave(rt, info = {}) {
  if (rt.saveLocked) { rt.lastSave = { saved: false, refusal: 'rop6-save-locked:+0x36 (THEATER GameUtilSave::Save @0x1f0c20: ldrb [+0x36] @0x1f0c26, nonzero -> return @0x1f0c32 — the op114 write is skipped, the block continues)', auto: true }; return rt.lastSave; }
  if (!rt.storage) { rt.lastSave = { saved: false, refusal: 'rop6-save-no-storage', auto: true }; return rt.lastSave; }
  try {
    rt.lastSave = rt.persistStore({ auto: info.auto !== false, ...info });
  } catch (err) {
    rt.lastSave = { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}`, auto: true };
  }
  return rt.lastSave;
}
/** [P6-C08] GameScript::SetSwitchClear @0x198c64 after its SetEpiState(ldrsh [GS+0xa],3,0) @0x198c78-0x198c80
 *  (vm.js op79 site @0x19aad4 / op197 site @0x19b5a8, both r1 = -1):
 *   1. Save(0, ldrsb [GS+0xa], -1) @0x198c8e-0x198c96 = case 0 (SaveDFile(11,epi) + SaveAData(3,4,6)); the
 *      +0x36 lock skips it inside Save (@0x1f0c26-0x1f0c32), SetSwitchClear does not test it;
 *   2. StartScriptNetwork(0x22) @0x198c9c-0x198c9e — the net pump owns it (netDue, above);
 *   3. DeleteDFile(ldrsh [GS+0xa], false) @0x198ca6-0x198cae — not lock-gated;
 *   4. SetLastSaveEpiNumAndClear(0, -1, 0, int64 0) @0x198cc8-0x198cd2 — the runtime record goes absent; no A
 *      write follows, so A slot 4 on disk keeps {epi, 1, now} and a reboot re-reads present = 0
 *      (LoadLastDSaveInfo's IsExistContinueFile). */
function rop6LoopChapterClear(rt, e) {
  const g = rt.session.gameSwitch;
  const epi = Number.isInteger(e?.id) ? e.id : (g.epiNum | 0); // the vm captured [GS+0xa] at the op (@0x198c78)
  const save = rt.autosave({ auto: false, via: 'chapter-clear', block: rt.session.state().block }); // 1.
  const del = rt.storage
    ? removeEpisodeCheckpoint(rt.storage, epi) // 3.
    : { removed: false, dName: rop6DeleteDFileName(epi), refusal: 'rop6-save-no-storage' };
  // the store changed under the current block-start snapshot (taken BEFORE the clear, holding this episode's
  // file): mark it superseded and re-sync rbKnownSave, so the lifecycle leg never resurrects the deleted file
  if (rt.storage) rt.rbNoteSaved();
  g.setLastSaveEpiNumAndClear(0, -1, 0, 0); // 4.
  rt.lastChapterClear = {
    epi, dName: del.dName, removed: del.removed === true,
    ...(del.skip ? { skip: del.skip } : {}), ...(del.refusal ? { refusal: del.refusal } : {}),
    saved: save?.saved === true, record: g.getLastSaveEpiNumAndClear(),
  };
  return rt.lastChapterClear;
}
/** Save the flag store (the offline-playability key) to `storage` under the
 *  pack-6 namespace. Returns a named refusal when no storage is provided. */
function rop6LoopDoSave(rt, info = {}) {
  if (!rt.storage) return { saved: false, refusal: 'rop6-save-no-storage' };
  try {
    const key = `${ROP6_SAVE_NS}pos`;
    if (info.saveCase !== 3) {
      rt.storage.setItem(key, JSON.stringify({ block: rt.block, frame: rt.frame, clear: rt.ROP6_PLAY_CLEAR_COLOR, ...info }));
    }
    rt.persistStore({ via: 'explicit', ...info }); // the full offline store (D bits + A + position)
    return rt.withSessionPersistence({ saved: true, key }); // [p6-INT4] INT4b
  } catch (err) {
    return { saved: false, refusal: `rop6-save-write-failed:${err?.message ?? err}` };
  }
}
/** Read the port position a prior save wrote (no session change). Returns
 *  { restored:false, missing } when nothing is stored. */
function rop6LoopReadPosition(rt) {
  if (!rt.storage) return { restored: false, refusal: 'rop6-save-no-storage' };
  try {
    const { gs, vm, missing } = readRoP6Save(rt.storage);
    if (gs === null) return { restored: false, missing };
    const pos = vm && vm.length ? JSON.parse(new globalThis.TextDecoder('utf-8').decode(vm)) : null;
    return { restored: true, missing: null, block: pos?.block ?? null, frame: pos?.frame ?? null };
  } catch (err) {
    return { restored: false, refusal: `rop6-save-read-failed:${err?.message ?? err}` };
  }
}
// ---- [p6-AS step 7] H-CG1: the save / load legs (the device's Save/Load
// BUTTONS are dead — the gate proved it through seven gates — so these are
// verifier/host verbs, NEVER a player path. The payloads are the device's:
// manual save writes EXACTLY the autosave payload (SaveNetCB r2==0 calls
// Save(save,0,[GS+6],-1) @0x1788c8 = op114's call @0x14ab6e -> case 0
// @0x19c89a: SaveDFile(11,epi) + SaveAData(3,4,6)); the load leg reads
// A{3}+D(11,epi) only (Load case 1 @0x19c9ce — the A{4,6} asymmetry). ----
/** The SaveNetCB @0x178884 commit leg as a host verb. netOk=false = the
 *  r2!=0 error leg (row 185 ONLY @0x1788aa, no write — the leg the device
 *  ALWAYS takes offline). netOk=true (PORT DECISION, recorded): the port
 *  writes anyway (the device writes only after the task-0x24 server
 *  success). The +0x36 lock suppresses the write while the row-184 popup
 *  still shows (the device's false-OK, THEATER @0x1f0c26-32 — bytes win over the
 *  hunk's row-185 alternative). Returns { saved, popup:{row,short:0,
 *  bool:0}, cite } — the host shows the OnlyText (owner 0/cb 0,
 *  fire-and-forget @0x1788aa/@0x1788e6). */
function rop6LoopSaveManual(rt, { netOk = true } = {}) {
  const leg = roP6SaveLeg({ netOk, saveOk: true, patchPolicy: rt.patchPolicy });
  const popup = rt.rop6SaveManualPopup(leg);
  if (!leg.commit) return { saved: false, popup };
  if (rt.saveLocked) {
    return {
      saved: false,
      popup: rt.rop6SaveManualFailPopup(leg, netOk, 'save-locked', rt.patchPolicy),
      note: 'rop6-save-locked:+0x36 (row 184 in strict-original; row 185 under ROP6-B08)',
    };
  }
  if (!rt.storage) {
    return { saved: false, popup: rt.rop6SaveManualFailPopup(leg, netOk, 'no-storage', rt.patchPolicy), refusal: 'rop6-save-no-storage' };
  }
  try {
    rt.syncNetServer(); // [p6-AS step 8] the srv snapshot rides along
    const inv = rt.session.inventorySave(); // [p6-AO round 10] same `inv` carry as persistStore
    const map = rt.mapLegForWrite(); // [p6-RS] same Map-leg carry as persistStore (manual save = the op114 payload)
    const vars = rt.session.scriptVarsSave(); // [p6-SF2] same bank carry as persistStore (SaveNetCB's case-0 D write)
    const keys = writeRoP6Save(rt.storage, rt.session.gameSwitch, rt.positionBytes({ via: 'manual' }), Date.now(), { ...(inv ? { inv } : {}), ...(map ? { map } : {}), ...(vars ? { vars } : {}), saveCase: 0 }); // [P6-C01] SaveNetCB's Save(...,0,...) is case 0, the op114 payload
    rt.rbNoteSaved(); // [p6-RB] PH-14
    rt.lastSave = rt.withSessionPersistence({ saved: true, keys, block: rt.block, frame: rt.frame, via: 'manual' }); // [p6-INT4] INT4b
  } catch (err) {
    return { saved: false, popup: rt.rop6SaveManualFailPopup(leg, netOk, 'write-failed', rt.patchPolicy), refusal: `rop6-save-write-failed:${err?.message ?? err}` };
  }
  return rt.withSessionPersistence({ saved: true, popup }); // [p6-INT4] INT4b
}
/** The PopupCB_LoadSelect @0x178808 yes-leg as a host verb (+ op115's
 *  unconditional Load(save,1,-1,-1) @0x14ab4c — menu-only, 0 shipped
 *  commands). confirm=false = the cbnz fallthrough (nothing @0x17880a).
 *  The load runs `loadCheckpoint` (Load case 1 @0x1f0dd2): InitNonSaveGameData(0)
 *  + LoadAData(3) (K ONLY — the A{4,6} asymmetry @0x19c9ce-ee; challenge/tutorial/opt
 *  stay LIVE, exactly like the device) + LoadDFile(11,epi) into the LIVE store
 *  (the native memcpy-into-singleton shape) + the port extras (epi/bg/cg/
 *  sum/ext — a PORT DECISION: native loads no such lanes, but dropping
 *  them would strand port state). An ABSENT file still resumes (the NULL
 *  guards @0x19c21a/@0x19c22a fall through to state 6 — recorded). State 6
 *  = ShowField(0)-equivalent (mapFirstScript over the host-preloaded field)
 *  + InitCursorValue-equivalent (initItemCursor @0x14d9d4) — WITHOUT the
 *  state-5-only SmallGoalManager ctor @0x176db0 (the talent shadow is
 *  process-persistent and survives — asserted in tests). */
function rop6LoopLoadManual(rt, { confirm = true } = {}) {
  const leg = roP6LoadLeg({ confirm });
  if (!leg.load) return { loaded: false, cite: leg.cite };
  // [P6-C02] PopupCB_LoadSelect = Load(1,-1,-1) @0x1c9e0e = Load case 1: the install every Continue takes (the
  // K-lane episode's file). Its recorded port rules stay: a legacy record's absent tails reset, and a carried
  // server snapshot reinstalls (port decision, [p6-AS step 8]).
  const ld = rt.loadCheckpoint({ legacyTails: 'reset' });
  if (!ld.loaded) return { loaded: false, refusal: ld.refusal };
  if (ld.map && ld.map.sub === -1 && ld.map.id >= 0) rt.lastMap = ld.map.id; // Map+8 @0x1f0398 before the state-6 ShowField
  if (ld.srv) {
    rt.session.gameSwitch.netServer = ld.srv;
    try { rt.net.load(ld.srv); } catch { /* expected: fresh server on a bad carry */ }
  }
  if (ld.position) rt.restoreCoverSnap(ld.position); // [p6-FAN] gap 4
  rt.session.initItemCursor(); // State 6 @0x177638: InitCursorValue
  const first = rt.mapFirstScript(); // ShowField(0)-equivalent
  return { loaded: true, installed: ld.installed, position: ld.position, firstScript: first, cite: leg.cite, ...(ld.timer ? { timer: ld.timer } : {}) };
}
export function rop6RegisterSaveRt(rt) {
  rt.positionBytes = (...args) => rop6LoopPositionBytes(rt, ...args);
  rt.syncNetServer = (...args) => rop6LoopSyncNetServer(rt, ...args);
  rt.storageSessionRefusal = (...args) => rop6LoopStorageSessionRefusal(rt, ...args);
  rt.withSessionPersistence = (...args) => rop6LoopWithSessionPersistence(rt, ...args);
  rt.persistStore = (...args) => rop6LoopPersistStore(rt, ...args);
  rt.mapTail = (...args) => rop6LoopMapTail(rt, ...args);
  rt.mapLegForWrite = (...args) => rop6LoopMapLegForWrite(rt, ...args);
  rt.varsLegForWrite = (...args) => rop6LoopVarsLegForWrite(rt, ...args);
  rt.continueSaved = (...args) => rop6LoopContinueSaved(rt, ...args);
  rt.loadSavedD = (...args) => rop6LoopLoadSavedD(rt, ...args);
  rt.initDData = (...args) => rop6LoopInitDData(rt, ...args);
  rt.newGameLoad = (...args) => rop6LoopNewGameLoad(rt, ...args);
  rt.loadCheckpoint = (...args) => rop6LoopLoadCheckpoint(rt, ...args);
  rt.rbReadStored = (...args) => rop6LoopRbReadStored(rt, ...args);
  rt.rbNoteSaved = (...args) => rop6LoopRbNoteSaved(rt, ...args);
  rt.rbSnapMapLeg = (...args) => rop6LoopRbSnapMapLeg(rt, ...args);
  rt.rbPriorEnv = (...args) => rop6LoopRbPriorEnv(rt, ...args);
  rt.rbSnapBlockStart = (...args) => rop6LoopRbSnapBlockStart(rt, ...args);
  rt.lifecycleSave = (...args) => rop6LoopLifecycleSave(rt, ...args);
  rt.restoreInventory = (...args) => rop6LoopRestoreInventory(rt, ...args);
  rt.restoreScriptVars = (...args) => rop6LoopRestoreScriptVars(rt, ...args);
  rt.setSaveLock = (...args) => rop6LoopSetSaveLock(rt, ...args);
  rt.autosave = (...args) => rop6LoopAutosave(rt, ...args);
  rt.chapterClear = (...args) => rop6LoopChapterClear(rt, ...args);
  rt.doSave = (...args) => rop6LoopDoSave(rt, ...args);
  rt.readPosition = (...args) => rop6LoopReadPosition(rt, ...args);
  rt.saveManual = (...args) => rop6LoopSaveManual(rt, ...args);
  rt.loadManual = (...args) => rop6LoopLoadManual(rt, ...args);
}
