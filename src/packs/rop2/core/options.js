// @ts-check
/** RoP2 (game pack 2) OPTIONS STATE — the engine-side policy behind the
 *  OptMenu leaf (GameMenu_select tab 4 -> OptMenu_OnMsgOpen(1,0) 0x474bc /
 *  0x46d60). Pure reducers only: NO DOM, NO storage, NO audio, NO timers.
 *  The host executes the intents this module emits (audio / frame-rate /
 *  vibration) and owns persistence transport (localStorage / profile blob).
 *  Spec: .analysis/rop2/spec-port/options-secondary.md; every constant cited
 *  to assets/guest/libroomofprey2.arm32 (symbols .analysis/rop2/native/
 *  guest-symbols2.json).
 *
 * Native sources:
 *  - `_iOptionSel 0xa1854`: 8 bytes (RAM), indices below. Only bytes 0..6
 *    persist (OptMenu_saveFile 0x466b0 loop `cmp r3,#7`); index 7 is the
 *    게임데이터관리 cursor row and never has an effect (OptMenu_setValue
 *    falls past the table 0x467a4).
 *  - `_iOptionMaxSel 0x8d324` (.data, 8 int32): {6,2,2,5,2,2,2,0} — the
 *    cycle modulus per row (OptMenu_keyLR 0x46970 idiv by [row]); 0 for
 *    row 7 = no cycling.
 *  - `MainFrame_Initialize 0x5c108`: `_isSndVolOnOffMode = 1`
 *    UNCONDITIONALLY (0x5c114 mov r5,#1 / 0x5c12c strb) — row 0 is an
 *    ON/OFF toggle, never the level bar; copies the 5 bytes of
 *    `_iOptionSpeed_Set1 0x8d488` {7,10,13,16,19} into `_iOptionSpeed
 *    0xa2cec` (0x5c154..0x5c188), then calls OptMenu_ReadFile (0x5c1a4).
 *    `_iOptionSpeed_Set2 0x8d490` {6,10,14,18,22} has NO GOT slot — DEAD.
 *  - `OptMenu_setValue 0x46788` (side-effect jump table 0x467a8):
 *    idx0 -> SM_SetVolume(value*20) 0x7137c; idx1 -> SM_SetPlayBGM(v!=0)
 *    0x71144; idx2 -> SM_SetPlayEff(v!=0) 0x71164; idx3 ->
 *    MyTimer_changeDefaultFps(_iOptionSpeed[v], 0) 0x68b0c; idx4 ->
 *    nothing (flag read by the map painter); idx5 -> SM_SetVibrator(v!=0)
 *    0x71124; idx6 -> falls to default 0x467a4 -> nothing.
 *  - `OptMenu_keyLR 0x46970`: LEFT = key -3 or '4' (0x34), everything else
 *    RIGHT. Generic new = (v+1)%max (RIGHT) / (v+max-1)%max (LEFT); row 0
 *    under _isSndVolOnOffMode uses max(0, 1-v) in BOTH directions
 *    (0x469c0-0x469c8). Feedback: row 0 -> SM_PlayMenu (0x469e4); rows
 *    1/2 -> SM_PlayMenu ONLY when the new value == 1; row 5 ->
 *    SM_Vibrator(500) (0x46b3c mov r0,#0x1f4 / 0x46b44).
 *  - `OptMenu_setFirst 0x4681c` (defaults when "sob" is absent/corrupt,
 *    OptMenu_ReadFile 0x468f0 `blt #0x46954`): setValue(0,1) (on/off mode
 *    arg 1 0x4683c..), (1,1), (2,1), (3,4), (4,0), (5,1), (6,0).
 *  - `OptMenu_synch 0x45a38` copies 8 bytes _iOptionSel -> _iOptBefSel
 *    0xa178c on menu open; `OptMenu_ifChangeThenSave 0x46724` compares
 *    the 8 bytes (0x4675c `cmp r3,#8`) and calls saveFile only on a diff.
 *  - `OptMenu_saveFile 0x46690` / `OptMenu_ReadFile 0x468c4`: the 12-byte
 *    "sob" record 0x86088 — bytes 0..6 = _iOptionSel[0..6], bytes 7..10 =
 *    _switchEnd (memcpy 4 0x466cc), byte 11 = _iDidAgreeSmsCnt 0xa33cb.
 *    THE BYTE LAYOUT IS OWNED BY src/game/rop2/saves.js (encodeOptionSave /
 *    decodeOptionSave, OPTION_SAVE_FIELDS) — this module REUSES that codec
 *    and defines no second layout.
 *
 * EXCLUDED BY BROWSER-LOCAL POLICY (never implemented here):
 *  - OptMenu row 7 '게임데이터관리' -> NetMenu_OnStateMsgOpen(1,4) 0x4768c
 *    (_iFromDsp = 1). Row 7 stays in the 8-row model (geometry) but is
 *    inert: cycleOption(row 7) throws, applyOptionValue emits no intent.
 *  - The SMS-consent byte: record byte 11 (_iDidAgreeSmsCnt) is a network
 *    consent counter — the port always PERSISTS 0 and never reads it.
 *  - Title main-menu rows 3/4 (network / cash shop) and every NetMenu_*,
 *    Community_*, ResReQ_*, DSP_Download/Upload, MX_dsp* surface.
 */

