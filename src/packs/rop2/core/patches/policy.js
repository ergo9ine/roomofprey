// @ts-check
/**
 * Pack 2 (`검은방 2`) Declarative PatchPolicy contract (Phase 4 Item 1).
 *
 * Mirrors Pack 1's `src/packs/rop1/core/patches/policy.js` contract:
 *   - `'strict-original'` reproduces the shipped ARM32 ELF
 *     (`assets/guest/libroomofprey2.arm32`) verbatim with 0 `patchFired` events
 *     for `tools/diff-harness/` differential verification and ARM32 parity tests.
 *   - `'patched'` (default in browser host `src/packs/rop2/index.js`) activates
 *     approved behavioral fixes (`ROP2-B01`..`ROP2-B25`) and emits structured
 *     `patchFired({ id, site, detail, channels, paths })` telemetry matching
 *     `tools/diff-harness/comparator.mjs`.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

export const ROP2_PATCH_MODES = Object.freeze(['strict-original', 'patched']);
const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;

const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/**
 * Canonical catalog of approved Pack 2 behavioral patches (`ROP2-B01`..`ROP2-B25`).
 * Every entry documents the triaged cleanroom candidate IDs, write-set channels/paths
 * for `tools/diff-harness/comparator.mjs`, and native vs patched behavior.
 */
