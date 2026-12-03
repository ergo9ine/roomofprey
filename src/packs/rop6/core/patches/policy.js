// @ts-check
/**
 * Pack 6 (회색도시 2 / Gray City 2) Declarative PatchPolicy contract.
 *
 * Immutable runtime policy governing whether approved Pack 6 behavioral bug
 * fixes (`ROP6-B01`..`ROP6-B24`) are active (`'patched'`) or bypassed so the
 * runtime mirrors the shipped ARM32/ARM64 binaries (`libmyst2.theater.5579f076.arm32`,
 * `libmyst2.original.4a6c17d3.arm32`, `libmoderncity2_bridge.so`) directly
 * (`'strict-original'`).
 *
 * Every approved ID is documented in `docs/rop6-original-bug-fixes.md` and
 * matches `/^ROP[1-6]-[BD]\d+$/`. Pure ES2022, browser-safe, zero DOM/I/O deps.
 */

export const ROP6_PATCH_MODES = Object.freeze(['strict-original', 'patched']);
const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;
const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/** Approved Pack 6 behavioral bug fixes (see docs/rop6-original-bug-fixes.md). */
export const ROP6_PATCH_CATALOG = Object.freeze({
  'ROP6-B01': Object.freeze({
    id: 'ROP6-B01',
    title: 'Validate inline 0x07 color tag digit instead of consuming non-digit or UTF-8 lead byte',
    nativeRef: 'cflTagLineString::DrawLineString @T 0x23b10c / @O 0x1b08d4 / CalculateLine @T 0x23ba58',
    site: 'src/packs/rop6/render/text.js, src/packs/rop6/ui/dialogue.js, src/packs/rop6/core/boot.js, src/packs/rop6/index.js',
    strictOriginal: 'Unchecked inline 0x07 consumes following C or UTF-8 lead byte 0xEC and reads palette .rodata OOB.',
    patched: 'Validates ASCII 0..9 after 0x07; non-digit bytes skip only 0x07 and preserve UTF-8 glyphs and ASCII characters intact.',
  }),
  'ROP6-B02': Object.freeze({
    id: 'ROP6-B02',
    title: 'Do not leak script return frame when ScriptAutoBranch or ScriptCall target block load fails',
    nativeRef: 'cflScriptBase::ScriptAutoBranch @T 0x29cca8 / ScriptCall @T 0x29cc44',
    site: 'src/packs/rop6/core/vm.js',
    strictOriginal: 'Failed target block load leaves a pushed return address on the script call stack.',
    patched: 'Pops the pushed return frame whenever ScriptAutoBranch or ScriptCall fails to load the target block.',
  }),
  'ROP6-B03': Object.freeze({
    id: 'ROP6-B03',
    title: 'Reset Event defOffsetLock ([Event+8]) on episode start',
    nativeRef: 'Event::SetScriptOffset @T 0x1c7a08 / @O 0x176460',
    site: 'src/packs/rop6/core/boot.js, src/packs/rop6/core/vm.js',
    strictOriginal: 'Leaves [Event+8] defOffsetLock latched across episode restart until the next ShowField/ShowSubField or op74 unlock.',
    patched: 'Clears [Event+8] defOffsetLock on episode start so stale script offset locks cannot carry into a new episode.',
  }),
  'ROP6-B04': Object.freeze({
    id: 'ROP6-B04',
    title: 'Validate 0 <= slot < 5 in SetTalkChar, SetTalkCharMotion, and SetTalkCharCos',
    nativeRef: 'EventChar::SetTalkChar @T 0x1b272c (block 372063 slot=8)',
    site: 'src/packs/rop6/core/vm.js, src/packs/rop6/core/boot.js',
    strictOriginal: 'Out-of-range portrait slot writes (such as slot=8 on block 372063) index past the 5-slot talk character array, corrupting adjacent pointers.',
    patched: 'Requires 0 <= slot < 5 in SetTalkChar, SetTalkCharMotion, and SetTalkCharCos before mutating portrait slot state.',
  }),
  'ROP6-B05': Object.freeze({
    id: 'ROP6-B05',
    title: 'Fix Inventory RemoveSlotIdx, RemoveItemIdx, InsertItem, and InvenGame::AddItem bounds/cursor/merge bugs',
    nativeRef: 'Item::RemoveSlotIdx @T 0x19e1a0 / RemoveItemIdx @T 0x19e320 / InsertItem @T 0x19e2c8 / InvenGame::AddItem @T 0x1aa838',
    site: 'src/packs/rop6/core/vm.js, src/packs/rop6/ui/inventory-screen.js',
    strictOriginal: 'RemoveSlotIdx desyncs armed curSlot > slot and clobbers slot 8 OOB; RemoveItemIdx skips consecutive duplicates; InsertItem returns true when full; 2-to-0 AddItem merge clears only oldCount - 1 leaving a ghost slot.',
    patched: 'Decrements curSlot when > slot, bounds shifts < 8 with slot 8 cleared, re-checks duplicate slots, returns false on full InsertItem, and clears all [newCount, oldCount) slots on 2-to-0 merges.',
  }),
  'ROP6-B06': Object.freeze({
    id: 'ROP6-B06',
    title: 'Guard negative itemIdx < 0 OOB read before SET_11 lookup in InvenGame::CheckNShowPassTxt',
    nativeRef: 'InvenGame::CheckNShowPassTxt @T 0x1a9edc',
    site: 'src/packs/rop6/ui/inventory-screen.js',
    strictOriginal: 'Checks only the upper SET_11 row bound, allowing negative itemIdx (such as -1) to read OOB before xlsBase.',
    patched: 'Guards itemIdx >= 0 alongside the SET_11 upper bound before reading pass text.',
  }),
  'ROP6-B07': Object.freeze({
    id: 'ROP6-B07',
    title: 'Bound GameSwitch::DeletePassChar shift to 4-byte passChar/passMotion arrays and guard idx >= 0',
    nativeRef: 'GameSwitch::DeletePassChar @T 0x1a1620 / @O 0x1508a8',
    site: 'src/packs/rop6/core/save.js',
    strictOriginal: 'Sliding shift reads 1 byte past passChar into events[0] and lacks an idx >= 0 guard.',
    patched: 'Guards idx >= 0, bounds the shift inside the 4-byte passChar/passMotion arrays without touching events[0], and clears the trailing slot.',
  }),
  'ROP6-B08': Object.freeze({
    id: 'ROP6-B08',
    title: 'Report save failure (SET_07 row 185) on lock or write failure and guard slot > 9 loading-view leak',
    nativeRef: 'InGameMenu::SaveNetCB @T 0x1c9e74 / GameUtilSave::Save @T 0x1f0c20',
    site: 'src/packs/rop6/ui/save-load.js, src/packs/rop6/core/boot.js',
    strictOriginal: 'SaveNetCB shows SET_07 row 184 (OK) even when save is locked ([+0x36]) or storage write fails, and Save(slot > 9) leaks the loading view.',
    patched: 'Reports SET_07 row 185 (save failed) whenever save is locked or storage write fails, and closes the loading view cleanly on slot > 9.',
  }),
  'ROP6-B09': Object.freeze({
    id: 'ROP6-B09',
    title: 'Fix GetChallengeCnt pointer/index checks, ShowChallPop threshold crossing, AddSmallGoal full-slot guard, and IsThisEpisodeNum < 200',
    nativeRef: 'GameSwitch::GetChallengeCnt @T 0x1a1af0 / AddSmallGoal @T 0x1a3718 / IsThisEpisodeNum @T 0x1a151c',
    site: 'src/packs/rop6/core/save.js',
    strictOriginal: 'GetChallengeCnt compares raw stack pointers and challIdx against maxGrade, ShowChallPop misses delta > 1 crossings, AddSmallGoal overwrites slot 0 when 7 slots are full, and IsThisEpisodeNum allows <= 200.',
    patched: 'Dereferences count/target values and checks curGrade === maxGrade for isMaxed, fires ShowChallPop on threshold crossing, guards full 7 small-goal slots, and enforces < 200 in IsThisEpisodeNum.',
  }),
  'ROP6-B10': Object.freeze({
    id: 'ROP6-B10',
    title: 'Use inclusive div <= rem in EventTimer::DrawTime so exact boundaries never show 00:60:00, 00:00:100, or 00:00:00',
    nativeRef: 'EventTimer::DrawTime @T 0x1b3154 / @O 0x16219c',
    site: 'src/packs/rop6/core/timer.js',
    strictOriginal: 'Strict div < rem renders 60000ms as 00:60:00, 1000ms as 00:00:100, and 10ms as 00:00:00.',
    patched: 'Uses inclusive div <= rem so exact boundaries render 01:00:00, 00:01:00, and 00:00:01.',
  }),
  'ROP6-B11': Object.freeze({
    id: 'ROP6-B11',
    title: 'Preserve sub-second remaining ms and initialMs on LoadTimerData reload and gate checkpoints to timer slot 2',
    nativeRef: 'EventTimer::SaveTimerData @T 0x1b3918 / LoadTimerData @T 0x1b3a90 / DrawTimer @T 0x1b5c26',
    site: 'src/packs/rop6/core/timer.js',
    strictOriginal: 'LoadTimerData truncates remaining ms to whole seconds (causing sub-second stale immediate expiry and clobbering initialMs), and checkpoint firing is not restricted to timer slot 2.',
    patched: 'Preserves sub-second remaining ms and initialMs across LoadTimerData without stale expiry and gates checkpoint firing to timer slot 2.',
  }),
  'ROP6-B12': Object.freeze({
    id: 'ROP6-B12',
    title: 'Stop or ignore timer slot 0 timeout once timed choice confirmation (confirmLocked) is locked',
    nativeRef: 'EventSelect::ChangeAnsMot @T 0x1b5858 / EventTimer::DrawTimer @T 0x1b5cd0',
    site: 'src/packs/rop6/core/vm.js',
    strictOriginal: 'Confirming a timed choice sets confirmLocked without stopping timer slot 0, letting DrawTimer fire SelectAns(-1) during close animation.',
    patched: 'Stops timer slot 0 on confirmation and ignores slot 0 timeout once confirmLocked is set.',
  }),
  'ROP6-B13': Object.freeze({
    id: 'ROP6-B13',
    title: 'Fix EFont::DrawTypingString budget===0 double align, lineW spill/0-width stall, and SetInputTypingSkip page base',
    nativeRef: 'EFont::DrawTypingString @T 0x1e5114 / SetInputTypingSkip @T 0x1e54e8',
    site: 'src/packs/rop6/core/text-print.js, src/packs/rop6/render/text.js',
    strictOriginal: 'budget === 0 applies vertical alignment twice, lineW overshoot spills onto next line for 1 frame, 0-width lines stall, and SetInputTypingSkip hardcodes 2-line page alignment.',
    patched: 'Avoids double vertical alignment on budget === 0, prevents lineW overshoot spill and 0-width stalls, and aligns SetInputTypingSkip page base to linesPerPage.',
  }),
  'ROP6-B14': Object.freeze({
    id: 'ROP6-B14',
    title: 'Reset autoFrames on Auto toggle OFF/ON and gate tickAuto on this.auto',
    nativeRef: 'EventAuto::SetAutoMode @T 0x1b0460 / @O 0x15f54c',
    site: 'src/packs/rop6/ui/talk-extras.js',
    strictOriginal: 'Toggling Auto mode leaves residual autoFrames and tickAuto advances without gating on this.auto.',
    patched: 'Resets autoFrames = 0 on Auto toggle OFF/ON and gates tickAuto on this.auto.',
  }),
  'ROP6-B15': Object.freeze({
    id: 'ROP6-B15',
    title: 'Check hidden/drag flags (0x18000) before isAreaInner on UI touch release',
    nativeRef: 'cflUi::ProcessInputEvent_Touch @T 0x23de68 / @O 0x1b3630',
    site: 'src/packs/rop6/ui/input.js',
    strictOriginal: 'Calling isAreaInner before checking flags & 0x18000 leaks release events from controls hidden or dragged mid-press.',
    patched: 'Evaluates (flags & 0x18000) !== 0 before isAreaInner so mid-press hidden/dragging controls terminate capture cleanly.',
  }),
  'ROP6-B16': Object.freeze({
    id: 'ROP6-B16',
    title: 'Validate type in {0, 1} in ScreenRateMenu::__ChangeSelectedType and clamp corrupt saved fullview',
    nativeRef: 'ScreenRateMenu::__ChangeSelectedType @T 0x1c9710 / @O 0x178120',
    site: 'src/packs/rop6/ui/screen-rate.js',
    strictOriginal: 'Stores out-of-range type values (< 0 or > 1) and unvalidated saved fullview values without bounds checks.',
    patched: 'Validates type in {0, 1} in __ChangeSelectedType and clamps corrupt saved fullview values into {0, 1}.',
  }),
  'ROP6-B17': Object.freeze({
    id: 'ROP6-B17',
    title: 'Separate per-slot EventCutIn alpha/pctX with prior imgSetId release, and init sprite Hide fade out from curAlpha',
    nativeRef: 'EventCutIn::ShowCutIn @T 0x1b0b2c / DrawCutIn @T 0x1b0938 / cSlmObj_Sprite::ChangeMotion @T 0x203b70',
    site: 'src/packs/rop6/core/boot.js, src/packs/rop6/render/field-animation.js',
    strictOriginal: 'EventCutIn shares scalar alpha/pctX across both slots and leaks prior imgSetId on replace; sprite Hide starts fade out from 0 causing instant pop-out.',
    patched: 'Maintains independent per-slot alpha/pctX while freeing prior imgSetId, and initializes sprite Hide fade out from curAlpha.',
  }),
  'ROP6-B18': Object.freeze({
    id: 'ROP6-B18',
    title: 'Separate TDown from TMove coords, accumulate QTEElementTab/Timer cut advance, and let bar >= 100 win timeout tie',
    nativeRef: 'cflInputSingleTouchParser::ProcIncomingTouchEvent @T 0x27b75c / QTEElementTab @T 0x1f7ecc / QTEElementTimer @T 0x1f7d9c',
    site: 'src/packs/rop6/core/minigames/qte.js',
    strictOriginal: 'Same-frame TMove overwrites TDown coords, multi-poll updates overwrite/zero QTE cut advance, and exact-frame bar >= 100 timeout ties fail.',
    patched: 'Separates TDown from TMove coordinates, accumulates QTEElementTab/Timer cut advance via += until draw, and lets bar >= 100 win on exact-frame QTE timeout tie.',
  }),
  'ROP6-B19': Object.freeze({
    id: 'ROP6-B19',
    title: 'Keep SET_23[10] slot-8 lockpick pin, prevent Talent TalkStop double-swipe/close drop, and complete cancel-hidden state 15 -> 18',
    nativeRef: 'MiniGame_Lockpick::__SetCylinderData @T 0x1f662c / Talent::SetTalkStopAct @T 0x1abcc0 / DrawTalkStopAct @T 0x1aca18 / SetTalentOnlyUIClose @T 0x1ad490',
    site: 'src/packs/rop6/core/minigames/minigame.js, src/packs/rop6/ui/talent-screen.js',
    strictOriginal: 'Drops SET_23[10] slot-8 lockpick pin (block 331049), permits TalkStop double-swipe slash re-trigger and close===true st.scp drop, and stalls state 15 when cancel is hidden.',
    patched: 'Keeps SET_23[10] slot-8 lockpick pin, prevents TalkStop slash re-trigger and close===true st.scp drop, and completes cancel-hidden state 15 -> 18 cleanly.',
  }),
  'ROP6-B20': Object.freeze({
    id: 'ROP6-B20',
    title: 'Prevent FX slot-3 VOICE0 clobber, duck BGM only after voice starts, scope voiceActive clear, unduck on stop, and stop (2,1)',
    nativeRef: 'cSoundEngineController::IsNotUseChannel @T 0x18daa8 / PlayUISoundFx @T 0x18e774 / ChPlaySound @T 0x18e318 / ChFreeSound @T 0x18dc1c / ChStopSound @T 0x18e124',
    site: 'src/packs/rop6/core/audio.js',
    strictOriginal: 'popup_center_show FX slot 3 clobbers VOICE0, BGM ducks before voice starts, non-VOICE0 free clears voiceActive, ChStopSound(1,1) omits unduck, and ChStopSound_ExceptUISound leaves (2,1) running.',
    patched: 'Rejects FX slot > 2 to protect VOICE0, ducks BGM only after voice file exists/starts, scopes voiceActive clear to VOICE0, unducks on ChStopSound(1,1), and stops (2,1) in ChStopSound_ExceptUISound.',
  }),
  'ROP6-B21': Object.freeze({
    id: 'ROP6-B21',
    title: 'Clear stale duckLatch/active ramp, fix quadratic/FX-coupled preview volume, preserve FX loop on leaveSoundMode, and clear Collection playing',
    nativeRef: 'SetBgmVolDown @T 0x18e2a4 / EvtChangeVol @T 0x18de80 / PlayUISoundFxForOption @T 0x18e82c / CollectionMenu @T 0x1badf8/0x1bb150/0x1bb1bc',
    site: 'src/packs/rop6/core/audio.js, src/packs/rop6/ui/collection.js',
    strictOriginal: 'Stale duckLatch and live ramps conflict on BGM volume updates, preview applies quadratic opt*opt/100 or FX-coupled scaling, leaveSoundMode forces FX loop=-1, and Collection leaves st.playing set on exit.',
    patched: 'Clears stale duckLatch and cancels active ramps cleanly, fixes quadratic and FX-coupled preview scaling, preserves original FX loop flag on leaveSoundMode, and resets Collection st.playing on exit.',
  }),
  'ROP6-B22': Object.freeze({
    id: 'ROP6-B22',
    title: 'Zero stale Theater VSBar1 scrollbar thumb on list shrink and update container last when count <= 1',
    nativeRef: 'UIHelper_VScrollBarBase::SetMaxValue @T 0x1f2738 / ThUiHelper_VSBar1::Draw @T 0x208870 / ThUiHelper_SContainer::SetCurrentValue @T 0x208fa4',
    site: 'src/packs/rop6/ui/theater.js, src/packs/rop6/render/theater-paint.js',
    strictOriginal: 'List shrink returns early leaving stale VSBar1 thumb len/pos/maxPos painted, and SetCurrentValue skips updating last when count <= 1.',
    patched: 'Zeros len = pos = maxPos = 0 on list shrink when max <= page and updates container last when count <= 1.',
  }),
  'ROP6-B23': Object.freeze({
    id: 'ROP6-B23',
    title: 'Fix MistTheater Editor layout overlap, TEMP alias, DecodeParam {n}, ParamHold outside, tabArm leak, Form 48 Add gating, and EDIT_MODE[20]',
    nativeRef: 'TheaterUI_SceneEditer @T 0x2351aa / GetParamList_WithSubType @T 0x209e78 / DecodeParam @T 0x20f6b0 / OnKeyPress_CmdParam_ListBtn @T 0x228e24 / OnKeyPress_TabBtnArea @T 0x229b0c / SceneInStoryMenu @T 0x21e998',
    site: 'src/packs/rop6/ui/theater.js, src/packs/rop6/ui/theater-editor-schema.js',
    strictOriginal: 'SlotBuy/TestPlay overlap by 20px, shared TEMP vector clobbers prior entries, DecodeParam omits {n}->\\n, ParamHold repeats outside, tabArm leaks on UP-miss, Form 48 Add ignores scene_slot_count, and EDIT_MODE[20] is wrong.',
    patched: 'Fixes SlotBuy/TestPlay 20px overlap, isolates TEMP lists, decodes {n}->\\n, stops ParamHold outside repeat, clears tabArm on UP-miss, gates Form 48 Add on scene_slot_count, and sets EDIT_MODE[20] = 5.',
  }),
  'ROP6-B24': Object.freeze({
    id: 'ROP6-B24',
    title: 'Fix @B bridge paramInt boundary, collection_3/extra_3 load, serializeProfiles OOB 41, 6-region theatreFlag, CharacterMenu price, and EpisodeMenu structIdx',
    nativeRef: '@B 0x22df50 / @B 0x2330c4 / @B 0x236fd0 / @B 0x222c54 / CharacterMenu @T 0x1d5fa4 / EpisodeMenu @T 0x1d8f7c',
    site: 'src/packs/rop6/core/offline-server.js, src/packs/rop6/ui/costume.js, src/packs/rop6/ui/screens.js',
    strictOriginal: 'paramInt lacks delimiter boundary, loadStateFile drops collection_3/extra_3, serializeProfiles reads OOB index 41, theatreFlag omits 6th region, CharacterMenu leaves price uninitialized, and EpisodeMenu confuses filtered structIdx with epiIdx.',
    patched: 'Requires delimiter boundary in paramInt, loads collection_3/extra_3, bounds serializeProfiles to size, handles all 6 theatreFlag regions, zero-initializes CharacterMenu price slot, and separates filtered structIdx from epiIdx with bounds checks.',
  }),
});

