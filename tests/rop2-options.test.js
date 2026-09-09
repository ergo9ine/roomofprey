/** RoP2 OPTIONS state policy contract (src/game/rop2/options.js): the exact
 *  engine option fields, domains, defaults, apply-intents, keyLR cycling and
 *  feedback — pinned to cited native addresses — PLUS the persistence
 *  round-trip through the COMMITTED saves.js "sob" codec (encodeOptionSave /
 *  decodeOptionSave are reused, never re-laid out). Spec:
 *  .analysis/rop2/spec-port/options-secondary.md. Pure node:test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  RO_P2_OPTION_ROWS,
  OPTION_MAX,
  OPTION_LABEL_IDS,
  OPTION_WIDGET_TEXT_IDS,
  OPTION_SPEED_FPS,
  OPTION_SPEED_PERIOD_MS,
  OPTION_DEFAULTS,
  OPTION_SAVE_BYTES,
  IS_SND_VOL_ONOFF_MODE,
  VIBRATE_PULSE_MS,
  createRoP2Options,
  applyOptionValue,
  optionIntents,
  cycleOption,
  loadRoP2Options,
  encodeSob,
  decodeSob,
  toSobProfile,
  synchOptions,
  ifChangeThenSave,
  optionWidgetKind,
} from '../src/game/rop2/options.js';
import { encodeOptionSave, decodeOptionSave } from '../src/game/rop2/saves.js';

/* ------------------------------------------------------------- the table -- */

test('engine fields: 8 rows sOUND..gameDataManage, _iOptionMaxSel @0x8d324 deepEqual [6,2,2,5,2,2,2,0]', () => {
  assert.deepEqual([...RO_P2_OPTION_ROWS], ['sound', 'bgm', 'sfx', 'speed', 'mapEffect', 'vibration', 'textMode', 'gameDataManage']);
  assert.deepEqual([...OPTION_MAX], [6, 2, 2, 5, 2, 2, 2, 0]); // .data 06 00 00 00 02.. 02.. 05.. 02.. 02.. 02.. 00
  assert.deepEqual([...OPTION_LABEL_IDS], [2, 3, 4, 5, 6, 7, 8, 9]);            // t/T_SYS via OptMenu_Render 0x49110
  assert.deepEqual({ ...OPTION_WIDGET_TEXT_IDS }, { on: 10, off: 11, basic: 12, word: 13 }); // 0x4949c/0x494a0/0x492e8/0x492ec
  assert.equal(IS_SND_VOL_ONOFF_MODE, 1); // MainFrame_Initialize 0x5c114 mov r5,#1 / 0x5c12c strb — UNCONDITIONAL
});

test('speed -> fps: LIVE table _iOptionSpeed_Set1 @0x8d488 = {7,10,13,16,19}; frame periods {142,100,76,62,52}; Set2 @0x8d490 is DEAD', () => {
  assert.deepEqual([...OPTION_SPEED_FPS], [7, 10, 13, 16, 19]);
  assert.deepEqual([...OPTION_SPEED_PERIOD_MS], [142, 100, 76, 62, 52]);
  assert.equal(OPTION_SPEED_FPS.length, 5); // OPTION_MAX[3] = 5 values
});

test('first-run defaults (OptMenu_setFirst @0x4681c under on/off mode): [1,1,1,4,0,1,0] for rows 0..6, row 7 RAM-only 0', () => {
  const s = createRoP2Options();
  assert.deepEqual([...s.values], [1, 1, 1, 4, 0, 1, 0, 0]);
  assert.deepEqual([...OPTION_DEFAULTS], [1, 1, 1, 4, 0, 1, 0, 0]);
  assert.equal(s.before, null); // _iOptBefSel is only armed by OptMenu_synch @0x45a38
  assert.throws(() => createRoP2Options([1, 1, 1, 9, 0, 1, 0, 0]), /row 3 value 9 outside 0\.\.4/); // domain enforced
});

/* ---------------------------------------------------------- apply policy -- */

