// @ts-check
/* RoP3 OPTIONS ROW handler — the pack-3 sound-page row logic (native
 *  `OptMainMenu`, guest3.arm32) kept OUT of src/app.js: the app's rop3LeafTap
 *  mounts it with one line (`rop3Host.audio.handleOptionRow(act, saves)`),
 *  this module owns the act->row decode, the tap cycles and the sob-style
 *  persistence lane. No Web Audio here (the adapter owns execution); pure
 *  decisions + the profile-envelope seam only.
 *
 * Native chain (all words re-pinned by tests/rop3-volume-saveui-faithful.js):
 *   row tap -> OptMainMenu_setValue @0x53cb4 (`strb ip,[r2,r0] @0x53cc8` =
 *              _iOptionSel[row] := value)
 *            -> cmp r0,#9 @0x53ccc; addls pc,pc,r0,lsl#2 @0x53cd0
 *              (table base 0x53cd8 = PC+8; the +4 slot @0x53cd4 is DEFAULT)
 *   row 0  -> @0x53d14 mov r0,r1; b @0x53d18 -> @0x8a2c0 (= b @0x8a27c
 *              SM_SetVolume): cell store `strb r0,[ip] @0x8a298` + live apply
 *              to the playing clip (`mov r1,#0x14 @0x8a2a4; mul @0x8a2a8;
 *              b @0x94158 @0x8a2b0`).
 *   row 1  -> @0x53d1c subs r0,ip,#0 (booleanize) -> gate body @0x8a09c:
 *              strb;bx lr — BGM on/off, NOT a level.
 *   row 2  -> @0x53d28 subs r0,ip,#0 -> gate body @0x8a0bc — SFX on/off.
 *   row 3+ -> the DEFAULT arm @0x53d40 (`bx lr`): decorative, state untouched.
 *   factory default: OptionMenu init @0x53d50 gate-false arm `mov r1,#5
 *              @0x53d70; bl @0x53cb4 @0x53d74` with r0 == 0 -> row 0 := 5.
 *              In the shipped Android APK (`MainFrame_Initialize @0x6e68c/
 *              @0x6e6d8`), `_isSndVolOnOffMode = 1`, so live runtime options
 *              live in `render/optmenu.js` + `index.js:1500-1584` (0 <-> 1
 *              on/off toggle, 11-byte `o_g` lane, and `AudioBridge` 0.0 / 1.0
 *              gain). This module preserves the 7-cell option-lane exports
 *              for unit suites; never reintroduce as the runtime options path.
 *
 * Persistence (the port's sob): the pack-3 profile envelope options lane —
 * `roomofprey3.profile` {options:[7]} in src/ui/rop3/saves.js, the documented
 * `_iOptionSel[0..6]` mirror (사운드/배경음/효과음/속도/맵효과/진동/텍스트, same
 * row roles as pack 2's sob; PACK-3 VALUES: row 0 inits to 5, not pack 2's
 * numbers). Indices 0..2 are the audio rows this module owns; 3..6 pass
 * through untouched (speed/mapFx/vibrate/text belong to other readers).
 * Reads/writes go ONLY through the injected saves seam (loadProfile/saveProfile
 * — the native cell writer is OptMenu_saveFile-on-change, mirrored here).
 *
 * Tap semantics (port decision, documented where unproven): a row tap CYCLES
 * — row 0 advances the slider +1 wrapping 0..5 (the 6-stop domain follows from
 * level*20 topping the 0..100 clip scale at the factory default 5; native
 * pack-3 has no re-proven per-row max — _iOptionMaxSel is pack 2's), rows 1/2
 * toggle 0<->1 (the native bodies booleanize: anything is ON, one tap off),
 * row 3+ and the dead act are the DEFAULT no-op arm @0x53d40.
 *
 * Dataset keys (published by the ADAPTER, this module stays pure): rop3OptRow.
 */

/**
 * @param {any} v
 */
const isInt = (v) => Number.isInteger(v);

/** In-game T_D_GM page 0xf row acts (src/render/rop3/secondary.js
 *  ROP3_OPT_ACTS.inGame: row0 base 15005, rows:4, deadAct 15009; cancel 15004
 *  is closed by the host BEFORE the row arm). Out-of-game T_D_MM page 0x15
 *  (row0 base 15001, rows:5, cancel 15000). */
export const OPT_ROWS_INGAME = Object.freeze({ base: 15005, rows: 4, deadAct: 15009 });
export const OPT_ROWS_OUTGAME = Object.freeze({ base: 15001, rows: 5 });

/** act -> options row (0..9 native dispatch domain), or -1 for cancel, the
 *  dead act 15009 and anything outside the row bands (a bank MISS). 
 * @param {any} act
 * @param {any} arg1
 */
export function optRowFromAct(act, { inGame = true } = {}) {
  if (!isInt(act)) return -1;
  if (inGame) {
    if (act === 15004 || act === OPT_ROWS_INGAME.deadAct) return -1;
    if (act >= OPT_ROWS_INGAME.base && act < OPT_ROWS_INGAME.base + OPT_ROWS_INGAME.rows) {
      return act - OPT_ROWS_INGAME.base;
    }
    return -1;
  }
  if (act === 15000) return -1;
  if (act >= OPT_ROWS_OUTGAME.base && act < OPT_ROWS_OUTGAME.base + OPT_ROWS_OUTGAME.rows) {
    return act - OPT_ROWS_OUTGAME.base;
  }
  return -1;
}

