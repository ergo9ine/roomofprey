/** Pack-3 AUDIO FIX proof (D-1..D-6) — headless, pure, no DOM/browser.
 *
 *  Proves the fixed end-to-end behaviour the audit's D-1..D-6 pinned GREEN-wrong
 *  (`.analysis/rop3/audio-faithful.md`, committed e104196):
 *   - D-1: every popup (op 93/99/102) and every acquisition (op 37) emits exactly
 *          ONE `sound` effect and ONE SFX 0 through the drain journal.
 *   - D-2: the options screen silences the BGM on open and replays the LAST
 *          REQUESTED track FROM THE START on close (native @0x53aac / @0x59c00).
 *   - D-3: OptMainMenu_afterSetValue @0x53c64 keyLR ping — row 0 always, rows 1/2
 *          iff the new value lands 1, rows 3..8 silent (row 9 vibrates).
 *   - D-4: op 28 writes only the leave flag — no game-state bgmEnabled; the audio
 *          policy performs the release.
 *   - D-5: the SFX reject path republishes the live count.
 *   - D-6: the adapter noteGesture retry lane the keydown unlock line drives.
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  advanceRoP3Audio,
  initialRoP3AudioState,
  createRoP3AudioAdapter,
  withBgmEnabled,
  withSfxEnabled,
} from '../src/ui/rop3/audio.js';
import { classifyRoP3Effect } from '../src/game/rop3/boot.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

/** Synthetic single-scene session (the rop3-vm.test.js helper shape). */
function syntheticSession(funcs) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: null,
  });
}

/** Run one effect chunk and return the session's effect journal. */
function runChunk(hex) {
  const session = syntheticSession([hex]);
  session.enterMap(0);
  return session;
}

/** Feed a journal through the classifier+drain exactly like src/app.js does,
 *  counting the SFX intents a popup/acquisition would actually play. */
function drainSfxCount(effects) {
  let state = initialRoP3AudioState();
  let sfx = 0;
  for (const effect of effects) {
    const mapped = classifyRoP3Effect(effect);
    if (!mapped || mapped.host !== 'audio') continue;
    const step = advanceRoP3Audio(state, mapped.event);
    state = step.state;
    sfx += step.intents.filter((i) => i.play === 'sfx').length;
  }
  return sfx;
}

/* --------------------------- D-1: popups ---------------------------------- */

const POPUP_CHUNKS = Object.freeze([
  ['op 93 character', '5d0301'], // setSwitchChar id 3 = 1 -> popup type 1
  ['op 99 keyword', '630102'],   // setSwitchKeyword id 1 = 2 -> popup type 2
  ['op 102 profile', '6601'],    // setSwitchProfile id 1 -> popup type 3
]);

test('D-1 journal: op 93/99/102 each emit ONE sound effect -> ONE SFX 0', () => {
  for (const [label, hex] of POPUP_CHUNKS) {
    const session = runChunk(hex);
    const sounds = session.effects.filter((e) => e.type === 'sound');
    const popups = session.effects.filter((e) => e.type === 'popup');
    assert.equal(sounds.length, 1, `${label}: exactly ONE sound effect`);
    assert.deepEqual(sounds[0], { type: 'sound', mapId: 0, a: 0, b: 0 }, `${label}: the SM_PlayEff(0,0) cue`);
    assert.equal(popups.length, 1, `${label}: one popup host surface`);
    assert.equal(session.popup?.type >= 1, true, `${label}: the popup is mounted`);
    assert.equal(drainSfxCount(session.effects), 1, `${label}: exactly ONE SFX 0 through the drain`);
  }
});

test('D-1 journal: op 37 acquisition emits ONE sound (plus host surfaces) -> ONE SFX 0', () => {
  const session = runChunk('2505'); // setItemScript(0x25) item 5
  const sounds = session.effects.filter((e) => e.type === 'sound');
  const acquires = session.effects.filter((e) => e.type === 'acquire');
  const popups = session.effects.filter((e) => e.type === 'popup');
  assert.equal(sounds.length, 1, 'exactly ONE sound effect (native SM_PlayEff(0,0) @0x45a94)');
  assert.equal(acquires.length, 1, 'the acquisition host surface stays');
  assert.equal(popups.length, 1, 'the popup host surface stays');
  assert.equal(drainSfxCount(session.effects), 1, 'exactly ONE SFX 0 (was three: acquire+sound+popup)');
  // popup/acquire are host surfaces only: no audio classification.
  assert.equal(classifyRoP3Effect({ type: 'popup', popupType: 0 }), null);
  assert.equal(classifyRoP3Effect({ type: 'acquire', item: 5 }), null);
});

/* ----------------------- D-2: options round-trip -------------------------- */

function playerLog() {
  const log = [];
  const createPlayer = (src) => ({
    src,
    loop: false,
    volume: 1,
    play() { log.push(['play', src]); return Promise.resolve(); },
    pause() { log.push(['pause', src]); },
  });
  return { log, createPlayer };
}