test('applyOptionValue emits EXACTLY the OptMenu_setValue @0x46788 jump-table effects, one intent shape per row', () => {
  const s = createRoP2Options();
  assert.deepEqual(applyOptionValue(s, 0, 0).intents, [{ type: 'masterVolume', level: 0, audible: false }]);     // SM_SetVolume(v*20) 0x467cc/0x467dc
  assert.deepEqual(applyOptionValue(s, 0, 1).intents, [{ type: 'masterVolume', level: 20, audible: true }]);
  assert.deepEqual(applyOptionValue(s, 1, 0).intents, [{ type: 'bgmEnabled', enabled: false }]);                 // SM_SetPlayBGM 0x467e0->0x71144
  assert.deepEqual(applyOptionValue(s, 2, 1).intents, [{ type: 'sfxEnabled', enabled: true }]);                  // SM_SetPlayEff 0x467ec->0x71164
  assert.deepEqual(applyOptionValue(s, 3, 4).intents, [{ type: 'frameRate', fps: 19, periodMs: 52 }]);           // MyTimer_changeDefaultFps 0x467f8->0x68b0c
  assert.deepEqual(applyOptionValue(s, 4, 1).intents, [{ type: 'mapEffectsEnabled', enabled: true }]);           // nothing in setValue — flag read by the map painter
  assert.deepEqual(applyOptionValue(s, 5, 0).intents, [{ type: 'vibrationEnabled', enabled: false }]);           // SM_SetVibrator 0x467c0->0x71124
  assert.deepEqual(applyOptionValue(s, 6, 1).intents, [{ type: 'textMode', mode: 'word' }]);                     // 기본/단어, renderer policy
  assert.deepEqual(applyOptionValue(s, 7, 0).intents, []);                                                      // past the table @0x467a4 — EXCLUDED row, NO effect
});

test('domains are enforced fail-closed (OPTION_MAX @0x8d324), and row 7 never changes', () => {
  const s = createRoP2Options();
  assert.throws(() => applyOptionValue(s, 1, 2), /row 1 value 2 outside 0\.\.1/);
  assert.throws(() => applyOptionValue(s, 3, 5), /row 3 value 5 outside 0\.\.4/);
  assert.throws(() => applyOptionValue(s, 8, 0), RangeError);
  assert.throws(() => optionIntents(3, 9), /speed index/);
  assert.equal(optionWidgetKind(0), 'onoff'); // the ONLY reachable mode (IS_SND_VOL_ONOFF_MODE)
  assert.equal(optionWidgetKind(3), 'level');
  assert.equal(optionWidgetKind(6), 'textmode');
  assert.equal(optionWidgetKind(7), 'none');
});

/* ------------------------------------------------------------- cycling ---- */

test('keyLR cycling @0x46970: RIGHT (v+1)%max and LEFT (v+max-1)%max wrap for rows 1..6; row 0 is max(0,1-v) BOTH ways', () => {
  const s = createRoP2Options();
  for (const row of [1, 2, 4, 5, 6]) {
    const max = OPTION_MAX[row];
    for (let v = 0; v < max; v += 1) {
      const start = applyOptionValue(s, row, v).state;
      assert.equal(cycleOption(start, row, 'right').state.values[row], (v + 1) % max, `row ${row} v ${v} right`);
      assert.equal(cycleOption(start, row, 'left').state.values[row], (v + max - 1) % max, `row ${row} v ${v} left`);
    }
  }
  const speed3 = applyOptionValue(s, 3, 0).state;
  assert.equal(cycleOption(speed3, 3, 'right').state.values[3], 1);
  assert.equal(cycleOption(speed3, 3, 'left').state.values[3], 4); // (0+5-1)%5
  // Row 0 SOUND: 0<->1 toggle in BOTH directions (0x469c0-0x469c8), never reaches 2..5:
  let v0 = applyOptionValue(s, 0, 0).state;
  v0 = cycleOption(v0, 0, 'right').state; assert.equal(v0.values[0], 1);
  v0 = cycleOption(v0, 0, 'right').state; assert.equal(v0.values[0], 0);
  v0 = cycleOption(v0, 0, 'left').state; assert.equal(v0.values[0], 1);
  assert.throws(() => cycleOption(s, 7, 'right'), /row 7 never cycles/); // _iOptionMaxSel[7]=0 — EXCLUDED network row
  assert.throws(() => cycleOption(s, 2, 'up'), /direction/);
});