export const ROP2_APPROVED_PATCHES = Object.freeze({
  'ROP2-B01': Object.freeze({
    id: 'ROP2-B01',
    candidates: Object.freeze(['op63-udada-skip']),
    title: 'op63 udada flash skip hang',
    category: 'softlock',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B02': Object.freeze({
    id: 'ROP2-B02',
    candidates: Object.freeze(['S15-V03']),
    title: 'Save write-failure notice instead of false success',
    category: 'save-integrity',
    channels: Object.freeze(['state', 'ledgers', 'visual']),
    paths: Object.freeze(['state', 'ledgers.storage', 'visual']),
  }),
  'ROP2-B03': Object.freeze({
    id: 'ROP2-B03',
    candidates: Object.freeze(['S07-15', 'S08-22']),
    title: 'Retain Options dirty snapshot across NetMenu state-4 CLR',
    category: 'save-loss',
    channels: Object.freeze(['state', 'ledgers']),
    paths: Object.freeze(['state', 'ledgers.storage']),
  }),
  'ROP2-B04': Object.freeze({
    id: 'ROP2-B04',
    candidates: Object.freeze(['S23-23']),
    title: 'NetMenu offline ranking connecting Cancel/CLR abort policy',
    category: 'offline-policy',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B05': Object.freeze({
    id: 'ROP2-B05',
    candidates: Object.freeze(['S05-03 (3차)']),
    title: 'First-draw Cursor_checkObject runs before KeyProc (door>=1 OK lock fix)',
    category: 'input-jam',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state.cursor', 'visual']),
  }),
  'ROP2-B06': Object.freeze({
    id: 'ROP2-B06',
    candidates: Object.freeze(['S05-06 (2차)']),
    title: 'Key 1 cursor toggle clears cancelled OK animation latch (+0x21)',
    category: 'input-jam',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state.cursor', 'visual']),
  }),
  'ROP2-B07': Object.freeze({
    id: 'ROP2-B07',
    candidates: Object.freeze(['S02-03', 'S02-V01 (2차)', 'S10-02 (3차)', 'S13-V01 (2차)', 'S18-04']),
    title: 'Freeze EventMgr / banner / QuickMenu / choice-notebook / loader clocks on hide',
    category: 'timer-ux',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state']),
  }),
  'ROP2-B08': Object.freeze({
    id: 'ROP2-B08',
    candidates: Object.freeze(['S18-09', 'S13-06']),
    title: 'Pause timed minigame ctx clock on hide and keep chapter timer paused behind minigame popups on resume',
    category: 'timer-ux',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state']),
  }),
  'ROP2-B09': Object.freeze({
    id: 'ROP2-B09',
    candidates: Object.freeze(['S06-20']),
    title: 'Honor Options row-2 SFX OFF (_isOnOffEff) gate on all SFX playback',
    category: 'audio-ux',
    channels: Object.freeze(['ledgers']),
    paths: Object.freeze(['ledgers.audio']),
  }),
  'ROP2-B10': Object.freeze({
    id: 'ROP2-B10',
    candidates: Object.freeze(['S23-02', 'S08-21', 'S09-31', 'S23-07']),
    title: 'NetMenu DSP state-8 softlock escape (CLR + 60s timeout) and state 4/6 Cancel corner tap',
    category: 'softlock',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B11': Object.freeze({
    id: 'ROP2-B11',
    candidates: Object.freeze(['S08-01 (5차)']),
    title: 'Persist edited Options on NetMenu state-6 exit to main menu',
    category: 'save-loss',
    channels: Object.freeze(['state', 'ledgers']),
    paths: Object.freeze(['state', 'ledgers.storage']),
  }),
  'ROP2-B12': Object.freeze({
    id: 'ROP2-B12',
    candidates: Object.freeze(['S21-V01', 'S24-01 (4차)', 'S05-08 (2차)', 'S05-V03']),
    title: 'World key latch reliability (empty startup, hide release, short-tap retention, double-click reset)',
    category: 'input-jam',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state']),
  }),
  'ROP2-B13': Object.freeze({
    id: 'ROP2-B13',
    candidates: Object.freeze(['S11-V01', 'S11-19', 'S10-V01', 'S10-05 (4차)', 'S10-06 (4차)', 'S13-02', 'S14-01 (2차)']),
    title: 'UI & minigame logic guards (QuickMenu pass LEFT / slot-11 wrap, empty keyword guard, Timing post-round HP guard, Puzzle post-swap hold)',
    category: 'gameplay-logic',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B14': Object.freeze({
    id: 'ROP2-B14',
    candidates: Object.freeze([
      'S16-07', 'S16-08', 'S16-09', 'S16-12', 'S16-V01 (2차)', 'S07-13 (2차)',
      'S16-02 (2차)', 'S16-01 (3차)', 'S16-02 (4차)', 'S16-01 (2차)', 'S16-11',
    ]),
    title: 'BGM/SFX audio state & mute integrity (reload stopped track, restore latest requested BGM, prevent silent/CharMenu phantom BGM 0, mute all live voices)',
    category: 'audio-ux',
    channels: Object.freeze(['state', 'ledgers']),
    paths: Object.freeze(['state', 'ledgers.audio']),
  }),
  'ROP2-B15': Object.freeze({
    id: 'ROP2-B15',
    candidates: Object.freeze(['S10-04 (3차)', 'S07-02 (3차)', 'S15-05', 'P2-S06-18', 'S06-18', 'S13-V01', 'S10-01 (2차)']),
    title: 'Touch-notebook choice timer pause, clean New Game clearCount/roster reset, and resume FPS preservation',
    category: 'ux-integrity',
    channels: Object.freeze(['state', 'ledgers']),
    paths: Object.freeze(['state', 'ledgers.storage']),
  }),
  'ROP2-B16': Object.freeze({
    id: 'ROP2-B16',
    candidates: Object.freeze(['S12-R6-01 (6차)']),
    title: 'Prevent CharInfoMenu UP/DOWN from calling KeywordMenu_init and clobbering keyword state',
    category: 'state-corruption',
    channels: Object.freeze(['state']),
    paths: Object.freeze(['state']),
  }),
  'ROP2-B17': Object.freeze({
    id: 'ROP2-B17',
    candidates: Object.freeze([
      'S05-01 (3차)', 'S05-04 (3차)', 'S05-04 (2차)', 'S05-V02', 'S21-10', 'S22-01',
      'S02-08', 'S19-11', 'S18-13', 'S21-V03 (3차)', 'S05-R7-01 (7차)',
    ]),
    title: 'Room cursor recentering, touch boundary, sprite colX=-1 sentinel, dash dir & edge warning integrity',
    category: 'input-jam',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state.cursor', 'state', 'visual']),
  }),
  'ROP2-B18': Object.freeze({
    id: 'ROP2-B18',
    candidates: Object.freeze([
      'S06-04 (2차)', 'S11-04', 'S11-R7-01 (7차)', 'S11-R7-02 (7차)', 'S11-R7-03 (7차)', 'S11-R7-04 (7차)',
    ]),
    title: '12-slot bag full-bag drop prevention, Recipe 27 symmetry & ItemMenu/QuickMenu UI/state integrity',
    category: 'gameplay-logic',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B19': Object.freeze({
    id: 'ROP2-B19',
    candidates: Object.freeze([
      'S07-V01 (4차)', 'S17-02 (2차)', 'S17-04 (3차)', 'S17-05 (2차)', 'S21-19', 'S22-11',
      'S15-R7-01 (7차)', 'S15-R7-02 (7차)', 'S15-R7-03 (7차)', 'S08-R7-01 (7차)',
    ]),
    title: 'Save/load/collection reward integrity, New Game ia reset, Ending save showHero/dismissal & storage failure notices',
    category: 'save-integrity',
    channels: Object.freeze(['state', 'ledgers', 'visual']),
    paths: Object.freeze(['state', 'ledgers.storage', 'visual']),
  }),
  'ROP2-B20': Object.freeze({
    id: 'ROP2-B20',
    candidates: Object.freeze([
      'S07-03', 'S07-07', 'S07-08', 'S09-06', 'S07-30', 'S23-13',
      'S08-05 (2차)', 'S08-09 (2차)', 'S10-11', 'S12-01', 'S12-02 (2차)', 'S01-V02 (2차)',
      'S10-V01 (4차)', 'S12-R7-01 (7차)', 'S12-R7-02 (7차)', 'S12-R7-03 (7차)', 'S09-R7-01 (7차)',
    ]),
    title: 'Menu/title/collection UI bounds, keyword focus & Cancel corner, minimap header fixes, textbox paging & text layout parity',
    category: 'ui-ux',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B21': Object.freeze({
    id: 'ROP2-B21',
    candidates: Object.freeze([
      'P2-S08-11', 'S01-01 (4차)', 'S06-01 (4차)', 'S07-01 (4차)', 'S07-02 (4차)', 'S07-V01 (3차)',
      'S07-V02 (4차)', 'S08-11', 'S08-28', 'S09-13', 'S09-37', 'S10-04 (4차)',
      'S12-02 (4차)', 'S15-13', 'S19-03 (3차)', 'S21-06 (4차)', 'S21-08 (4차)', 'S23-02 (3차)',
    ]),
    title: 'Explicit HF font pen initialization across NetMenu, ResReQ, and CharDscMenu to eliminate global pen color leaks',
    category: 'visual',
    channels: Object.freeze(['visual']),
    paths: Object.freeze(['visual']),
  }),
  'ROP2-B22': Object.freeze({
    id: 'ROP2-B22',
    candidates: Object.freeze([
      'S03-01 (2차)', 'S03-09', 'S04-04', 'S03-V01 (2차)', 'S04-06', 'S04-09',
      'S04-V01 (2차)', 'S21-09 (4차)', 'S22-05 (3차)', 'S03-R7-01 (7차)', 'S04-R7-01 (7차)', 'S17-R7-01 (7차)',
    ]),
    title: 'Camera FX, screen fade/tint/sky/credits/gameover transitions, op18/op33 sprite slots & resume texture preservation',
    category: 'visual-fx',
    channels: Object.freeze(['state', 'visual']),
    paths: Object.freeze(['state', 'visual']),
  }),
  'ROP2-B23': Object.freeze({
    id: 'ROP2-B23',
    candidates: Object.freeze([
      'S13-07', 'S13-08', 'S14-01', 'S14-02', 'S14-R6-01 (6차)', 'S16-10',
      'S13-R7-01 (7차)', 'S13-R7-02 (7차)', 'S13-R7-03 (7차)', 'S13-R7-04 (7차)',
    ]),
    title: 'Minigame input latch retention, Intro key unjam, Timing/Ana/Balance/Puzzle control & render accuracy',
    category: 'minigame-ux',
    channels: Object.freeze(['state', 'ledgers', 'visual']),
    paths: Object.freeze(['state', 'ledgers.audio', 'visual']),
  }),
  'ROP2-B24': Object.freeze({
    id: 'ROP2-B24',
    candidates: Object.freeze([
      'S01-01 (5차)', 'S02-01 (5차)', 'S02-02 (5차)', 'S02-V01 (5차)', 'S02-V02 (5차)', 'S18-01 (4차)',
      'S18-03 (4차)', 'S18-04 (4차)', 'S18-07 (3차)', 'S18-18', 'S18-V02',
    ]),
    title: 'Monotonic non-negative elapsed timer deltas, overdue timer zero clamping & signed rank/playtime floor',
    category: 'timer-ux',
    channels: Object.freeze(['state', 'ledgers', 'visual']),
    paths: Object.freeze(['state', 'ledgers.storage', 'visual']),
  }),
  'ROP2-B25': Object.freeze({
    id: 'ROP2-B25',
    candidates: Object.freeze(['S16-R7-01 (7차)', 'S16-R7-02 (7차)']),
    title: 'Prevent silent-room phantom BGM resurrection and restore BGM cleanly when switching away from Options tabs',
    category: 'audio-ux',
    channels: Object.freeze(['state', 'ledgers']),
    paths: Object.freeze(['state', 'ledgers.audio']),
  }),
});