/** Row count of the options page the leaf shows (app publishes rows:4 in-game). */
export const OPT_ROWS_AUDIO = Object.freeze([0, 1, 2]); // the audio-owned rows

/* Pack-3 sob options lane fresh row: audio cells at the NATIVE init (row 0
 *  = 5 per @0x53d70; rows 1/2 = 1 ON — the gates default open so the title/
 *  menu BGM keeps playing) and the 3..6 tail passed through from the
 *  documented saves.js default row (speed 4, mapFx 0, vibrate 1, text 0 —
 *  other owners' cells, never rewritten with audio-side numbers). */
export const OPTION_LANE_DEFAULTS = Object.freeze([5, 1, 1, 4, 0, 1, 0]);

export const OPTION_ROW_LABELS = Object.freeze([
  'sound', 'bgm', 'sfx', 'speed', 'mapFx', 'vibrate', 'text',
]);

/** Decode a persisted lane into the three audio cells; null when the lane is
 *  missing/foreign/short (the RoP1 exportProfile 5-value passthrough and any
 *  corrupt shape → keep the native factory cells, never seed gates from a
 *  lane whose row semantics are not pack-3's 7-row sob mirror). 
 * @param {any} lane
 */
export function optionCellsFromLane(lane) {
  if (!Array.isArray(lane) || lane.length < OPTION_LANE_DEFAULTS.length) return null;
  const [level, bgm, sfx] = lane;
  if (!isInt(level) || level < 0 || level > 5) return null;
  if (!isInt(bgm) || !isInt(sfx)) return null;
  return Object.freeze({ volumeLevel: level, bgmEnabled: bgm !== 0, sfxEnabled: sfx !== 0 });
}

/** Re-encode the audio cells into a 7-row lane, tail preserved.  @param {any} lane @param {any} cells*/
export function laneWithOptionCells(lane, cells) {
  const src = Array.isArray(lane) && lane.length >= OPTION_LANE_DEFAULTS.length
    ? lane : OPTION_LANE_DEFAULTS;
  return [
    cells.volumeLevel,
    cells.bgmEnabled ? 1 : 0,
    cells.sfxEnabled ? 1 : 0,
    ...src.slice(3, OPTION_LANE_DEFAULTS.length),
  ];
}

/* Read the persisted audio cells through the saves seam. Null-safe: no
 *  adapter / no envelope / foreign lane all mean "native factory cells".
 *  ONLY a real envelope (`via === 'profile'`) may seed the cells — boot
 *  without a persisted profile (`via === 'default'`) returns null and keeps
 *  the native init (5, @0x53d70). */
/**
 * @param {any} saves
 */
export function readOptionsLane(saves) {
  if (typeof saves?.loadProfile !== 'function') return null;
  const env = saves.loadProfile();
  if (!env || env.via !== 'profile' || !Array.isArray(env.options)) return null;
  return optionCellsFromLane(env.options);
}

/** Write the audio cells through the saves seam (OptMenu_saveFile-on-change).
 *  Endings ride the envelope untouched: the loaded profile's bank first, the
 *  session seam's export as fallback; neither present → refuse (saves would
 *  reject it anyway). Returns true when the envelope was written. 
 * @param {any} saves
 * @param {any} session
 * @param {any} cells
 */
export function writeOptionsLane(saves, session, cells) {
  if (typeof saves?.saveProfile !== 'function') return false;
  const loaded = typeof saves.loadProfile === 'function' ? saves.loadProfile() : null;
  const lane = laneWithOptionCells(loaded?.options, cells);
  const exported = typeof session?.saveProfileState === 'function' ? session.saveProfileState() : null;
  const endings = loaded?.endings ?? exported?.endings ?? null;
  if (!Array.isArray(endings)) return false;
  return saves.saveProfile({ endings, options: lane }) === true;
}

/** One row tap -> the value to write (or the DEFAULT no-op). `current` is the
 *  row's live cell: level 0..5 for row 0, 0/1 for rows 1/2. 
 * @param {any} row
 * @param {any} current
 */
export function optionTapOutcome(row, current) {
  if (row === 0) {
    const from = isInt(current) && current >= 0 && current <= 5 ? current : 5;
    return Object.freeze({ kind: 'set', row, value: (from + 1) % 6 });
  }
  if (row === 1 || row === 2) {
    return Object.freeze({ kind: 'toggle', row, value: current ? 0 : 1 });
  }
  return Object.freeze({ kind: 'noop', row, value: current ?? null });
}

/** Current-cell reader for a row (policy state in, row value out).  @param {any} state @param {any} row*/
export function optionRowValue(state, row) {
  if (row === 0) return state.volumeLevel;
  if (row === 1) return state.bgmEnabled ? 1 : 0;
  if (row === 2) return state.sfxEnabled ? 1 : 0;
  return null;
}

/** Audio cells snapshot of a policy state (what the lane persists).  @param {any} state*/
export function optionCellsOf(state) {
  return Object.freeze({
    volumeLevel: state.volumeLevel,
    bgmEnabled: state.bgmEnabled,
    sfxEnabled: state.sfxEnabled,
  });
}