test('keyLR feedback on the NEW value: row 0 always SM_PlayMenu; rows 1/2 only when new == 1; row 5 vibrates 500 ms (0x469e4/0x46a58/0x46b3c mov r0,#0x1f4)', () => {
  const s = createRoP2Options();
  assert.deepEqual(cycleOption(s, 0, 'right').feedback, [{ type: 'menuSfx' }]);
  assert.deepEqual(cycleOption(s, 0, 'left').feedback, [{ type: 'menuSfx' }]); // even landing on 0
  const bgm0 = applyOptionValue(s, 1, 0).state;
  assert.deepEqual(cycleOption(bgm0, 1, 'right').feedback, [{ type: 'menuSfx' }]);   // lands on 1
  assert.deepEqual(cycleOption(s, 1, 'right').feedback, []);                          // 1 -> 0: silent
  const sfx0 = applyOptionValue(s, 2, 0).state;
  assert.deepEqual(cycleOption(sfx0, 2, 'left').feedback, [{ type: 'menuSfx' }]);     // LEFT also lands on 1 via wrap
  const on0 = applyOptionValue(s, 5, 0).state;
  assert.deepEqual(cycleOption(on0, 5, 'right').feedback, [{ type: 'vibrate', ms: VIBRATE_PULSE_MS }]);
  assert.equal(VIBRATE_PULSE_MS, 500);
  assert.deepEqual(cycleOption(s, 3, 'right').feedback, []);   // speed: no menu SFX, no pulse
  assert.deepEqual(cycleOption(s, 4, 'right').feedback, []);
  assert.deepEqual(cycleOption(s, 6, 'right').feedback, []);
});

/* ---------------------------------------------------------- persistence -- */

test('THE 12-byte "sob" record reuses the COMMITTED saves.js codec — options[0..6] bytes 0..6, _switchEnd LE bytes 7..10, consent byte 11 = 0', () => {
  assert.equal(OPTION_SAVE_BYTES, 12); // MX_sdSaveData("sob",buf,0xc) @0x46704
  const s = createRoP2Options([1, 0, 1, 3, 0, 1, 1, 0]);
  const bytes = encodeSob(s, [0x11, 0x22, 0x33, 0x44]);
  assert.equal(bytes.length, 12);
  assert.deepEqual(Array.from(bytes.slice(0, 7)), [1, 0, 1, 3, 0, 1, 1]); // OptMenu_saveFile @0x466b0 loop cmp r3,#7
  assert.deepEqual(Array.from(bytes.slice(7, 11)), [0x11, 0x22, 0x33, 0x44]); // @0x466cc memcpy _switchEnd,4
  assert.equal(bytes[11], 0); // _iDidAgreeSmsCnt @0x466ec — EXCLUDED consent: ALWAYS 0
  // The codec is the SINGLE layout source — options.js must round-trip through it unchanged:
  assert.deepEqual(decodeOptionSave(encodeOptionSave(toSobProfile(s, [1, 2, 3, 4]))).options, [1, 0, 1, 3, 0, 1, 1]);
  const back = decodeSob(bytes);
  assert.deepEqual(back.options, [1, 0, 1, 3, 0, 1, 1]);
  assert.deepEqual(back.endings, [0x11, 0x22, 0x33, 0x44]);
  assert.equal(back.smsAgreeCount, 0);
});