/**
 * Parse a single, compound (`'ROP2-B05 + ROP2-B06'`), or array approvedId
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
      throw new RangeError(`RoP2PatchPolicy: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`RoP2PatchPolicy: override for '${id}' must be a boolean`);
    }
    map[id] = flag;
  }
  return Object.freeze(map);
}

/**
 * Create an immutable Pack 2 PatchPolicy.
 *
 * Accepts either Pack 1's options object:
 *   `createRoP2PatchPolicy({ mode: 'patched' | 'strict-original', overrides, onPatchFired })`
 * or positional shorthand:
 *   `createRoP2PatchPolicy('patched' | 'strict-original', overrides, onPatchFired)`
 *
 * @param {string | {
 *   mode?: 'strict-original' | 'patched',
 *   overrides?: Record<string, boolean> | Map<string, boolean> | null,
 *   onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null,
 * }} [modeOrOptions]
 * @param {Record<string, boolean> | Map<string, boolean> | null} [positionalOverrides]
 * @param {((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null} [positionalOnPatchFired]
 */
export function createRoP2PatchPolicy(
  modeOrOptions = 'patched',
  positionalOverrides = null,
  positionalOnPatchFired = null,
) {
  const opts = typeof modeOrOptions === 'string'
    ? { mode: modeOrOptions, overrides: positionalOverrides, onPatchFired: positionalOnPatchFired }
    : (modeOrOptions ?? {});
  const mode = opts.mode ?? 'patched';
  const overrides = opts.overrides ?? null;
  const onPatchFired = opts.onPatchFired ?? null;

  if (!ROP2_PATCH_MODES.includes(mode)) {
    throw new RangeError(`RoP2PatchPolicy: invalid mode '${String(mode)}'; expected one of ${ROP2_PATCH_MODES.join(', ')}`);
  }
  if (onPatchFired !== null && onPatchFired !== undefined && typeof onPatchFired !== 'function') {
    throw new TypeError('RoP2PatchPolicy: onPatchFired must be a function or null');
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
      const spec = ROP2_APPROVED_PATCHES[singleId] ?? null;
      const event = {
        id: singleId,
        site: String(site ?? ''),
        detail,
      };
      const resolvedChannels = channels ?? spec?.channels ?? null;
      const resolvedPaths = paths ?? spec?.paths ?? null;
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

export const DEFAULT_ROP2_PATCH_POLICY = createRoP2PatchPolicy({ mode: 'patched' });
export const STRICT_ORIGINAL_ROP2_POLICY = createRoP2PatchPolicy({ mode: 'strict-original' });

let activeRoP2Policy = DEFAULT_ROP2_PATCH_POLICY;

/** Current process-wide Pack 2 PatchPolicy (used when callers omit explicit `policy`). */
export function getActiveRoP2PatchPolicy() {
  return activeRoP2Policy;
}

/** Set process-wide Pack 2 PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_ROP2_PATCH_POLICY`). */
export function setActiveRoP2PatchPolicy(policy) {
  if (policy === null || policy === undefined) {
    activeRoP2Policy = DEFAULT_ROP2_PATCH_POLICY;
    return activeRoP2Policy;
  }
  if (typeof policy !== 'object' || typeof policy.isEnabled !== 'function' || typeof policy.patchFired !== 'function') {
    throw new TypeError('RoP2PatchPolicy: policy must be created by createRoP2PatchPolicy()');
  }
  activeRoP2Policy = policy;
  return activeRoP2Policy;
}

/**
 * Helper to resolve a caller-provided policy or fall back to the active Pack 2 policy.
 * @param {ReturnType<typeof createRoP2PatchPolicy> | null | undefined} [policy]
 */
export function resolveRoP2PatchPolicy(policy) {
  return policy ?? activeRoP2Policy;
}

/**
 * Check whether an approved Pack 2 patch is active under `policy` and, when enabled,
 * emit a structured `patchFired` telemetry event.
 */
export function applyRoP2Patch(policy, id, site, detail = null) {
  const active = policy ?? activeRoP2Policy;
  if (!active.isEnabled(id)) return false;
  active.patchFired({ id, site, detail });
  return true;
}
