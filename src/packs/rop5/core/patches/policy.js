// @ts-check
/**
 * Pack 5 (회색도시 / Gray City 1) Declarative PatchPolicy contract.
 *
 * Immutable runtime policy governing whether approved Pack 5 behavioral bug
 * fixes are active (`'patched'`) or bypassed so the runtime mirrors the shipped
 * ARM32 binary (`libmyst.original.arm32`) directly (`'strict-original'`).
 *
 * Every approved ID is documented in `docs/rop5-original-bug-fixes.md` and
 * matches `/^ROP[1-6]-[BD]\d+$/`. Pure ES2022, browser-safe, zero DOM/I/O deps.
 */

export const ROP5_PATCH_MODES = Object.freeze(['strict-original', 'patched']);
const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;
const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/** Approved Pack 5 behavioral bug fixes (see docs/rop5-original-bug-fixes.md). */
export const ROP5_PATCH_CATALOG = Object.freeze({
  'ROP5-B01': Object.freeze({
    id: 'ROP5-B01',
    title: 'Validate inline color tag digit after 0x07 instead of consuming UTF-8 lead byte',
    nativeRef: 'cflTagLineString::DrawLineString @0x1979d4..@0x1979f4 / CalculateLine @0x198314 (chunk 95 blk 93052@2648)',
    site: 'src/packs/rop5/ui/dialogue.js',
    strictOriginal: 'Unchecked inline 0x07 consumes UTF-8 lead byte 0xEC, stranding continuation bytes and reading 752 B OOB in .rodata.',
    patched: 'Validates that the byte following 0x07 is ASCII 0..9; non-digit bytes skip only 0x07 and preserve UTF-8 glyphs intact.',
  }),
  'ROP5-B02': Object.freeze({
    id: 'ROP5-B02',
    title: 'Fix GameSwitch::GetPercentGainCollByChap loop condition for kinds 1..3 and -1',
    nativeRef: 'GameSwitch::GetPercentGainCollByChap @0x11ad72..@0x11adb6 / SetSwitchCollData @0x11c5e0',
    site: 'src/packs/rop5/core/vm.js',
    strictOriginal: 'Checking kind === -1 || kind === r4 while r4 = 0 makes GetPercentGainCollByChap return 0 for kinds 1..3 (locking Extra 34..36).',
    patched: 'Sums categories 0..3 when kind === -1 and evaluates openPerChapter(kind, chap) directly for kinds 0..3.',
  }),
  'ROP5-B03': Object.freeze({
    id: 'ROP5-B03',
    title: 'Use inclusive comparison in DrawTimer so exact minutes/seconds never display 00:60:00 or sx=190',
    nativeRef: 'cGameInGameState::DrawTimer @0x151448..@0x15144e',
    site: 'src/packs/rop5/render/field.js',
    strictOriginal: 'Strict value > div leaves value === 60000 as 00:60:00 and value === 1000 as centiseconds=100 (OOB digit sprite sx=190).',
    patched: 'Uses value >= div and clamps digit strip indices to 0..9 so 60000ms displays 01:00:00 and 1000ms displays 00:01:00.',
  }),
  'ROP5-B04': Object.freeze({
    id: 'ROP5-B04',
    title: 'Read op184 authored duration operand u16@14 instead of duplicating blue channel',
    nativeRef: 'cGameScript::SetThreadFunc op184 @0x1128bc..@0x11290a -> EnableBlending @0x116058',
    site: 'src/packs/rop5/core/vm.js',
    strictOriginal: 'op184 ignores u16@14 duration and passes blue (0) twice, snapping 10-frame blends in a single frame.',
    patched: 'Passes decoded u16@14 frames argument as the blend ramp duration.',
  }),
  'ROP5-B05': Object.freeze({
    id: 'ROP5-B05',
    title: 'Draw attack cut-in once per frame without redundant dim/double sprite advance',
    nativeRef: 'cGameInGameEvent::DrawCutIn @0x141bd4 / DrawCutInAttack @0x1418ec',
    site: 'src/packs/rop5/render/cutin.js',
    strictOriginal: 'DrawCutInAttack adds a duplicate black dim and draws sprite1/sprite2 twice, advancing 2x and cutting off before ticks 30..32 fade-out.',
    patched: 'Draws attack cut-in once per frame matching styles 1..3 so animations play at 1x speed through full fade-out.',
  }),
  'ROP5-B06': Object.freeze({
    id: 'ROP5-B06',
    title: 'Use inclusive bounds in cflSlmEventable::CheckCollision for small field touchables',
    nativeRef: 'cflSlmEventable::CheckCollision @0x193958',
    site: 'src/packs/rop5/render/field.js',
    strictOriginal: 'Strict < inequalities create center/edge dead-zone misses on objects with width or height <= 30 px.',
    patched: 'Uses inclusive overlap a <= r1 && b >= r0 for non-empty targets.',
  }),
  'ROP5-B07': Object.freeze({
    id: 'ROP5-B07',
    title: 'Do not leak return frame when ScriptAutoBranch CallBlock target is missing',
    nativeRef: 'cflScriptBase::ScriptAutoBranch @0x1d7ee0',
    site: 'src/packs/rop5/core/vm.js',
    strictOriginal: 'Failed loadBlock leaves a pushed return address on the stack, causing caller tail re-execution on op2.',
    patched: 'Pops the return frame when loadBlock returns 0 on a missing target block.',
  }),
  'ROP5-B08': Object.freeze({
    id: 'ROP5-B08',
    title: 'Fix Inventory DeleteItemImgSet, RemoveSlotIdx, and RemoveItemIdx bounds/cursor bugs',
    nativeRef: 'Item::DeleteItemImgSet @0x11c7c8 / RemoveSlotIdx @0x11ca7a / RemoveItemIdx @0x11cbfa',
    site: 'src/packs/rop5/core/vm.js',
    strictOriginal: 'Missing set triggers OOB shift into SLOT[14], full-slot remove reads IMG[0] into SLOT[14] skipping clampCursor, earlier removal desyncs curSlot, and RemoveItemIdx skips consecutive duplicates.',
    patched: 'Guards idx === 0xff, bounds shifts to k < 14, sets SLOT[14] = -1, decrements curSlot on earlier removals, and re-checks slot k on duplicate removal.',
  }),
  'ROP5-B09': Object.freeze({
    id: 'ROP5-B09',
    title: 'Allow ProcClue to complete cleanly when clueState is 0 on already-revealed slot',
    nativeRef: 'GameEvSpClue::GetClue @0x17fb38 / ProcClue @0x17fb78',
    site: 'src/packs/rop5/core/vm.js',
    strictOriginal: 'GetClue sets clueState = 0 for an already-revealed slot and ProcClue parks forever on state 0.',
    patched: 'Returns true from ProcClue when clueState === 0 so idle clue waits never softlock.',
  }),
  'ROP5-B10': Object.freeze({
    id: 'ROP5-B10',
    title: 'Clear autoFrm on SetAutoMode(false) and gate popup auto-close on autoMode',
    nativeRef: 'cGameInGameEvent::ProcAutoMode @0x1440fc / SetAutoMode @0x13ee5c',
    site: 'src/packs/rop5/core/boot.js',
    strictOriginal: 'Disabling Auto Mode leaves autoFrm positive and ProcAutoMode auto-closes the next popup even when autoMode is off.',
    patched: 'Resets autoFrm = 0 in SetAutoMode(false) and requires autoMode === true before auto-closing popups.',
  }),
  'ROP5-B11': Object.freeze({
    id: 'ROP5-B11',
    title: 'Pass loop channel index to ChSetVolFx in CheckAndPlayForFirstPlay',
    nativeRef: 'cSoundEngineController::CheckAndPlayForFirstPlay @0x10f362..@0x10f3cc',
    site: 'src/packs/rop5/core/boot.js',
    strictOriginal: 'Hardcoded ch=0 clobbers FX channel 0 volume when restoring saved looping SFX channels 1 and 2.',
    patched: 'Applies each restored SFX volume to its matching channel c.',
  }),
  'ROP5-B12': Object.freeze({
    id: 'ROP5-B12',
    title: 'Prevent BackLog scrollbar thumb latch lockup and single-frame voice tap drop',
    nativeRef: 'cGameInBackLogMenu::__InputProc_ScrollBarBody @0x13d27c / __InputProc_TextArea @0x13dcfc',
    site: 'src/packs/rop5/ui/backlog.js',
    strictOriginal: 'Early return on down/move within the same frame drops inp.up, permanently latching thumbCaptured or losing quick voice taps.',
    patched: 'Processes down, move, and up phases sequentially within a single tick.',
  }),
  'ROP5-B13': Object.freeze({
    id: 'ROP5-B13',
    title: 'Restrict ExtraPop_NetCB 0x21..0x24 follow-up trigger to achievement kind 1',
    nativeRef: 'cGameManager::ExtraPop_NetCB @0x10b184..@0x10b1c4',
    site: 'src/packs/rop5/ui/extra-unlock-popup.js',
    strictOriginal: 'Missing front.kind check fires req 0x40 follow-up whenever artwork or BGM indices 33..36 unlock.',
    patched: 'Checks front.kind === 1 alongside idx in 0x21..0x24 before scheduling req 0x40.',
  }),
  'ROP5-B14': Object.freeze({
    id: 'ROP5-B14',
    title: 'Cap NotifyResume timer grace against initial timer duration',
    nativeRef: 'cGameInGameState::NotifyResume @0x1511b8 -> Add3AllEventTimer @0x151178',
    site: 'src/packs/rop5/core/vm.js, src/packs/rop5/ui/dialogue.js',
    strictOriginal: 'Each suspend/resume cycle adds +4000ms with no upper cap, allowing unlimited timer extension.',
    patched: 'Caps resumed timer remaining time at the timer initial duration.',
  }),
  'ROP5-B15': Object.freeze({
    id: 'ROP5-B15',
    title: 'Check hidden/drag flags 0x18000 before beenHit on UI capture release',
    nativeRef: 'cflUi::ProcessInputEvent_Touch @0x199cf0..@0x199d2a',
    site: 'src/packs/rop5/ui/input.js',
    strictOriginal: 'Calling beenHit before checking 0x18000 makes the drag-end guard dead code and bubbles release events when hidden mid-press.',
    patched: 'Evaluates (idWord & 0x18000) !== 0 first so mid-press hidden controls cleanly terminate capture.',
  }),
  'ROP5-B16': Object.freeze({
    id: 'ROP5-B16',
    title: 'Accumulate QTEElement_Tab ticks across multi-poll MiniRush frames',
    nativeRef: 'QTEElement_Tab::__UpdateState_Current @0x11d40a..@0x11d444',
    site: 'src/packs/rop5/core/minigames/qte-engine.js',
    strictOriginal: 'Multiple polls within one MiniRush frame overwrite e.tick instead of summing, throttling bar timers up to 3x slower.',
    patched: 'Accumulates ticks across polls within the same frame before Draw consumes them.',
  }),
  'ROP5-B17': Object.freeze({
    id: 'ROP5-B17',
    title: 'Require armed press origin and evaluate same-frame Slide QTE flick/up',
    nativeRef: 'QTEElement_Slide::__UpdateState_Current @0x11d4f8..@0x11d62c',
    site: 'src/packs/rop5/core/minigames/qte-engine.js',
    strictOriginal: 'Defaulting downX/Y to (0,0) lets unarmed taps pass dir=0/1 instantly and else skips same-frame press+flick.',
    patched: 'Tracks explicit hasDown state before measuring swipe delta and evaluates swipe completion in the same frame after down.',
  }),
  'ROP5-B18': Object.freeze({
    id: 'ROP5-B18',
    title: 'Reset MiniRush spawnTimer on Exit/Activate and separate TDown from TMove coords',
    nativeRef: 'ExitQTE @0x11e2ea / ActivateQTE_MiniRush @0x11df5c / cflInputSingleTouchParser @0x1b87fa',
    site: 'src/packs/rop5/core/minigames/qte-engine.js',
    strictOriginal: 'Residual spawnTimer persists across MiniRush retries and same-frame TMove overwrites TDown hit-test position.',
    patched: 'Clears spawnTimer on MiniRush activate/exit and stores TDown separately from TMove.',
  }),
  'ROP5-B19': Object.freeze({
    id: 'ROP5-B19',
    title: 'Measure DialLock deadzone from raw pixels and prevent s8 wrap in RollNumberLock',
    nativeRef: 'cMiniGame_DialLock::_cusDialProc__OnProcess @0x162d94 / cMiniGame_RollNumberLock::__InputProcRollNumber @0x167668',
    site: 'src/packs/rop5/core/minigames/dial.js, roll.js',
    strictOriginal: 'DialLock compares raw pixel vector against unit vector destroying the 20px deadzone; RollNumberLock s8 truncates |dy|>=128.',
    patched: 'Measures DialLock deadzone chord against raw pixel anchor and keeps RollNumberLock drag accumulator in 32-bit signed integers.',
  }),
  'ROP5-B20': Object.freeze({
    id: 'ROP5-B20',
    title: 'Hide Montage Testimony Check touch panel reg 74 on close',
    nativeRef: 'cMiniGame_Montage::_pnlTestimonyDlg_CheckBtn__OnKeypress @0x1660d0',
    site: 'src/packs/rop5/core/minigames/montage.js',
    strictOriginal: 'Dismissing Testimony hides labels [68,69,73] but leaves touch panel 74 active, restarting close animation on tap.',
    patched: 'Hides reg 74 alongside labels [68, 69, 73] on testimony check dismissal.',
  }),
  'ROP5-B21': Object.freeze({
    id: 'ROP5-B21',
    title: 'Clear stale BGM duckRef when BGM stops or explicitly changes volume',
    nativeRef: 'cSoundEngineController::SetBgmOriginVol @0x10f3de / ChStopBgm @0x10eabc / EvtChangeVol @0x10effc',
    site: 'src/packs/rop5/core/audio.js',
    strictOriginal: 'Changing or stopping BGM during voice playback leaves stale duckRef intact, restoring old BGM volume when voice ends.',
    patched: 'Clears ducked and resets duckRef = -1 on explicit BGM stop, replace, or volume/fade changes.',
  }),
  'ROP5-B22': Object.freeze({
    id: 'ROP5-B22',
    title: 'Fix negative/OOB switch bounds in getSwitchClearChapter, op236, op205 indirect, and op229 delta',
    nativeRef: 'GetBitSwitch @0x119bd8 / op236 @0x1137ca / op205 @0x112c98 / op229 @0x113334',
    site: 'src/packs/rop5/core/net.js, src/packs/rop5/core/vm.js',
    strictOriginal: 'Negative idx aliases ch7 clear bit, op236 allows idx===count and <0, op205 indirect folds s8@10, op229 wraps |sec|>=33.',
    patched: 'Returns 0 on idx < 0 in getSwitchClearChapter, enforces 0 <= idx < count in getGoalRow, decodes u16@8 in op205, keeps 32-bit ms in op229.',
  }),
});