import { OPTION_SAVE_BYTES, encodeOptionSave, decodeOptionSave } from './saves.js';

/**
 * @typedef {{ values: readonly number[], before: readonly number[] | null }} Rop2OptionsState
 * @typedef {{ type: 'masterVolume', level: number, audible: boolean } | { type: 'bgmEnabled', enabled: boolean } | { type: 'sfxEnabled', enabled: boolean } | { type: 'frameRate', fps: number, periodMs: number } | { type: 'mapEffectsEnabled', enabled: boolean } | { type: 'vibrationEnabled', enabled: boolean } | { type: 'textMode', mode: string } | { type: 'menuSfx' } | { type: 'vibrate', ms: number }} Rop2OptionIntent
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2SobProfile
 * @typedef {{ state: Rop2OptionsState, intents: ReadonlyArray<Rop2OptionIntent> }} Rop2ApplyResult
 * @typedef {{ state: Rop2OptionsState, intents: ReadonlyArray<Rop2OptionIntent>, feedback: ReadonlyArray<Rop2OptionIntent> }} Rop2CycleResult
 * @typedef {{ state: Rop2OptionsState, intents: ReadonlyArray<Rop2OptionIntent>, defaulted: boolean, endings: readonly number[] }} Rop2LoadResult
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2SobBytes
 */

/* ------------------------------------------------------------ identity ---- */

/** Row ids in native index order (_iOptionSel 0xa1854; labels t/T_SYS
 *  ids 2..9 via OptMenu_Render 0x49110 label loop `Text_getText(0, 2+r)`). */
export const RO_P2_OPTION_ROWS = Object.freeze([
  'sound',        // 0 사운드   T_SYS[2]  @0x494a8 on/off (0x49494 cmp/0x4949c/0x494a0)
  'bgm',          // 1 배경음   T_SYS[3]  @0x49480 ON/OFF
  'sfx',          // 2 효과음   T_SYS[4]  @0x49480 ON/OFF
  'speed',        // 3 속도     T_SYS[5]  @0x49434 OptMenu_drawLevel 5 segments
  'mapEffect',    // 4 맵효과   T_SYS[6]  @0x49480 ON/OFF
  'vibration',    // 5 진동     T_SYS[7]  @0x49480 ON/OFF
  'textMode',     // 6 텍스트   T_SYS[8]  @0x492cc 기본(12)/단어(13)
  'gameDataManage', // 7 게임데이터관리 T_SYS[9] — EXCLUDED surface, inert
]);

/** _iOptionMaxSel 0x8d324 (.data, 8 int32, bytes 06 00..02 00 00 00):
 *  the OptMenu_keyLR cycle modulus; row 7 = 0 (never cycles). */
export const OPTION_MAX = Object.freeze([6, 2, 2, 5, 2, 2, 2, 0]);

/** Label ids in t/T_SYS (bank 0) — OptMenu_Render label loop (0x49110:
 *  Text_getText(bank 0, 2+row)); widget ids: ON = 10 / OFF = 11 (0x4949c
 *  `moveq r1,#0xb` / 0x494a0 `movne r1,#0xa` — OFF when value==0); 기본 = 12 /
 *  단어 = 13 (0x492e8 `moveq r1,#0xc` / 0x492ec `movne r1,#0xd`). */