/**
 * Parse canonical `ROP6-B##` / `ROP[1-6]-[BD]\d+` IDs from a single ID or compound label.
 * @param {string} raw
 * @returns {string[]}
 */
export function parseRoP6ApprovedIds(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return [];
  const matches = raw.match(CANONICAL_ID_RE);
  if (!matches) return [];
  return [...new Set(matches)];
}

/**
 * @param {unknown} raw
 * @returns {Record<string, boolean>}
 */
function normalizeOverrides(raw) {
  if (raw === null || raw === undefined) return EMPTY_OVERRIDES;
  if (typeof raw !== 'object') {
    throw new TypeError('RoP6PatchPolicy: overrides must be a plain object, Map, null, or undefined');
  }
  const entries = raw instanceof Map ? [...raw.entries()] : Object.entries(raw);
  if (entries.length === 0) return EMPTY_OVERRIDES;
  /** @type {Record<string, boolean>} */
  const map = Object.create(null);
  for (const [id, flag] of entries) {
    if (typeof id !== 'string' || !SINGLE_ID_RE.test(id)) {
      throw new RangeError(`RoP6PatchPolicy: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`RoP6PatchPolicy: override for '${id}' must be a boolean`);
    }
    map[id] = flag;
  }
  return Object.freeze(map);
}

/**
 * @param {unknown} modeOrOptions
 * @param {unknown} overrides
 * @param {unknown} extra
 */
function normalizeCreateArgs(modeOrOptions, overrides, extra) {
  const extraObj = /** @type {Record<string, unknown> | null} */ (extra && typeof extra === 'object' ? extra : null);
  if (typeof modeOrOptions === 'string') {
    return { mode: modeOrOptions, overrides: overrides ?? null, onPatchFired: extraObj?.onPatchFired ?? null };
  }
  if (modeOrOptions === null || modeOrOptions === undefined) {
    return { mode: 'patched', overrides: overrides ?? null, onPatchFired: extraObj?.onPatchFired ?? null };
  }
  if (typeof modeOrOptions === 'object') {
    const opt = /** @type {Record<string, unknown>} */ (modeOrOptions);
    return {
      mode: opt.mode ?? 'patched',
      overrides: opt.overrides ?? overrides ?? null,
      onPatchFired: opt.onPatchFired ?? extraObj?.onPatchFired ?? null,
    };
  }
  throw new RangeError(`RoP6PatchPolicy: invalid mode '${String(modeOrOptions)}'`);
}

/**
 * Create an immutable Pack 6 PatchPolicy.
 * @param {'strict-original' | 'patched' | {
 *   mode?: 'strict-original' | 'patched',
 *   overrides?: Record<string, boolean> | Map<string, boolean> | null,
 *   onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null,
 * }} [modeOrOptions]
 * @param {Record<string, boolean> | Map<string, boolean> | null} [overrides]
 * @param {{ onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null } | null} [extra]
 */
export function createRoP6PatchPolicy(modeOrOptions = 'patched', overrides = null, extra = null) {
  const { mode, overrides: rawOverrides, onPatchFired } = normalizeCreateArgs(modeOrOptions, overrides, extra);
  if (mode !== 'strict-original' && mode !== 'patched') {
    throw new RangeError(`RoP6PatchPolicy: invalid mode '${String(mode)}'; expected one of ${ROP6_PATCH_MODES.join(', ')}`);
  }
  if (onPatchFired !== null && onPatchFired !== undefined && typeof onPatchFired !== 'function') {
    throw new TypeError('RoP6PatchPolicy: onPatchFired must be a function or null');
  }
  const cb = /** @type {((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null} */ (onPatchFired ?? null);
  const overrideTable = normalizeOverrides(rawOverrides);
  const overrideKeys = Object.keys(overrideTable);
  const hasOverrides = overrideKeys.length > 0;
  const hasTelemetry = typeof cb === 'function';
  const defaultEnabled = mode === 'patched';
  const isStrictOriginal = mode === 'strict-original' && !overrideKeys.some((k) => overrideTable[k] === true);

  /** @param {string} id */
  function isIdEnabled(id) {
    if (hasOverrides && id in overrideTable) return overrideTable[id];
    return defaultEnabled;
  }

  /** @param {string} approvedId */
  function isEnabled(approvedId) {
    const ids = parseRoP6ApprovedIds(approvedId);
    if (ids.length === 0 || !hasOverrides) return defaultEnabled;
    return ids.some((id) => isIdEnabled(id));
  }

  /**
   * @param {{ id: string, site: string, detail?: unknown, channels?: readonly string[] | null, paths?: readonly string[] | null }} params
   */
  function patchFired({ id, site, detail = null, channels = null, paths = null }) {
    if (!hasTelemetry) return;
    const ids = parseRoP6ApprovedIds(id);
    const activeIds = hasOverrides ? ids.filter((single) => isIdEnabled(single)) : ids;
    for (const singleId of activeIds) {
      /** @type {{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }} */
      const event = { id: singleId, site: String(site ?? ''), detail };
      if (channels) event.channels = channels;
      if (paths) event.paths = paths;
      cb(Object.freeze(event));
    }
  }

  return Object.freeze({
    pack: 'rop6',
    mode,
    overrides: overrideTable,
    isStrictOriginal,
    hasTelemetry,
    isIdEnabled,
    isEnabled,
    patchFired,
  });
}

export const ROP6_BEHAVIORAL_PATCH_IDS = Object.freeze(
  Object.keys(ROP6_PATCH_CATALOG).filter((id) => id.startsWith('ROP6-B')),
);

export const DEFAULT_ROP6_PATCH_POLICY = createRoP6PatchPolicy('patched');
export const STRICT_ORIGINAL_ROP6_POLICY = createRoP6PatchPolicy('strict-original');

let activePolicy = DEFAULT_ROP6_PATCH_POLICY;

/** Current process-wide Pack 6 PatchPolicy (used when callers omit explicit `policy`). */
export function getActiveRoP6PatchPolicy() {
  return activePolicy;
}

/**
 * Set process-wide Pack 6 PatchPolicy (pass `null`/`undefined` to reset to default).
 * @param {ReturnType<typeof createRoP6PatchPolicy> | null | undefined} policy
 */
export function setActiveRoP6PatchPolicy(policy) {
  if (policy === null || policy === undefined) {
    activePolicy = DEFAULT_ROP6_PATCH_POLICY;
    return activePolicy;
  }
  if (typeof policy !== 'object' || typeof policy.isEnabled !== 'function' || typeof policy.patchFired !== 'function') {
    throw new TypeError('RoP6PatchPolicy: policy must be created by createRoP6PatchPolicy()');
  }
  activePolicy = policy;
  return activePolicy;
}

/**
 * Resolve explicit/options/query patch policy.
 * @param {{ patchPolicy?: ReturnType<typeof createRoP6PatchPolicy>, patchMode?: string, search?: string } | null} [options]
 */
export function resolveRoP6PatchPolicy(options = null) {
  if (options?.patchPolicy) return options.patchPolicy;
  if (typeof options?.patchMode === 'string') {
    return createRoP6PatchPolicy(/** @type {'strict-original' | 'patched'} */ (options.patchMode));
  }
  const search = typeof options?.search === 'string'
    ? options.search
    : (typeof location !== 'undefined' && typeof location.search === 'string' ? location.search : '');
  if (search) {
    const qs = new URLSearchParams(search);
    const param = qs.get('patchMode') || qs.get('patch');
    if (param === 'strict-original' || param === 'original') return STRICT_ORIGINAL_ROP6_POLICY;
    if (param === 'patched') return DEFAULT_ROP6_PATCH_POLICY;
  }
  return getActiveRoP6PatchPolicy();
}

/**
 * Evaluate a Pack 6 patch rule and emit telemetry when active (`patched` / enabled override).
 * @param {ReturnType<typeof createRoP6PatchPolicy> | null | undefined} policy
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function applyRoP6Patch(policy, id, site, detail = null) {
  const active = policy ?? getActiveRoP6PatchPolicy();
  if (!active?.isEnabled?.(id)) return false;
  active.patchFired({ id, site, detail });
  return true;
}
