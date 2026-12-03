// @ts-check
/**
 * Pack 3 (`검은방 3` / Room of Prey 3) declarative PatchPolicy contract.
 *
 * Mirrors Pack 1's `src/packs/rop1/core/patches/policy.js` pattern:
 * - `'strict-original'` reproduces the shipped ARM32 ELF (`libroomofprey3.arm32`)
 *   verbatim, including every `ORIGINAL-BUG` defect (used by ARM32 differential
 *   verification and golden-route / cleanroom parity tests).
 * - `'patched'` (default product mode) activates approved behavioral fixes
 *   (`ROP3-B01..ROP3-B32`) while keeping `keep-native` quirks untouched.
 *
 * Structured `patchFired({ id, site, detail, channels, paths })` telemetry
 * matches `tools/diff-harness/comparator.mjs` write-set contracts: every emitted
 * event carries a single canonical `ROP3-Bxx` / `ROP3-Dxx` ID.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

export const PATCH_MODES = Object.freeze(['strict-original', 'patched']);
const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;

const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/**
 * Declarative registry of all approved Pack 3 behavioral fixes (`ROP3-B01..ROP3-B32`)
 * plus offline-service decision `ROP3-D1`, matching `docs/rop3-original-bug-fixes.md`.
 */
export const ROP3_APPROVED_PATCHES = Object.freeze({
  'ROP3-B01': Object.freeze({
    id: 'ROP3-B01',
    auditIds: Object.freeze(['P3L3-01']),
    title: 'Guard cold-boot TimeLine_OnMsgOpen playtime pause against pre-game epoch fold',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['playTimeMs', 'rankTimeMs', 'mission9', 'compPercent']),
    summary: 'Skip GameFrame_PlaytimePause(1) epoch accumulation when !rop3GameStarted.',
  }),
  'ROP3-B02': Object.freeze({
    id: 'ROP3-B02',
    auditIds: Object.freeze(['S07-19']),
    title: 'Block pre-game Title Options tab shortcut and pre-game SysMenu save overwrite',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['menu', 'saveRun']),
    summary: 'Block pre-game 1/3 tab cycling from Title Options and refuse SysMenu save/resume when !rop3GameStarted.',
  }),
  'ROP3-B03': Object.freeze({
    id: 'ROP3-B03',
    auditIds: Object.freeze(['S07-R2-09']),
    title: 'Prevent cold-boot KeywordMenu null-dereference on unloaded DI_06',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['collection', 'collResLoaded']),
    summary: 'Load collection resources (DI_06) instead of halting with CSV_getByte null dereference.',
  }),
  'ROP3-B04': Object.freeze({
    id: 'ROP3-B04',
    auditIds: Object.freeze(['S06-19', 'S07-R2-12', 'S15-01 (2차)']),
    title: 'Make manual save notice modal against CLR, arrows, OK, and tab keys',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['quickSave', 'sysMenu']),
    summary: 'Swallow menu keys while saving; dismiss DONE/BLOCKED/FAILED notice cleanly without silent cancellation.',
  }),
  'ROP3-B05': Object.freeze({
    id: 'ROP3-B05',
    auditIds: Object.freeze(['S08-09', 'S17-V02']),
    title: 'Honor Effect Sound OFF (option cell 2) in SM_PlayEff paths',
    channels: Object.freeze(['audio']),
    paths: Object.freeze(['sfx']),
    summary: 'Gate op92, gameover, host cue, minigame pop, and options ping SFX on sfxEnabled.',
  }),
  'ROP3-B06': Object.freeze({
    id: 'ROP3-B06',
    auditIds: Object.freeze(['S15-V02']),
    title: 'Report storage write failure instead of showing 저장완료',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['quickSave', 'saveStep']),
    summary: 'Detect failed saveRun/flushCollectionSave writes and transition to FAILED notice instead of DONE.',
  }),
  'ROP3-B07': Object.freeze({
    id: 'ROP3-B07',
    auditIds: Object.freeze(['S15-08']),
    title: 'Persist changed options before switching via top-tab touch',
    channels: Object.freeze(['storage']),
    paths: Object.freeze(['o_g']),
    summary: 'Flush option changes (GameData_saveType(4)) before GameMenu_select on top-tab touch.',
  }),
  'ROP3-B08': Object.freeze({
    id: 'ROP3-B08',
    auditIds: Object.freeze(['S07-R2-13', 'S12-V01 (2차)', 'S15-05 (2차)']),
    title: 'Bind td/T_D_GM touch bank for out-of-game TimeLine, System, and Quit',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['touchBank']),
    summary: 'Use td/T_D_GM instead of stale MainMenu td/T_D_MM on title-side GameMenu leaves.',
  }),
  'ROP3-B09': Object.freeze({
    id: 'ROP3-B09',
    auditIds: Object.freeze(['S16-R2-02']),
    title: 'Apply volume changes immediately to active BGM stream',
    channels: Object.freeze(['audio']),
    paths: Object.freeze(['bgmVolume']),
    summary: 'Update live.bgmEl volume alongside sfxLatest when master volume changes (including OFF).',
  }),
  'ROP3-B10': Object.freeze({
    id: 'ROP3-B10',
    auditIds: Object.freeze(['S06-21', 'S12-02 (2차)']),
    title: 'Clamp TimeLine viewport using timeCurIdx and bounds-check _iTimeLData',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['timeline']),
    summary: 'Compare timeCurIdx against 0x1b (start <= 27) and guard _iTimeLData reads against OOB offset 133.',
  }),
  'ROP3-B11': Object.freeze({
    id: 'ROP3-B11',
    auditIds: Object.freeze(['S13-01']),
    title: 'Trigger Press minigame verdict immediately when gauge reaches 100',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['minigame.gauge', 'minigame.popup']),
    summary: 'Evaluate checkSucFail at gauge >= 100 instead of requiring > 100.',
  }),
  'ROP3-B12': Object.freeze({
    id: 'ROP3-B12',
    auditIds: Object.freeze(['S14-01 (2차)']),
    title: 'Clear stale minigame touchReleaseX latch on idle frames',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['minigame.touchReleaseX']),
    summary: 'Reset touchReleaseX on idle minigame frames so subsequent short taps never drop UP.',
  }),
  'ROP3-B13': Object.freeze({
    id: 'ROP3-B13',
    auditIds: Object.freeze(['S05-07 (2차)']),
    title: 'Preserve armed confirm motion against first-draw checkObject reset',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['world3.cur']),
    summary: 'Skip first-draw cursorCheckObject while CUR.ARMED is active so door confirmations complete.',
  }),
  'ROP3-B14': Object.freeze({
    id: 'ROP3-B14',
    auditIds: Object.freeze(['S02-V02 (2차)']),
    title: 'Expire chapter countdown timer when TimerTimePlus reaches exact zero',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['timer2.limitMs']),
    summary: 'Trigger expiry/alarm on c.limitMs <= 0 instead of letting exact 0 disable the timer.',
  }),
  'ROP3-B15': Object.freeze({
    id: 'ROP3-B15',
    auditIds: Object.freeze(['S06-06']),
    title: 'Bounds-check QuickMenu disassembly notice tail cursor re-arm',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['quickmenu.cursor']),
    summary: 'Guard bag index >= 0 && < count before emitting Cursor_setItemCursor on notice close.',
  }),
  'ROP3-B16': Object.freeze({
    id: 'ROP3-B16',
    auditIds: Object.freeze(['S09-15']),
    title: 'Anchor minigame popup right arrow inside the 240px screen at CX+0x58',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['minigame.popup.dnArrow']),
    summary: 'Draw dnArrow at (lcdW >> 1) + 0x58 (208) instead of off-screen lcdW + 0x58 (328).',
  }),
  'ROP3-B17': Object.freeze({
    id: 'ROP3-B17',
    auditIds: Object.freeze(['S15-02 (2차)']),
    title: 'Keep playtime paused during ending scripted save and title return',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['playClock', 'playTimeMs']),
    summary: 'Prevent scripted QuickSave state 1 from resuming playtime across ending and title screens.',
  }),
  'ROP3-B18': Object.freeze({
    id: 'ROP3-B18',
    auditIds: Object.freeze(['S08-V02 (2차)']),
    title: 'Accept keypad 5 (0x35) confirmation on NetMenu state 30',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['front.netMenu']),
    summary: 'Map keypad 5 to OK (-5) in NetMenu state 30 alongside Enter and 1.',
  }),
  'ROP3-B19': Object.freeze({
    id: 'ROP3-B19',
    auditIds: Object.freeze(['S21-11']),
    title: 'Preserve player-configured game speed across app hide/show resume',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['framePeriodMs']),
    summary: 'Keep player game speed on rop3OnAppShow instead of overwriting rop3FramePeriodMs to 50ms.',
  }),
  'ROP3-B20': Object.freeze({
    id: 'ROP3-B20',
    auditIds: Object.freeze(['S07-22']),
    title: 'Read persistent listUpChar switch 10 for collection character 4 sprite',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['collection.charSprite']),
    summary: 'Use persistent listUpChar(10) rather than current-run switchChar(10) in collection view.',
  }),
  'ROP3-B21': Object.freeze({
    id: 'ROP3-B21',
    auditIds: Object.freeze(['S05-04 (2차)']),
    title: 'Refresh map edge cursor state inside Cursor_moveCenter',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['world3.cur.edge']),
    summary: 'Invoke cursorCheckMapEdge in cursorMoveCenter so interior repositions clear stale room-edge exits.',
  }),
  'ROP3-B22': Object.freeze({
    id: 'ROP3-B22',
    auditIds: Object.freeze(['S07-24', 'S08-15']),
    title: 'Restore main-menu BGM after Data Management return and out-of-game Help/Options resume',
    channels: Object.freeze(['audio']),
    paths: Object.freeze(['bgm']),
    summary: 'Resume menu BGM when returning from Data Management or resuming from out-of-game Help/Options.',
  }),
  'ROP3-B23': Object.freeze({
    id: 'ROP3-B23',
    auditIds: Object.freeze(['S02-01 (2차)', 'S02-05', 'S06-26', 'S13-07', 'S18-01', 'S18-02', 'S18-09 (2차)']),
    title: 'Pause gameplay, STimer, and minigame clocks on app hide across EventMgr, QuickMenu, MiniMap, LoadFrame, and Minigame',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['playTimeMs', 'rankTimeMs', 'chapterTimer', 'stimer', 'minigame.clock']),
    summary: 'Freeze playtime, chapter/R, STimer, and minigame countdown clocks while hidden across all screen owners.',
  }),
  'ROP3-B24': Object.freeze({
    id: 'ROP3-B24',
    auditIds: Object.freeze(['S06-14', 'S18-02 (2차)', 'S18-07', 'S18-07 (2차)']),
    title: 'Use monotonic non-negative elapsed deltas and clamp negative countdown timer HUD display to zero',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['clocks', 'particles', 'timerHud']),
    summary: 'Clamp negative wall-clock deltas to 0 across scheduler/timers/particles and clamp expired countdown min/sec display to 00:00.',
  }),
  'ROP3-B25': Object.freeze({
    id: 'ROP3-B25',
    auditIds: Object.freeze(['S12-07 (2차)', 'S16-05', 'S16-10', 'S16-13', 'S16-16', 'S16-18', 'S16-R2-04', 'S16-R4-01 (4차)']),
    title: 'Enforce silent-room requestedBgmIdx tracking, reload freed BGM, update all SFX tails, and restore Title/Options BGM after NetMenu',
    channels: Object.freeze(['audio']),
    paths: Object.freeze(['bgm', 'sfx']),
    summary: 'Prevent stale loadedBgmIdx resurrection across silent rooms and CharMenu resume, coalesce sound-menu back PlayBg, update all overlapping SFX volumes, and restore Title BGM after NetMenu_dspClear.',
  }),
  'ROP3-B26': Object.freeze({
    id: 'ROP3-B26',
    auditIds: Object.freeze(['S05-01 (2차)', 'S05-10', 'S05-V02 (2차)', 'S22-05 (2차)', 'S05-R4-01 (4차)', 'S05-R4-02 (4차)', 'S05-R4-03 (4차)']),
    title: 'Fix world cursor centering, LAST_DIR order, key-release double-click latch, edge bag-key pause leak, and HUD act/xy desync',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['world3.cur', 'stuAct', 'timerPause']),
    summary: 'Omit DPY viewport offset in Cursor_moveCenter, store LAST_DIR before cursor move, clear _isDoubleClick on key release, restore timer on rejected edge bag key, and sync stu act with accepted touch coordinates.',
  }),
  'ROP3-B27': Object.freeze({
    id: 'ROP3-B27',
    auditIds: Object.freeze(['S11-R4-01 (4차)', 'S11-R4-02 (4차)', 'S11-R4-03 (4차)', 'S11-R4-04 (4차)']),
    title: 'Fix QuickMenu pass blocklist bypass, pass carousel touch, merge/empty counter, and full-bag two-output disassembly',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['bag', 'quickmenu']),
    summary: 'Enforce special-item transfer blocklist in Pass mode, wire td/T_D_IG page 9 carousel touch zones, show live merge/empty bag index, and guard full-bag two-output disassembly against item loss.',
  }),
  'ROP3-B28': Object.freeze({
    id: 'ROP3-B28',
    auditIds: Object.freeze(['S06-10 (2차)', 'S10-13 (2차)', 'S12-06', 'S12-06 (2차)', 'S12-09 (2차)', 'S12-15', 'S12-15 (2차)', 'S12-K01 (3차)', 'S22-10 (2차)', 'S12-R4-01 (4차)']),
    title: 'Fix notebook touch-page sync, KeywordMenu footer ink/len, Pascal lineCount, key latch leakage, and pointer isolation',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['notebook', 'touchPage', 'keywordMenu']),
    summary: 'Sync touch pages on keyboard paging and close-up exit, guard KeywordDscMenu act 15000 page restore, preserve KeywordMenu room highlight color and full text length, fix Pascal lineCount, preserve short TimeLine taps, and isolate multi-touch releases.',
  }),
  'ROP3-B29': Object.freeze({
    id: 'ROP3-B29',
    auditIds: Object.freeze(['S17-03 (2차)', 'S07-R4-01 (4차)', 'S07-R4-02 (4차)', 'S15-R4-01 (4차)', 'S15-R4-02 (4차)', 'S15-R4-03 (4차)']),
    title: 'Fix full-bag collection/cashshop key drops, blocked-save touch softlock, opt-net save loss, SurveyQ stride-2 display and persistence, and QuickSave black flash',
    channels: Object.freeze(['state', 'storage', 'visual']),
    paths: Object.freeze(['bag', 'collItem', 'cash', 'o_g', 'quickSave', 'survey']),
    summary: 'Guard collection/cashshop key grants on full bags, let taps dismiss SAVE_STEP.BLOCKED, save options before NetMenu row 4, use stride-2 SurveyQ question/answer indexing, and skip spurious gameover cleanup frame on non-death QuickSave close.',
  }),
  'ROP3-B30': Object.freeze({
    id: 'ROP3-B30',
    auditIds: Object.freeze(['S03-01', 'S03-04', 'S08-10', 'S03-R4-01 (4차)', 'S03-R4-02 (4차)', 'S03-R4-03 (4차)', 'S03-R4-04 (4차)', 'S03-R4-05 (4차)', 'S17-R4-01 (4차)']),
    title: 'Fix room camera/tone skips, overlay hold=0 loop, particle double-step, kind-3 motion reset, misc-effect gate, and ending/gameover fades',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['camera', 'effects', 'sprite', 'particles', 'credits', 'gameover']),
    summary: 'Fix Map_procCamera state-18/19 overflow, op80/83/86 skip color/target, op82 SCROLL_FRAME reset, sao hold=0 freeze, op20 particle double-step, kind-3 resource reset, sTone own step clamp, cell-5 particle gate, credits 70..100 gradient, and gameover state-0 fade.',
  }),
  'ROP3-B31': Object.freeze({
    id: 'ROP3-B31',
    auditIds: Object.freeze(['S01-V02 (2차)', 'S05-18', 'S06-22', 'S07-16', 'S09-07', 'S09-08', 'S09-11', 'S10-05', 'S07-R4-03 (4차)', 'S09-R4-01 (4차)', 'S09-R4-02 (4차)', 'S09-R4-03 (4차)', 'S10-R4-01 (4차)']),
    title: 'Fix text wrap/width/centering, select box sizing, outline colors, alpha conversions, cold speaker side, and OOB glyph 쫒',
    channels: Object.freeze(['visual', 'state']),
    paths: Object.freeze(['textbox', 'selectbar', 'hud', 'missionpop', 'outlineColor', 'glyph']),
    summary: 'Measure CTT/controls before wrap and in centered width/lines, fix selectbar double 0x1d subtraction, pass RGB outline colors, convert alpha percents once, reset +0x9c on new textboxes, init cold pdir=-1, and render authentic HNF glyph 쫒.',
  }),
  'ROP3-B32': Object.freeze({
    id: 'ROP3-B32',
    auditIds: Object.freeze(['S13-K01 (3차)', 'S13-R4-01 (4차)', 'S13-R4-02 (4차)']),
    title: 'Fix minigame Release/Press idle anim & gauge fill, stuck keyCode latch clears, and Grasp swapStage=1 pick wipe',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['minigame']),
    summary: 'Pause pressReleaseDraw spriteFrame on popups and use gauge < 100 fill, clear keyCode latch on Analog/Digi/Intro early returns, and clear Grasp held only on swapStage=2.',
  }),
  'ROP3-D1': Object.freeze({
    id: 'ROP3-D1',
    auditIds: Object.freeze(['D1']),
    title: 'Local offline service responses for retired online screens',
    channels: Object.freeze(['state', 'storage']),
    paths: Object.freeze(['offlineService']),
    summary: 'Provide local offline ranking, cash, SMS, and survey date responses for retired servers.',
  }),
});