export const OPTION_LABEL_IDS = Object.freeze([2, 3, 4, 5, 6, 7, 8, 9]);
export const OPTION_WIDGET_TEXT_IDS = Object.freeze({
  on: 10, off: 11, basic: 12, word: 13,
});

/** _iOptionSpeed — the LIVE fps table (copied from _iOptionSpeed_Set1
 *  0x8d488 bytes 07 0a 0d 10 13 into 0xa2cec by MainFrame_Initialize
 *  0x5c154). Set2 0x8d490 {6,10,14,18,22} is dead (no GOT slot). */
export const OPTION_SPEED_FPS = Object.freeze([7, 10, 13, 16, 19]);

/** Frame PERIOD the host timer runs at (1000/fps floor — MyTimer_setFrameRate
 *  0x68ad4 semantics; the value index is row 3, default 4 -> 19 fps -> 52 ms,
 *  OptMenu_setFirst 0x46860 `mov r1,#4`). */
export const OPTION_SPEED_PERIOD_MS = Object.freeze(
  OPTION_SPEED_FPS.map((fps) => Math.floor(1000 / fps)),
); // [142, 100, 76, 62, 52]

/** _isSndVolOnOffMode = 1 UNCONDITIONALLY (MainFrame_Initialize 0x5c114
 *  mov r5,#1 / 0x5c12c strb). Row 0 is therefore an ON/OFF TOGGLE; the
 *  level-bar branch (OptMenu_Render 0x4952c) is unreachable in a real run. */
export const IS_SND_VOL_ONOFF_MODE = 1;

/** First-run defaults (OptMenu_setFirst 0x4681c under
 *  IS_SND_VOL_ONOFF_MODE = 1): setValue(0,1) (1,1) (2,1) (3,4) (4,0) (5,1)
 *  (6,0). Index 7 has no setValue — RAM 0, never persisted, never applied. */
export const OPTION_DEFAULTS = Object.freeze([1, 1, 1, 4, 0, 1, 0, 0]);

/** Row 5 cycle feedback: SM_Vibrator(500) — OptMenu_keyLR 0x46b3c
 *  `mov r0,#0x1f4` (=500) / 0x46b44 `b SM_Vibrator`. */
export const VIBRATE_PULSE_MS = 500;

/* ------------------------------------------------------------- state ----- */

/**
 * @param {number} row option row index (0..7)
 * @returns {number} the validated row
 */
function requireRow(row) {
  if (!Number.isInteger(row) || row < 0 || row > 7) {
    throw new RangeError(`rop2 options: row ${row} outside 0..7 (_iOptionSel @0xa1854)`);
  }
  return row;
}

/**
 * @param {number} row option row index (0..7)
 * @param {number} value option value
 * @returns {number} the validated value
 */
function requireValue(row, value) {
  const max = OPTION_MAX[row];
  const top = max > 0 ? max - 1 : 0; // row 7 (max 0 @0x8d324): EXCLUDED network row — only 0 is legal
  if (!Number.isInteger(value) || value < 0 || value > top) {
    throw new RangeError(`rop2 options: row ${row} value ${value} outside 0..${top} (OPTION_MAX @0x8d324)`);
  }
  return value;
}

/** Initial state = OptMenu_setFirst defaults (the native boot fallback when
 *  "sob" is absent — OptMenu_ReadFile 0x468f0). `before` mirrors
 *  _iOptBefSel 0xa178c (null until synch() runs on menu open).
 * @param {readonly number[] | null} [values] eight option values, or null for defaults
 * @returns {Rop2OptionsState} fresh options state
 */
export function createRoP2Options(values = null) {
  const v = values === null
    ? Array.from(OPTION_DEFAULTS)
    : values.map((x, i) => requireValue(requireRow(i), x));
  if (v.length !== 8) throw new RangeError(`rop2 options: 8 values required, got ${v.length}`);
  return Object.freeze({ values: Object.freeze(v), before: null });
}

/** THE apply rule — the ONLY place an option value produces an effect
 *  (mirror of OptMenu_setValue 0x46788: strb _iOptionSel[idx]=value THEN
 *  the side-effect jump table 0x467a8). Returns a NEW frozen state plus the
 *  intents the host must execute. idx 7 falls past the table -> NO intent
 *  (browser policy: the network row is inert).
 * @param {Rop2OptionsState} state current options state
 * @param {number} idx option row index (0..7)
 * @param {number} value new row value
 * @returns {Rop2ApplyResult} new state plus host intents
 */
