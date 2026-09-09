/** Pack-3 VOLUME PATH BUILT — proof unit for the fix (owns this file only).
 *
 * The native facts this mirrors (words pinned in
 * tests/rop3-volume-saveui-faithful.test.js, never re-litigated here):
 *   - level cell init 5 (`mov r1,#5 @0x53d70` -> setValue row 0; the alt
 *     @0x53e00 arm pins 1 behind an unresolved phone-only gate — the port
 *     took the #5 path: no on/off-volume mode browser-side, 5*20 = 100 full).
 *   - EVERY play scales level*20 (`@0x8a2e0`/`@0x8a2e4` -> `@0x94158`), ONE
 *     level shared by BGM and SFX (BGM thunk @0x8a564 falls into the SFX
 *     tail), plus the SM_SetVolume live-apply twin `@0x8a2a4`.
 *   - options chain: row 0 -> OptMainMenu_setValue @0x53cb4 -> SM_SetVolume
 *     @0x8a27c (strb @0x8a298 + live apply); rows 1/2 on/off gates
 *     (@0x8a09c/@0x8a0bc); rows 3..9 the DEFAULT arm @0x53d40.
 * Pack 2's shape is mirrored (policy cell + applyVolume on every play), its
 * NUMBERS are NOT: pack 3's level domain is 0..5 (x20 -> 0..100), not 0x28.
 *
 * Port landing: src/ui/rop3/audio.js (volumeLevel cell, options event,
 * per-play applyVolume, @0x8a2a4 twin in handle(), handleOptionRow) +
 * src/ui/rop3/options3.js (act->row decode, tap cycle, sob lane persistence
 * through the saves seam — `roomofprey3.profile` options[0..2]).
 * app.js itself is NOT edited (sibling ownership): the leaf mount is the
 * reported one-liner in src/app.js rop3LeafTap — see the analysis note.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRoP3AudioAdapter,
  initialRoP3AudioState,
  advanceRoP3Audio,
  validateRoP3AudioState,
  withVolumeLevel,
  applyVolumeOption,
  RoP3AudioError,
  VOLUME_LEVEL_INIT,
  VOLUME_LEVEL_MAX,
} from '../src/ui/rop3/audio.js';
import {
  optRowFromAct,
  optionTapOutcome,
  optionCellsFromLane,
  laneWithOptionCells,
  readOptionsLane,
  writeOptionsLane,
  optionCellsOf,
  OPTION_LANE_DEFAULTS,
} from '../src/ui/rop3/options3.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function probePlayer() {
  const made = [];
  const createPlayer = (src) => {
    const el = {
      src, loop: false, volume: 0.75,
      play() { return Promise.resolve(); },
      pause() {},
    };
    made.push(el);
    return el;
  };
  return { made, createPlayer };
}

function makeAdapter(extraCtx = {}) {
  const { made, createPlayer } = probePlayer();
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (k, v) => { published[k] = String(v); },
    createPlayer,
    ...extraCtx,
  });
  adapter.mount();
  made.length = 0; // S16-15: mount preloads the 33-effect startup bank; per-test plays start after mount
  return { adapter, made, published };
}

/* -------------------------------- level cell + per-play x20 --------------- */

test('level cell inits to 5 (native @0x53d70 path): BGM and SFX plays carry .volume = 1.0', () => {
  const s = initialRoP3AudioState();
  assert.equal(s.volumeLevel, VOLUME_LEVEL_INIT);
  assert.equal(VOLUME_LEVEL_INIT, 5, 'mov r1,#5 @0x53d70 (gate-false init arm; #1 alt path REJECTED — gate unresolvable, phone-only)');
  assert.equal(VOLUME_LEVEL_MAX, 5, 'default 5 is the scale top: 5*20 = 100 = full');
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 5 }); // BGM play
  assert.equal(made[0].volume, 1.0, 'level 5 x20 /100 -> full (the @0x8a2e0/@0x8a2ec per-play applier)');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 }); // SFX play
  assert.equal(made[1].volume, 1.0, 'ONE level shared by BGM and SFX (@0x8a57c tail share)');
});