/**
 * Parse canonical `ROP5-B##` / `ROP[1-6]-[BD]\d+` IDs from a single ID or compound label.
 * @param {string} raw
 * @returns {string[]}
 */
export function parseRoP5ApprovedIds(raw) {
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
    throw new TypeError('RoP5PatchPolicy: overrides must be a plain object, Map, null, or undefined');
  }
  const entries = raw instanceof Map ? [...raw.entries()] : Object.entries(raw);
  if (entries.length === 0) return EMPTY_OVERRIDES;
  /** @type {Record<string, boolean>} */
  const map = Object.create(null);
  for (const [id, flag] of entries) {
    if (typeof id !== 'string' || !SINGLE_ID_RE.test(id)) {
      throw new RangeError(`RoP5PatchPolicy: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`RoP5PatchPolicy: override for '${id}' must be a boolean`);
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
  throw new RangeError(`RoP5PatchPolicy: invalid mode '${String(modeOrOptions)}'`);
}

/**
 * Create an immutable Pack 5 PatchPolicy.
 * @param {'strict-original' | 'patched' | {
 *   mode?: 'strict-original' | 'patched',
 *   overrides?: Record<string, boolean> | Map<string, boolean> | null,
 *   onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null,
 * }} [modeOrOptions]
 * @param {Record<string, boolean> | Map<string, boolean> | null} [overrides]
 * @param {{ onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null } | null} [extra]
 */
export function createRoP5PatchPolicy(modeOrOptions = 'patched', overrides = null, extra = null) {
  const { mode, overrides: rawOverrides, onPatchFired } = normalizeCreateArgs(modeOrOptions, overrides, extra);
  if (mode !== 'strict-original' && mode !== 'patched') {
    throw new RangeError(`RoP5PatchPolicy: invalid mode '${String(mode)}'; expected one of ${ROP5_PATCH_MODES.join(', ')}`);
  }
  if (onPatchFired !== null && onPatchFired !== undefined && typeof onPatchFired !== 'function') {
    throw new TypeError('RoP5PatchPolicy: onPatchFired must be a function or null');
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
    const ids = parseRoP5ApprovedIds(approvedId);
    if (ids.length === 0 || !hasOverrides) return defaultEnabled;
    return ids.some((id) => isIdEnabled(id));
  }

  /**
   * @param {{ id: string, site: string, detail?: unknown, channels?: readonly string[] | null, paths?: readonly string[] | null }} params
   */
  function patchFired({ id, site, detail = null, channels = null, paths = null }) {
    if (!hasTelemetry) return;
    const ids = parseRoP5ApprovedIds(id);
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
    pack: 'rop5',
    mode,
    overrides: overrideTable,
    isStrictOriginal,
    hasTelemetry,
    isIdEnabled,
    isEnabled,
    patchFired,
  });
}

export const ROP5_BEHAVIORAL_PATCH_IDS = Object.freeze(
  Object.keys(ROP5_PATCH_CATALOG).filter((id) => id.startsWith('ROP5-B')),
);

export const DEFAULT_ROP5_PATCH_POLICY = createRoP5PatchPolicy('patched');
export const STRICT_ORIGINAL_ROP5_POLICY = createRoP5PatchPolicy('strict-original');

let activePolicy = DEFAULT_ROP5_PATCH_POLICY;

/** Current process-wide Pack 5 PatchPolicy (used when callers omit explicit `policy`). */
export function getActiveRoP5PatchPolicy() {
  return activePolicy;
}

/**
 * Set process-wide Pack 5 PatchPolicy (pass `null`/`undefined` to reset to default).
 * @param {ReturnType<typeof createRoP5PatchPolicy> | null | undefined} policy
 */
export function setActiveRoP5PatchPolicy(policy) {
  if (policy === null || policy === undefined) {
    activePolicy = DEFAULT_ROP5_PATCH_POLICY;
    return activePolicy;
  }
  if (typeof policy !== 'object' || typeof policy.isEnabled !== 'function' || typeof policy.patchFired !== 'function') {
    throw new TypeError('RoP5PatchPolicy: policy must be created by createRoP5PatchPolicy()');
  }
  activePolicy = policy;
  return activePolicy;
}

/**
 * Resolve explicit/options/query patch policy.
 * @param {{ patchPolicy?: ReturnType<typeof createRoP5PatchPolicy>, patchMode?: string, search?: string } | null} [options]
 */
export function resolveRoP5PatchPolicy(options = null) {
  if (options?.patchPolicy) return options.patchPolicy;
  if (typeof options?.patchMode === 'string') {
    return createRoP5PatchPolicy(/** @type {'strict-original' | 'patched'} */ (options.patchMode));
  }
  const search = typeof options?.search === 'string'
    ? options.search
    : (typeof location !== 'undefined' && typeof location.search === 'string' ? location.search : '');
  if (search) {
    const qs = new URLSearchParams(search);
    const param = qs.get('patchMode') || qs.get('patch');
    if (param === 'strict-original' || param === 'original') return STRICT_ORIGINAL_ROP5_POLICY;
    if (param === 'patched') return DEFAULT_ROP5_PATCH_POLICY;
  }
  return getActiveRoP5PatchPolicy();
}

/**
 * Evaluate a Pack 5 patch rule and emit telemetry when active (`patched` / enabled override).
 * @param {ReturnType<typeof createRoP5PatchPolicy> | null | undefined} policy
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function applyRoP5Patch(policy, id, site, detail = null) {
  const active = policy ?? getActiveRoP5PatchPolicy();
  if (!active?.isEnabled?.(id)) return false;
  active.patchFired({ id, site, detail });
  return true;
}