export function applyOptionValue(state, idx, value) {
  requireRow(idx);
  requireValue(idx, value);
  const values = Array.from(state.values);
  values[idx] = value;
  const next = Object.freeze({ values: Object.freeze(values), before: state.before });
  return { state: next, intents: optionIntents(idx, value) };
}

/** Pure intent table (OptMenu_setValue 0x46788 jump cases; SM_* callees):
 * @param {number} idx option row index (0..7)
 * @param {number} value applied row value
 * @returns {ReadonlyArray<Rop2OptionIntent>} frozen host intents
 */
export function optionIntents(idx, value) {
  switch (idx) {
    case 0: // SM_SetVolume(value*20) @0x7137c. Under IS_SND_VOL_ONOFF_MODE the
            // inputs are only 0/1 -> device 0 or 20*20*…; the double-scaled
            // byte is an OPEN UNKNOWN (spec Unknowns #1 — MC_mdaClipSetVolume
            // @0x7a3e0 not decoded). Browser-safe mapping: 0 = mute, else audible.
      return Object.freeze([
        Object.freeze({ type: 'masterVolume', level: value * 20, audible: value !== 0 }),
      ]);
    case 1: // SM_SetPlayBGM(value!=0) @0x71144
      return Object.freeze([Object.freeze({ type: 'bgmEnabled', enabled: value !== 0 })]);
    case 2: // SM_SetPlayEff(value!=0) @0x71164
      return Object.freeze([Object.freeze({ type: 'sfxEnabled', enabled: value !== 0 })]);
    case 3: { // MyTimer_changeDefaultFps(_iOptionSpeed[v], 0) @0x68b0c
      const fps = OPTION_SPEED_FPS[value];
      if (!fps) throw new RangeError(`rop2 options: speed index ${value} outside 0..4 (_iOptionSpeed @0x8d488)`);
      return Object.freeze([Object.freeze({ type: 'frameRate', fps, periodMs: OPTION_SPEED_PERIOD_MS[value] })]);
    }
    case 4: // setValue does nothing; _iOptionSel[4] is read by the map painter
      return Object.freeze([Object.freeze({ type: 'mapEffectsEnabled', enabled: value !== 0 })]);
    case 5: // SM_SetVibrator(value!=0) @0x71124 gates SM_Vibrator (@0x7196c early-outs)
      return Object.freeze([Object.freeze({ type: 'vibrationEnabled', enabled: value !== 0 })]);
    case 6: // no setValue side effect; read by the text renderer (0 = char, 1 = word)
      return Object.freeze([Object.freeze({ type: 'textMode', mode: value === 0 ? 'char' : 'word' })]);
    case 7: // PAST the table @0x467a4 -> nothing. EXCLUDED surface (NetMenu).
      return Object.freeze([]);
    default:
      throw new RangeError(`rop2 options: unknown row ${idx}`);
  }
}

/** OptMenu_keyLR 0x46970 value cycling + its feedback (evaluated on the
 *  NEW state, 0x469e4/0x46a58/0x46b3c). `direction`: 'left' (key -3 / '4')
 *  or 'right' (key -4 / '6'). Row 0 (on/off mode) toggles max(0,1-v) in BOTH
 *  directions (0x469c0-0x469c8). Row 7: OPTION_MAX = 0 -> never cycles.
 * @param {Rop2OptionsState} state current options state
 * @param {number} row option row index (0..7)
 * @param {string} direction 'left' or 'right'
 * @returns {Rop2CycleResult} cycled state, apply intents, and feedback intents
 */