test('row 0 -> 2: .volume 0.4 on the next play, but active BGM remains at old volume (P3-S16-R2-02)', () => {
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 3 });
  assert.equal(made[0].volume, 1.0);
  const intents = adapter.handle({ type: 'options', row: 0, value: 2 });
  // D-3: OptMainMenu_afterSetValue @0x53c64 row-0 keyLR ping (SM_PlayMenu = SFX 0).
  // The LEVEL still rides no intent (play-time operand).
  assert.deepEqual([...intents], [{ play: 'sfx', id: 0 }], 'row-0 keyLR ping rides the options event; the level does not');
  // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 -> SetEffectVolume @0x8a27c updates
  // _pEffectClip[0] only; playing BGM remains at its previous volume.
  assert.equal(made[0].volume, 1.0, 'SM_SetVolume does NOT live-apply to active BGM (effects only, P3-S16-R2-02)');
  assert.equal(made[1].volume, 0.4, 'the row-0 ping SFX carries the freshly stored level');
  adapter.handle({ type: 'map', music: 4 });
  assert.equal(made[2].volume, 0.4, '2*20/100 on the next BGM play');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 2 });
  assert.equal(made[3].volume, 0.4, 'same level scales the next SFX');
  assert.equal(adapter.status().policy.volumeLevel, 2);
});

/* -------------------------------- options chain rows ---------------------- */

test('options events no longer throw: row 0 stores, rows 1/2 booleanize, row 3+ is the DEFAULT arm', () => {
  const step = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 0, value: 5 });
  assert.equal(step.state.volumeLevel, 5, 'row 0 -> setValue -> SM_SetVolume cell store (@0x8a298)');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 1, value: 7 }).state.bgmEnabled, true, 'row 1 booleanized (@0x53d1c subs/movne)');
  assert.equal(advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 }).state.sfxEnabled, false, 'row 2 stores the write-only cell');
  const before = initialRoP3AudioState();
  const noop = advanceRoP3Audio(before, { type: 'options', row: 3, value: 9 });
  assert.deepEqual({ ...noop.state }, { ...before }, 'rows 3..9: DEFAULT @0x53d40 no-op (state untouched)');
  assert.throws(() => advanceRoP3Audio(before, { type: 'options', row: 10, value: 0 }), /dispatch domain 0..9/, 'cmp r0,#9 @0x53ccc');
  assert.throws(() => withVolumeLevel(before, 6), /outside 0..5/, 'level*20 must not exceed the 0..100 clip domain');
  assert.throws(() => validateRoP3AudioState({ ...before, volumeLevel: 'x' }), RoP3AudioError);
  assert.throws(() => applyVolumeOption(before, 0, 9), RoP3AudioError);
});