export const ROP3_BEHAVIORAL_PATCH_IDS = Object.freeze(
  Object.keys(ROP3_APPROVED_PATCHES).filter((id) => id.startsWith('ROP3-B')),
);

/**
 * Parse a single, compound (`'ROP3-B01 + ROP3-B02'`), or array approvedId
 * into a frozen list of unique canonical `ROP*-Bxx` / `ROP*-Dxx` IDs.
 */
export function parseApprovedIds(approvedId) {
  if (Array.isArray(approvedId)) {
    const out = [];
    for (const item of approvedId) {
      for (const id of parseApprovedIds(item)) {
        if (!out.includes(id)) out.push(id);
      }
    }
    return Object.freeze(out);
  }
  if (typeof approvedId !== 'string' || approvedId.length === 0) {
    return Object.freeze([]);
  }
  if (SINGLE_ID_RE.test(approvedId)) {
    return Object.freeze([approvedId]);
  }
  const matches = approvedId.match(CANONICAL_ID_RE);
  if (!matches) return Object.freeze([]);
  const unique = [];
  for (const id of matches) {
    if (!unique.includes(id)) unique.push(id);
  }
  return Object.freeze(unique);
}

function normalizeOverrides(overrides) {
  if (overrides === null || overrides === undefined) return EMPTY_OVERRIDES;
  const entries = overrides instanceof Map ? [...overrides.entries()] : Object.entries(overrides);
  if (entries.length === 0) return EMPTY_OVERRIDES;
  const map = Object.create(null);
  for (const [id, flag] of entries) {
    if (typeof id !== 'string' || !SINGLE_ID_RE.test(id)) {
      throw new RangeError(`RoP3PatchPolicy: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`RoP3PatchPolicy: override for '${id}' must be a boolean`);
    }
    map[id] = flag;
  }
  return Object.freeze(map);
}

function resolvePolicyArgs(modeOrOptions, overridesArg, onPatchFiredArg) {
  if (modeOrOptions !== null && typeof modeOrOptions === 'object') {
    return {
      mode: modeOrOptions.mode ?? 'patched',
      overrides: modeOrOptions.overrides ?? null,
      onPatchFired: modeOrOptions.onPatchFired ?? null,
    };
  }
  return {
    mode: modeOrOptions ?? 'patched',
    overrides: overridesArg ?? null,
    onPatchFired: onPatchFiredArg ?? null,
  };
}

/**
 * Create an immutable Pack 3 PatchPolicy.
 *
 * Accepts either:
 *   `createRoP3PatchPolicy('patched' | 'strict-original', overrides?, onPatchFired?)`
 * or:
 *   `createRoP3PatchPolicy({ mode?, overrides?, onPatchFired? })`
 *
 * @param {'strict-original' | 'patched' | {
 *   mode?: 'strict-original' | 'patched',
 *   overrides?: Record<string, boolean> | Map<string, boolean> | null,
 *   onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null,
 * }} [modeOrOptions]
 * @param {Record<string, boolean> | Map<string, boolean> | null} [overridesArg]
 * @param {((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null} [onPatchFiredArg]
 */
export function createRoP3PatchPolicy(modeOrOptions = 'patched', overridesArg = null, onPatchFiredArg = null) {
  const { mode, overrides, onPatchFired } = resolvePolicyArgs(modeOrOptions, overridesArg, onPatchFiredArg);
  if (!PATCH_MODES.includes(mode)) {
    throw new RangeError(`RoP3PatchPolicy: invalid mode '${String(mode)}'; expected one of ${PATCH_MODES.join(', ')}`);
  }
  if (onPatchFired !== null && onPatchFired !== undefined && typeof onPatchFired !== 'function') {
    throw new TypeError('RoP3PatchPolicy: onPatchFired must be a function or null');
  }
  const overrideTable = normalizeOverrides(overrides);
  const overrideKeys = Object.keys(overrideTable);
  const hasOverrides = overrideKeys.length > 0;
  const hasTelemetry = typeof onPatchFired === 'function';
  const defaultEnabled = mode === 'patched';
  const isStrictOriginal = mode === 'strict-original' && !overrideKeys.some((k) => overrideTable[k] === true);

  function isIdEnabled(id) {
    if (hasOverrides && id in overrideTable) return overrideTable[id];
    return defaultEnabled;
  }

  function isEnabled(approvedId) {
    const ids = parseApprovedIds(approvedId);
    if (ids.length === 0) return defaultEnabled;
    if (!hasOverrides) return defaultEnabled;
    return ids.some((id) => isIdEnabled(id));
  }

  function patchFired({
    id,
    site,
    detail = null,
    channels = null,
    paths = null,
  }) {
    if (!hasTelemetry) return;
    const ids = parseApprovedIds(id);
    const activeIds = hasOverrides ? ids.filter((single) => isIdEnabled(single)) : ids;
    for (const singleId of activeIds) {
      const meta = ROP3_APPROVED_PATCHES[singleId];
      const event = {
        id: singleId,
        site: String(site ?? ''),
        detail,
      };
      const resolvedChannels = channels ?? meta?.channels ?? null;
      const resolvedPaths = paths ?? meta?.paths ?? null;
      if (resolvedChannels) event.channels = resolvedChannels;
      if (resolvedPaths) event.paths = resolvedPaths;
      onPatchFired(Object.freeze(event));
    }
  }

  return Object.freeze({
    mode,
    overrides: overrideTable,
    isStrictOriginal,
    hasTelemetry,
    isIdEnabled,
    isEnabled,
    patchFired,
  });
}

export const DEFAULT_ROP3_PATCH_POLICY = createRoP3PatchPolicy('patched');
export const STRICT_ROP3_PATCH_POLICY = createRoP3PatchPolicy('strict-original');

let activeRoP3Policy = DEFAULT_ROP3_PATCH_POLICY;

/** Current process-wide Pack 3 PatchPolicy (used when callers omit explicit `policy`). */
export function getActiveRoP3PatchPolicy() {
  return activeRoP3Policy;
}

/** Set process-wide Pack 3 PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_ROP3_PATCH_POLICY`). */
export function setActiveRoP3PatchPolicy(policy) {
  if (policy === null || policy === undefined) {
    activeRoP3Policy = DEFAULT_ROP3_PATCH_POLICY;
    return activeRoP3Policy;
  }
  if (typeof policy !== 'object' || typeof policy.isEnabled !== 'function' || typeof policy.patchFired !== 'function') {
    throw new TypeError('RoP3PatchPolicy: policy must be created by createRoP3PatchPolicy()');
  }
  activeRoP3Policy = policy;
  return activeRoP3Policy;
}

/** Resolve an explicit policy or fall back to the active process-wide Pack 3 policy. */
export function resolveRoP3PatchPolicy(policy = null) {
  return policy && typeof policy.isEnabled === 'function' ? policy : activeRoP3Policy;
}

/** Query whether an approved Pack 3 patch ID is active under `policy` (default: active policy). */
export function isRoP3PatchEnabled(approvedId, policy = null) {
  return resolveRoP3PatchPolicy(policy).isEnabled(approvedId);
}

/** Emit structured patch telemetry if telemetry is attached to `policy` (default: active policy). */
export function fireRoP3Patch(id, site, detail = null, policy = null) {
  resolveRoP3PatchPolicy(policy).patchFired({ id, site, detail });
}

/** Check whether `id` is enabled under `policy` (default: active policy) and emit telemetry when true. */
export function applyRoP3Patch(policy, id, site, detail = null) {
  const resolved = resolveRoP3PatchPolicy(policy);
  if (!resolved.isEnabled(id)) return false;
  resolved.patchFired({ id, site, detail });
  return true;
}