export function cycleOption(state, row, direction) {
  requireRow(row);
  if (direction !== 'left' && direction !== 'right') {
    throw new RangeError(`rop2 options: direction ${direction} (LEFT = -3/'4' @0x46978-0x4697c, else RIGHT)`);
  }
  const max = OPTION_MAX[row];
  if (max === 0) throw new RangeError(`rop2 options: row 7 never cycles (_iOptionMaxSel[7] = 0 @0x8d324; EXCLUDED network row)`);
  const v = state.values[row];
  let nv;
  if (row === 0 && IS_SND_VOL_ONOFF_MODE) {
    nv = Math.max(0, 1 - v); // @0x469c4 rsbs r1,r1,#1 / @0x469c8 movlo r1,#0
  } else if (direction === 'right') {
    nv = (v + 1) % max; // @0x46a20 add #1 / @0x46a28 idiv
  } else {
    nv = (v + max - 1) % max; // @0x46ad4 sub #1 / @0x46ad8 add r3(max)
  }
  const { state: next, intents } = applyOptionValue(state, row, nv);
  const feedback = [];
  if (row === 0) feedback.push(Object.freeze({ type: 'menuSfx' })); // @0x469e4 SM_PlayMenu
  else if ((row === 1 || row === 2) && nv === 1) feedback.push(Object.freeze({ type: 'menuSfx' })); // only ON the rising edge
  // Row 5 arms SM_Vibrator(500) (@0x46b3c mov r0,#0x1f4) AFTER setValue,
  // and SM_Vibrator @0x7196c early-outs when the UPDATED _isOnOffVibe gate
  // is 0 (ldrb @0x7197c, cmp #0 @0x71980, bxeq lr @0x71984): OFF->no
  // pulse, ON->pulse. The port gates at emission (nv is post-setValue).
  else if (row === 5 && nv !== 0) feedback.push(Object.freeze({ type: 'vibrate', ms: VIBRATE_PULSE_MS }));
  return { state: next, intents, feedback: Object.freeze(feedback) };
}

/* --------------------------------------------------------- persistence --- */

/** Dirty snapshot on menu open (OptMenu_synch 0x45a38: 8 bytes
 *  _iOptionSel -> _iOptBefSel).
 * @param {Rop2OptionsState} state current options state
 * @returns {Rop2OptionsState} state with the `before` dirty snapshot set
 */
export function synchOptions(state) {
  return Object.freeze({ values: state.values, before: Object.freeze(Array.from(state.values)) });
}

/** Build the profile object encodeOptionSave wants: the SEVEN persisted
 *  option bytes (bytes 7 of _iOptionSel is RAM-only, 0x466b0 `cmp r3,#7`),
 *  the 4-byte _switchEnd bank passed in by the host, and smsAgreeCount
 *  (record byte 11, _iDidAgreeSmsCnt 0xa33cb).
 * @param {Rop2OptionsState} state current options state
 * @param {readonly number[] | null | undefined} endings 4-byte _switchEnd bank from the host
 * @param {number} [smsAgreeCount] sms consent counter byte
 * @returns {Rop2SobProfile} profile object for the saves codec
 */
export function toSobProfile(state, endings, smsAgreeCount = 0) {
  return {
    options: Array.from(state.values.slice(0, 7)),
    endings: Array.from(endings ?? [0, 0, 0, 0]),
    smsAgreeCount: (smsAgreeCount | 0) & 0xff,
  };
}

/** Encode the 12-byte "sob" record THROUGH THE SAVES CODEC — no second
 *  layout is defined here (OptMenu_saveFile 0x46690 == encodeOptionSave).
 * @param {Rop2OptionsState} state current options state
 * @param {readonly number[] | null | undefined} endings 4-byte _switchEnd bank from the host
 * @param {number} [smsAgreeCount] sms consent counter byte
 * @returns {Uint8Array} the 12-byte "sob" record
 */
export function encodeSob(state, endings, smsAgreeCount = 0) {
  return encodeOptionSave(toSobProfile(state, endings, smsAgreeCount));
}

/** Decode + VALIDATE a 12-byte "sob" record. Fail-closed: any option byte
 *  outside its OPTION_MAX domain counts as corrupt (native strb's blindly;
 *  the port prefers the setFirst fallback over an out-of-range fps read).
 * @param {Rop2SobBytes} bytes the 12-byte "sob" record
 * @returns {Rop2SobProfile} decoded, domain-validated profile
 */
export function decodeSob(bytes) {
  const profile = decodeOptionSave(bytes);
  profile.options.forEach((v, i) => requireValue(i, v));
  return profile;
}