test('row 1 gates BGM PLAY; row 2 is a write-only cell (P3-C48: SFX-off never silences)', () => {
  const { adapter, made, published } = makeAdapter();
  adapter.handle({ type: 'options', row: 1, value: 0 });
  assert.deepEqual([...adapter.handle({ type: 'map', music: 6 })], [], 'BGM gate: request produces no play');
  assert.equal(made.length, 0);
  // P3-C48 correction: the _isOnOffEff cell (SM_SetPlayEff @0x8a0bc, slot
  // 0xa6ae8) has zero code readers guest-wide — PlayLoadedEffect @0x8a43c has
  // no gate read, and the @0x8a4d8 ldrb/cmp gate sits inside PlayBgmSound
  // @0x8a4bc reading _isOnOffBg (slot 0xa73c0). With EFFECT OFF the original
  // still sounds every SFX.
  adapter.handle({ type: 'options', row: 2, value: 0 });
  assert.deepEqual([...adapter.handle({ type: 'opcode', opcode: 92, operand: 3 })], [{ play: 'sfx', id: 3 }], 'op92 sounds with EFFECT OFF');
  assert.deepEqual([...adapter.handle({ type: 'cue', cue: 'itemAcquired' })], [{ play: 'sfx', id: 0 }], 'host cues sound too');
  assert.deepEqual([...adapter.handle({ type: 'minigame', phase: 'pop' })], [{ play: 'sfx', id: 0 }], 'minigame pop sounds');
  // D-3: row 1 -> 1 while the SFX cell is OFF still pings (SM_PlayMenu @0x8a4ac
  // -> PlayEffSound @0x8a4a0 -> PlayLoadedEffect @0x8a43c: no gate on that path).
  assert.deepEqual([...adapter.handle({ type: 'options', row: 1, value: 1 })], [{ play: 'sfx', id: 0 }]);
  // row 2 -> 1 pings (the tap lands 1, `cmp r3,#1 @0x53ca0`).
  assert.deepEqual([...adapter.handle({ type: 'options', row: 2, value: 1 })], [{ play: 'sfx', id: 0 }]);
  assert.deepEqual([...adapter.handle({ type: 'map', music: 6 })], [{ play: 'bgm', id: 6, loop: 1 }], 'BGM back ON: the play lands');
  assert.deepEqual([...adapter.handle({ type: 'opcode', opcode: 92, operand: 3 })], [{ play: 'sfx', id: 3 }]);
  // made: [0] op92 SFX, [1] cue SFX, [2] pop SFX, [3] row-1 ping, [4] row-2
  // ping, [5] the BGM, [6] the op92 SFX.
  assert.equal(made.length, 7);
  assert.ok(published.rop3AudioState.includes('"volumeLevel":5'), 'cells visible in the published policy');
});

/* -------------------------------- leaf row taps --------------------------- */

test('handleOptionRow: the opt-leaf acts drive the chain (cycle/toggle/DEFAULT/none)', () => {
  const { adapter, made } = makeAdapter();
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(adapter.handleOptionRow(15005), 'row:0:set:0', 'row-0 tap cycles 5 -> 0 (wraps the 0..5 slider)');
  // ORIGINAL-BUG P3-S16-R2-02: active BGM remains at old volume; level change applies to effects and future plays.
  assert.equal(made[0].volume, 1.0, 'active BGM is not muted by row-0 wrap (P3-S16-R2-02)');
  assert.equal(adapter.handleOptionRow(15005), 'row:0:set:1');
  assert.equal(made[0].volume, 1.0, 'active BGM retains original gain');
  assert.equal(adapter.handleOptionRow(15006), 'row:1:toggle:0', 'BGM gate tap');
  assert.equal(adapter.status().policy.bgmEnabled, false);
  assert.equal(adapter.handleOptionRow(15006), 'row:1:toggle:1');
  assert.equal(adapter.handleOptionRow(15007), 'row:2:toggle:0', 'SFX cell tap');
  assert.equal(adapter.handleOptionRow(15008), 'row:3:noop', 'in-game row 3 = the native DEFAULT arm');
  assert.equal(adapter.handleOptionRow(15009), 'none', 'dead act 15009 (no handler natively)');
  assert.equal(adapter.handleOptionRow(15004), 'none', 'cancel act never reaches the rows');
  assert.equal(adapter.handleOptionRow(-1), 'none', 'bank miss');
  assert.equal(optRowFromAct(15001, { inGame: false }), 0, 'out-of-game T_D_MM base decodes too');
  assert.equal(optionTapOutcome(0, 5).value, 0, 'cycle wraps');
});

/* -------------------------------- save/load round-trip -------------------- */