test('D-2 journal: options open silences, close replays the LOADED latch from the start (SM_getPlayBgIdx @0x8a0dc)', () => {
  // Decision layer: open -> stop, loaded latch survives; close -> replay.
  const opened = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  const silent = advanceRoP3Audio(opened.state, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(silent.intents, [{ stop: 'bgm' }], 'open: releaseBgm (Stop+Free @0x8a420/@0x8a438)');
  assert.equal(silent.state.playingBgmIdx, null);
  assert.equal(silent.state.requestedBgmIdx, 5, '_iBgmIdx survives (it is not the restore source)');
  assert.equal(silent.state.clipLoaded, false, 'the clip is freed (SM_CheckReloadBg will reload)');
  const restored = advanceRoP3Audio(silent.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(restored.intents, [{ play: 'bgm', id: 5, loop: 1 }], 'close: reload + SM_PlayBg(1) from the START');

  // Executor: two distinct BGM plays (start-of-track), old element released.
  const { log, createPlayer } = playerLog();
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(adapter.status().bgmId, 5);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().bgmId, null, 'open: the element is released');
  assert.equal(adapter.status().policy.playingBgmIdx, null);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(adapter.status().bgmId, 5, 'close: the same track plays again');
  const plays = log.filter(([op]) => op === 'play').length;
  assert.equal(plays, 2, 'two plays: initial open + restore from the start (never a resume)');
});

test('[P3-C49/AUD-02] after op91(255) the options close restarts the stale loaded track; _iBgmIdx stays -1', () => {
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'opcode', opcode: 91, operand: 0 }).state; // plays 0
  s = advanceRoP3Audio(s, { type: 'opcode', opcode: 91, operand: 0xff }).state; // release; requested -1, loaded 0
  const open = advanceRoP3Audio(s, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(open.intents, []); // already silent
  const close = advanceRoP3Audio(open.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(close.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(close.state.requestedBgmIdx, -1, '_iBgmIdx is never written on the restore path');
  const reassert = advanceRoP3Audio(close.state, { type: 'bgmReassert' }); // onMsgMapEvent reads _iBgmIdx
  assert.deepEqual(reassert.intents, [{ stop: 'bgm' }]);
  assert.deepEqual(
    advanceRoP3Audio(withBgmEnabled(open.state, false), { type: 'menu', menu: 'options', phase: 'close' }).intents,
    [],
    '_isOnOffBg == 0 gates LoadBGMSound and PlayBgmSound',
  );
});

/* ------------------------- D-3: keyLR ping -------------------------------- */

test('D-3 journal: OptMainMenu_afterSetValue @0x53c64 ping counts on rows 0/1/2', () => {
  const run = (event, state = initialRoP3AudioState()) => advanceRoP3Audio(state, event);
  // row 0 (volume): ALWAYS SFX 0
  assert.deepEqual(run({ type: 'options', row: 0, value: 3 }).intents, [{ play: 'sfx', id: 0 }]);
  // rows 1/2: SFX 0 iff the new value lands 1
  assert.deepEqual(run({ type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 2, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 1, value: 0 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 2, value: 0 }).intents, []);
  // rows 3..8 silent, row 9 vibrates (no audio)
  assert.deepEqual(run({ type: 'options', row: 3, value: 2 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 4, value: 1 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 9, value: 1 }).intents, []);
  // P3-C48 correction: there is NO row-2 SFX gate in the original — the
  // _isOnOffEff cell (SM_SetPlayEff @0x8a0bc, slot 0xa6ae8) has zero code
  // readers guest-wide, and SM_PlayMenu @0x8a4ac -> PlayEffSound @0x8a4a0 ->
  // PlayLoadedEffect @0x8a43c never reads it (the @0x8a4d8 ldrb/cmp gate is
  // BGM-only: PlayBgmSound reads _isOnOffBg, slot 0xa73c0). An issued ping
  // always sounds, even with the row-2 cell OFF.
  assert.deepEqual(run({ type: 'options', row: 0, value: 3 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 1, value: 1 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 2, value: 1 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
});

/* -------------------- D-4: op 28 leaves the gate alone -------------------- */

test('D-4 journal: op 28 sets only the leave flag and releases; no game-state bgmEnabled', () => {
  const session = syntheticSession(['1c']); // op 28, zero operands
  const before = session.game.bgmEnabled; // base-state value, pre-op28
  session.enterMap(0);
  assert.equal(session.game.leaveToScene, 1, 'interp[0x502] = 1');
  assert.equal(session.game.bgmEnabled, before, 'op 28 never writes g.bgmEnabled');
  assert.equal(session.effects.some((e) => e.type === 'bgmStop'), true, 'the bgmStop host effect is emitted');
  // The audio policy owns the release.
  const playing = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 3 });
  const stop = advanceRoP3Audio(playing.state, { type: 'opcode', opcode: 28 });
  assert.deepEqual(stop.intents, [{ stop: 'bgm' }]);
  assert.equal(stop.state.requestedBgmIdx, 3, 'the loaded index latch survives (native @0x8a410)');
});

/* -------------------- D-5: reject republishes count ----------------------- */

test('D-5 journal: a rejected SFX play republishes the live count', async () => {
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (k, v) => { published[k] = v; },
    createPlayer: (src) => ({
      src,
      loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().sfxLive, 0, 'the rejected element left the live set');
  assert.equal(published.rop3AudioSfx, '0', 'the published count is republished (never stale 1)');
});

/* -------------------- D-6: gesture retry lane ----------------------------- */

test('D-6: the noteGesture lane retries a blocked BGM (the keydown unlock drives it)', async () => {
  const adapter = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src,
      loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().blocked, 1);
  assert.equal(adapter.noteGesture(), true, 'a gesture replays the blocked BGM');
});