test('loadRoP2Options applies rows 0..6 through setValue on every path (OptMenu_ReadFile @0x4691c loop cmp r6,#7) and round-trips the state', () => {
  const s = createRoP2Options([0, 1, 0, 2, 1, 0, 1, 0]);
  const bytes = encodeSob(s, [9, 8, 7, 6]);
  const loaded = loadRoP2Options(bytes);
  assert.equal(loaded.defaulted, false);
  assert.deepEqual([...loaded.state.values], [0, 1, 0, 2, 1, 0, 1, 0]); // row 7 NEVER read from the file
  assert.deepEqual(loaded.endings, [9, 8, 7, 6]);
  const types = loaded.intents.map((i) => i.type);
  assert.deepEqual(types, ['masterVolume', 'bgmEnabled', 'sfxEnabled', 'frameRate', 'mapEffectsEnabled', 'vibrationEnabled', 'textMode']);
  assert.equal(loaded.intents.length, 7); // indices 0..6, one apply each — byte 7 of the array is RAM-only
  assert.deepEqual(loaded.intents[3], { type: 'frameRate', fps: 13, periodMs: 76 }); // speed index 2
});

test('absent / corrupt / out-of-domain records fall back to the FIRST-RUN defaults + reset ending bits (0x468f0 blt -> setFirst @0x4681c), and STILL emit the 7 apply intents', () => {
  for (const bad of [null, undefined, Uint8Array.from([1, 2, 3]), Uint8Array.from([1, 1, 1, 9, 0, 1, 0, 0, 0, 0, 0, 0]), 'sob']) {
    const loaded = loadRoP2Options(bad);
    assert.equal(loaded.defaulted, true, `fallback for ${String(bad)}`);
    assert.deepEqual([...loaded.state.values], [...OPTION_DEFAULTS]);
    assert.deepEqual(loaded.endings, [0, 0, 0, 0]); // GameData_InitEndSwitch half of setFirst
    assert.equal(loaded.intents.length, 7);
  }
});

test('ifChangeThenSave @0x46724: writes NOTHING while the 8 RAM bytes equal the synch @0x45a38 copy, writes ONE record on any diff', () => {
  const s0 = createRoP2Options();
  const opened = synchOptions(s0); // OptMenu_synch runs at menu OPEN
  assert.deepEqual(ifChangeThenSave(opened, [0, 0, 0, 0]), { changed: false, bytes: null }); // clean close writes nothing
  const dirty = applyOptionValue(opened, 3, 0).state; // change DURING the session (before stays armed — applyOptionValue carries it)
  const r = ifChangeThenSave(dirty, [0, 0, 0, 0]);
  assert.equal(r.changed, true);
  assert.equal(r.bytes.length, 12);
  assert.equal(r.bytes[3], 0);
  // re-synch = the record landed; the same state is clean again:
  assert.deepEqual(ifChangeThenSave(synchOptions(dirty), [0, 0, 0, 0]), { changed: false, bytes: null });
  assert.throws(() => ifChangeThenSave(s0, [0, 0, 0, 0]), /synchOptions/); // _iOptBefSel must be armed first
});

test('POLICY: the options module is pure and never reaches the EXCLUDED network/SMS/cash surfaces outside comments', () => {
  const s = createRoP2Options();
  assert.deepEqual(optionIntents(7, 0), []); // 게임데이터관리 -> NetMenu path NOT ported
  assert.equal(toSobProfile(s, [1, 1, 1, 1]).smsAgreeCount, 0); // consent persisted as literal 0
  const src = fs2read('src/game/rop2/options.js');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.equal(/NetMenu|dsp|cash|rank/i.test(code), false);
  // smsAgreeCount is the saves.js codec FIELD NAME (required by OPTION_SAVE_FIELDS), not a consent feature:
  assert.equal(/MX_sdSaveData|localStorage|document\./.test(code), false); // pure — the host owns transport
  assert.throws(() => applyOptionValue(s, 7, 1), /row 7 value 1 outside/); // row 7 cannot even be set
});

function fs2read(rel) {
  return fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
}