test('the level survives a save/load round-trip through the profile options lane', () => {
  const storage = fakeStorage();
  const session = { saveProfileState: () => ({ version: 1, endings: [0, 0, 0, 0], options: [5, 0, 0, 3, 0] }) };
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  const first = makeAdapter({ session });
  first.adapter.restoreOptionsFromProfile(saves); // boot without envelope -> native cells
  assert.equal(first.adapter.status().policy.volumeLevel, 5);
  first.adapter.handle({ type: 'map', music: 2 });
  assert.equal(first.adapter.handleOptionRow(15005, saves), 'row:0:set:0');
  first.adapter.handleOptionRow(15005, saves); // 0 -> 1
  first.adapter.handleOptionRow(15005, saves); // 1 -> 2
  assert.equal(first.adapter.status().policy.volumeLevel, 2);
  const env = JSON.parse(storage.data['roomofprey3.profile']);
  assert.equal(env.options[0], 2, 'row 0 (사운드) persisted to the pack-3 sob lane');
  assert.equal(env.options[1], 1, 'BGM gate persisted ON');
  assert.deepEqual(env.endings, [0, 0, 0, 0], 'the endings bank rides the write untouched');

  // Fresh boot on the same storage: restored cell drives the FIRST play.
  const saves2 = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  const second = makeAdapter({ session });
  assert.equal(second.adapter.status().policy.volumeLevel, 5, 'mount without the seam keeps the native init');
  assert.equal(second.adapter.restoreOptionsFromProfile(saves2), 2, 'load the persisted lane');
  second.adapter.handle({ type: 'map', music: 3 });
  assert.equal(second.made[0].volume, 0.4, 'level 2 x20 /100 after reload — persisted AND applied');

  // The mount-time seam path too (wrapper exposes the lane via loadAudioOptions).
  const seamCtx = { session: { ...session, loadAudioOptions: () => saves2.loadProfile().options } };
  const third = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => probePlayer().createPlayer('x'), ...seamCtx });
  third.mount();
  assert.equal(third.status().policy.volumeLevel, 2, 'session loadAudioOptions seam restores at mount');
});

test('a foreign default row never ports pack-2 numbers: only via=profile envelopes seed', () => {
  const storage = fakeStorage({
    'roomofprey3.profile': JSON.stringify({
      format: 'roomofprey3-profile-v1', version: 1, options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0],
    }),
  });
  // The seam-less saves default row (via='default') is NOT an adoption source;
  // prove readOptionsLane refuses it and accepts the same values once persisted.
  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), publish: () => {} });
  assert.equal(readOptionsLane(saves), null, 'fresh boot: no envelope -> native factory cells (level 5, NOT 3)');
  const persisted = createRoP3SavesAdapter({ storage, publish: () => {} });
  // This storage row was written foreign-shaped; via=profile makes it valid.
  assert.deepEqual(readOptionsLane(persisted), { volumeLevel: 3, bgmEnabled: true, sfxEnabled: true });
});

test('lane codec: cells round-trip through the 7-row sob mirror, tail preserved', () => {
  assert.equal(OPTION_LANE_DEFAULTS[0], 5, 'pack-3 fresh lane inits row 0 to 5 (NOT pack 2s 3)');
  const lane = laneWithOptionCells([7, 7, 7, 4, 0, 1, 0], { volumeLevel: 2, bgmEnabled: false, sfxEnabled: true });
  assert.deepEqual(lane, [2, 0, 1, 4, 0, 1, 0], 'audio rows 0..2 rewritten, speed/mapFx/vibrate/text pass through');
  assert.deepEqual(optionCellsFromLane(lane), { volumeLevel: 2, bgmEnabled: false, sfxEnabled: true });
  assert.equal(optionCellsFromLane([5, 0, 0, 3, 0]), null, 'the RoP1 5-value passthrough is not a pack-3 lane');
  assert.equal(optionCellsFromLane([9, 1, 1, 4, 0, 1, 0]), null, 'level 9 outside 0..5');
  const cells = optionCellsOf(initialRoP3AudioState());
  assert.deepEqual(cells, { volumeLevel: 5, bgmEnabled: true, sfxEnabled: true });
  const fresh = createRoP3SavesAdapter({
    storage: fakeStorage(), publish: () => {},
    session: { saveProfileState: () => ({ version: 1, endings: [1, 2, 3, 4], options: [5, 0, 0, 3, 0] }) },
  });
  assert.equal(writeOptionsLane(fresh, { saveProfileState: () => ({ endings: [1, 2, 3, 4] }) }, cells), true,
    'first write takes the endings from the session seam (no envelope yet)');
  assert.equal(writeOptionsLane({ loadProfile: null, saveProfile: null }, {}, cells), false,
    'no saves seam -> refuse, never invent');
});