/**
 * Load path (OptMenu_ReadFile 0x468c4): bytes -> decode via the saves
 * codec -> for i in 0..6 applyOptionValue(i, byte[i]) (0x4691c bl
 * OptMenu_setValue / 0x46920 cmp r6,#7 — byte 7 never read). Any absent /
 * short / undecodable / out-of-domain record falls back to the FIRST-RUN
 * DEFAULTS (0x468f0 blt -> OptMenu_setFirst 0x4681c) — both cases replay
 * every applied value as intents so the host lands in sync.
 * Returns {state, intents, defaulted:boolean, endings:number[4]|null}.
 * @param {Rop2SobBytes | null} [bytes] record bytes, or null when absent
 * @returns {Rop2LoadResult} loaded (or defaulted) options plus replayed intents
 */
export function loadRoP2Options(bytes = null) {
  let profile = null;
  try {
    if (bytes !== null && bytes !== undefined) profile = decodeSob(normalizeBytes(bytes));
  } catch {
    /* expected: an absent/short/undecodable/out-of-domain record falls back to first-run defaults (native setFirst) */
    profile = null; // native: negative MX_sdLoadData / out-of-range byte -> setFirst
  }
  if (profile) {
    let state = createRoP2Options();
    const intents = [];
    for (let i = 0; i <= 6; i += 1) {
      const applied = applyOptionValue(state, i, profile.options[i]);
      state = applied.state;
      intents.push(...applied.intents);
    }
    return Object.freeze({
      state: Object.freeze({ values: state.values, before: null }),
      intents: Object.freeze(intents),
      defaulted: false,
      endings: Object.freeze(Array.from(profile.endings)),
    });
  }
  let state = createRoP2Options();
  const intents = [];
  for (let i = 0; i <= 6; i += 1) {
    const applied = applyOptionValue(state, i, OPTION_DEFAULTS[i]);
    state = applied.state;
    intents.push(...applied.intents);
  }
  return Object.freeze({
    state: Object.freeze({ values: state.values, before: null }),
    intents: Object.freeze(intents),
    defaulted: true,
    endings: Object.freeze([0, 0, 0, 0]), // GameData_InitEndSwitch half of setFirst
  });
}

/**
 * @param {Rop2SobBytes} bytes record bytes
 * @returns {Uint8Array} normalized bytes
 */
function normalizeBytes(bytes) {
  if (bytes instanceof Uint8Array) return bytes;
  if (Array.isArray(bytes)) return Uint8Array.from(bytes);
  throw new TypeError(`rop2 options: sob bytes must be Uint8Array/array, got ${typeof bytes}`);
}

/** OptMenu_ifChangeThenSave 0x46724: compare the 8 RAM bytes to the
 *  synch() copy (`cmp r3,#8` 0x4675c) and produce the 12-byte record ONLY
 *  on a difference — a clean menu close writes nothing. Returns
 *  {changed:boolean, bytes:Uint8Array|null}.
 * @param {Rop2OptionsState} state current options state (synched)
 * @param {readonly number[] | null | undefined} endings 4-byte _switchEnd bank from the host
 * @param {number} [smsAgreeCount] sms consent counter byte
 * @returns {{ changed: boolean, bytes: Uint8Array | null }} change verdict and record when changed
 */
export function ifChangeThenSave(state, endings, smsAgreeCount = 0) {
  if (!Array.isArray(state.before) || state.before.length !== 8) {
    throw new TypeError('rop2 options: synchOptions() must run before ifChangeThenSave()');
  }
  for (let i = 0; i < 8; i += 1) {
    if (state.values[i] !== state.before[i]) {
      return { changed: true, bytes: encodeSob(state, endings, smsAgreeCount) };
    }
  }
  return { changed: false, bytes: null };
}

/** Convenience: the value a row's widget must show (presentation policy
 *  shared with src/render/rop2/secondary.js — ON/OFF/T_SYS ids cited to
 *  OptMenu_Render 0x4949c/0x492e8).
 * @param {number} row option row index (0..7)
 * @returns {string} widget kind: 'onoff' | 'level' | 'textmode' | 'none'
 */
export function optionWidgetKind(row) {
  requireRow(row);
  if (row === 3) return 'level';
  if (row === 6) return 'textmode';
  if (row === 7) return 'none';
  return 'onoff'; // row 0 under IS_SND_VOL_ONOFF_MODE (the only reachable mode)
}

/** The native record size, re-exported for hosts that only import this
 *  module (OPTION_SAVE_BYTES 0x46704 MX_sdSaveData("sob",buf,0xc)). */
export { OPTION_SAVE_BYTES };
