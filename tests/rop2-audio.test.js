/** GAME-PACK 2 (RoP2) audio-policy tests — pure, headless, fail-closed.
 *
 * Pins `src/game/rop2/audio.js` + `src/resources/rop2/audio-manifest.js`
 * against `.analysis/rop2/spec-port/audio.md` (native addresses cited inline)
 * and drives the reducer through the REAL scripted-audio stream of
 * `ms/SCR_M_38` decoded live from maps.json with the port's own
 * `FUNCTION_WIDTHS_ROP2` geometry (via scenario.js — read-only import).
 * No DOM, no Web Audio: intents are asserted as data, never executed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  AudioPolicyError,
  advanceAudio,
  bgmRecordName,
  foldAudioEvents,
  HOST_CUES,
  BGM_ID_MAX,
  BGM_STOP,
  BGM_RECORD_NAMES,
  BGM_SCENE_DEFAULT,
  BGM_TRACK_COUNT,
  SFX_ID_MAX,
  SFX_RECORD_NAMES,
  SFX_TRACK_COUNT,
  initialAudioState,
  resolveSceneMusic,
  sfxRecordName,
  signed8,
  validateAudioIntent,
  validateAudioState,
  withBgmEnabled,
} from '../src/game/rop2/audio.js';
import {
  AUDIO_ASSETS_ROP2,
  AUDIO_BY_RECORD_NAME_ROP2,
  audioSrc,
  bgmSrc,
  sfxSrc,
} from '../src/resources/rop2/audio-manifest.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { drain, liveHotspotIds, loadWorld, newSession } from './fixtures/rop2-routes/lib.mjs';

const primary = fileURLToPath(new URL('../public/assets2/maps.json', import.meta.url));
const fallback = fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', import.meta.url));
const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));
const manifestFile = fileURLToPath(new URL('../public/assets2/manifest.json', import.meta.url));
const audioDir = fileURLToPath(new URL('../public/assets2/audio', import.meta.url));

function loadCorpus() {
  if (!corpusFile) return null;
  return JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
}

/* ------------------------------------------------------------ tables ----- */

test('rop2 audio tables: id -> record names pinned to the cited native bounds', () => {
  // LoadBGMSound @0x717dc `cmp r5,#0xf` + str@0x86670 'snd/S_BG_%02d.ogg'
  assert.equal(BGM_RECORD_NAMES.length, 16);
  assert.equal(BGM_TRACK_COUNT, 16);
  assert.equal(BGM_RECORD_NAMES[0], 'snd/S_BG_00.ogg');
  assert.equal(BGM_RECORD_NAMES[15], 'snd/S_BG_15.ogg');
  assert.deepEqual(
    [...BGM_RECORD_NAMES],
    Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`),
  );
  // LoadEffectSound @0x716e8 `cmp r8,#0x1c` + str@0x86648 'snd/S_EFF_%02d.ogg'
  assert.equal(SFX_RECORD_NAMES.length, 28);
  assert.equal(SFX_TRACK_COUNT, 28);
  assert.equal(SFX_RECORD_NAMES[0], 'snd/S_EFF_00.ogg');
  assert.equal(SFX_RECORD_NAMES[27], 'snd/S_EFF_27.ogg');
  assert.ok(Object.isFrozen(BGM_RECORD_NAMES) && Object.isFrozen(SFX_RECORD_NAMES));
  // NO RoP1 leading underscore anywhere (registry-miss bug this module prevents).
  assert.ok(BGM_RECORD_NAMES.every((n) => n.startsWith('snd/S_BG_') && !n.startsWith('snd/_')));
  assert.ok(SFX_RECORD_NAMES.every((n) => n.startsWith('snd/S_EFF_')));
  assert.equal(bgmRecordName(8), 'snd/S_BG_08.ogg');
  assert.equal(sfxRecordName(0), 'snd/S_EFF_00.ogg');
  assert.throws(() => bgmRecordName(16), AudioPolicyError);
  assert.throws(() => sfxRecordName(28), AudioPolicyError);
  assert.throws(() => bgmRecordName(-1), AudioPolicyError);
  // Opcode geometry parity with the shared width table (opcode.js, read-only):
  // FUNCTION_WIDTHS_ROP2[0x42]=[0x43]=1, [0x18]=0.
  assert.equal(FUNCTION_WIDTHS_ROP2[0x42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x43], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x18], 0);
  // setPlayBg sentinels @0x3aa58/0x3aa74 and the observed silent header byte.
  assert.equal(BGM_SCENE_DEFAULT, 100);
  assert.equal(initialAudioState().sceneBgmIdx, -1);
  // All five host cues are SFX id 0 (@0x3a960/@0x3b02c/@0x57e40/@0x65c34/@0x71560),
  // NOT RoP1's menu-preview id 4 (src/app.js:3374).
  assert.deepEqual({ ...HOST_CUES }, {
    eventPopup: 0, increaseItem: 0, itemAcquired: 0, minigamePop: 0, optionsLR: 0,
  });
});

test('rop2 audio state seeds match SoundMgr_extern_init @0x710b0 + Map_extern_init @0x5c288', () => {
  const s = initialAudioState();
  assert.equal(s.loadedBgmIdx, 0); // _iBgIdx := 0 @0x710f0
  assert.equal(s.currentBgmClipIdx, -1); // SM_soundMgrInit @0x71760 sets _currentBgmClipIdx = 0xff
  assert.equal(s.currentEffClipIdx, 0); // BSS default; PlayBgmSound stores its loop byte
  assert.equal(s.requestedBgmIdx, -1); // _iBgmIdx init -1
  assert.equal(s.sceneBgmIdx, -1); // _iSceneBgmIdx init -1
  assert.equal(s.playingBgmIdx, null); // _bBgmPlaying == 0
  assert.equal(s.bgmEnabled, true); // _isOnOffBg := 1 @0x71110
  assert.ok(Object.isFrozen(s));
  assert.throws(() => validateAudioState({ ...s, loadedBgmIdx: 99 }), AudioPolicyError);
  assert.throws(() => validateAudioState({ ...s, playingBgmIdx: 27 }), AudioPolicyError);
});

test('rop2 S16-03: SM_soundMgrInit @0x7170c / CheckAndPlayBGM @0x7189c watchdog stays silent during startup notices', () => {
  const s = initialAudioState();
  assert.equal(s.currentBgmClipIdx, -1);
  const r1 = advanceAudio(s, { type: 'bgmCheck' });
  assert.deepEqual(r1.intents, []);
  assert.equal(r1.state.bgmClipLoaded, false);
  const r2 = advanceAudio(r1.state, { type: 'bgmCheck' });
  assert.deepEqual(r2.intents, []);
  assert.equal(r2.state.playingBgmIdx, null);
});

/* ------------------------------------------- scene-music resolution ------ */

test('rop2 resolveSceneMusic: header byte 4 (Map_eventSceneInfo @0x5dea4), 255 = silent', () => {
  assert.deepEqual(resolveSceneMusic(255), { signedIdx: -1, trackId: null });
  assert.deepEqual(resolveSceneMusic(5), { signedIdx: 5, trackId: 5 });
  assert.deepEqual(resolveSceneMusic(0), { signedIdx: 0, trackId: 0 });
  assert.equal(resolveSceneMusic(128).signedIdx, -128); // any byte >127 signs negative = silent
  assert.equal(resolveSceneMusic(20).trackId, null); // not a track; setPlayBg replays stale loaded
  assert.throws(() => resolveSceneMusic(256), AudioPolicyError);
  assert.throws(() => resolveSceneMusic('2'), AudioPolicyError);
  assert.throws(() => signed8(256), AudioPolicyError);

  const json = loadCorpus();
  if (!json) return;
  // Cited histogram (spec §Scene-header music distribution): 156 banks.
  const hist = {};
  for (const sc of json.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.equal(json.scenes.length, 156);
  assert.deepEqual(hist, { 0: 1, 1: 17, 2: 16, 3: 14, 4: 15, 5: 22, 6: 16, 8: 13, 9: 1, 11: 7, 255: 34 });
  // Every non-silent scene default resolves to a real served track.
  for (const value of Object.keys(hist).map(Number)) {
    if (value === 255) continue;
    const { trackId } = resolveSceneMusic(value);
    assert.ok(trackId !== null && trackId <= BGM_ID_MAX);
    assert.ok(bgmSrc(trackId).startsWith('/assets2/audio/'));
  }
});

/* ------------------------------------------------- served-asset cover ---- */

test('rop2 audio manifest: 44 entries match public/assets2/manifest.json and every file exists on disk', () => {
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  assert.equal(manifest.audio.length, 44);
  assert.equal(AUDIO_ASSETS_ROP2.bgm.length, 16);
  assert.equal(AUDIO_ASSETS_ROP2.sfx.length, 28);
  const missing = [];
  for (const entry of manifest.audio) {
    const rec = AUDIO_BY_RECORD_NAME_ROP2[entry.name];
    assert.ok(rec, `embedded table lost ${entry.name}`);
    assert.equal(rec.src, entry.src);
    assert.equal(rec.sha256, entry.sha256);
    assert.equal(rec.size, entry.size);
    assert.equal(rec.recordIndex, entry.recordIndex);
    assert.ok(fs.existsSync(`${audioDir}/${rec.file}`), `served file missing: ${rec.file}`);
  }
  // recordIndex contiguity: BGM 811..826, SFX 827..854.
  AUDIO_ASSETS_ROP2.bgm.forEach((r, i) => assert.equal(r.recordIndex, 811 + i));
  AUDIO_ASSETS_ROP2.sfx.forEach((r, i) => assert.equal(r.recordIndex, 827 + i));
  // No id references a missing file; unknown ids throw instead of going quiet.
  assert.deepEqual(missing, []);
  assert.throws(() => audioSrc('bgm', 16), RangeError);
  assert.throws(() => audioSrc('sfx', 28), RangeError);
  assert.throws(() => audioSrc('vox', 0), RangeError);
  assert.equal(bgmSrc(0), '/assets2/audio/b547cbbe.ogg'); // title theme, 812602 B
  assert.equal(sfxSrc(0), '/assets2/audio/05689226.ogg'); // the five host cues' SFX 0
});

/* ------------------------------------------------ reducer internals ------ */

const S = (intents) => intents.map((i) => ({ ...i })); // plain expected form

test('rop2 reducer coalescing: same track already playing / loaded never restarts', () => {
  // cross-room continuity: three rooms sharing music id 5 => ONE play (SM_CheckReloadBg @0x71184)
  let r = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'map', music: 5 },
    { type: 'map', music: 5 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));

  // release retains _iBgIdx: op66 -1 then the SAME id again stays SILENT (spec Step 5)
  r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 }, // -1
    { type: 'opcode', opcode: 0x42, operand: 8 },
  ]);
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 8, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(r.state.loadedBgmIdx, 8); // StopBgmSound mvn's _currentBgmClipIdx, NOT _iBgIdx @0xa3b11
  assert.equal(r.state.playingBgmIdx, null);

  // ...but a DIFFERENT id after the stop plays again
  r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 },
    { type: 'opcode', opcode: 0x42, operand: 4 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 8, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 4, loop: 1 }]));

  // Title to menu transition: MenuFrame_OnMsgOpen @0x63bb8 loads a new clip for
  // track 0 via SM_loadBgSoundClip(0) (@0x7187c -> LoadBGMSound @0x717a0) without
  // stopping an already-audible player, and clears MainFrame+0x58 @0x63bd0;
  // MenuFrame_Render @0x63fac calls SM_PlayBg(1), releasing the old handle and
  // starting the new handle from offset 0 (DEX AudioBridge.playMusic @0x3bc0e-0x3bc3c).
  r = foldAudioEvents([
    { type: 'title', phase: 'enter' },
    { type: 'menu', menu: 'main', phase: 'open' },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 0, loop: 1 }]));
  r = foldAudioEvents([
    { type: 'menu', menu: 'main', phase: 'render' },
    { type: 'menu', menu: 'main', phase: 'render' },
  ], r.state);
  assert.deepEqual(r.intents, S([{ stop: 'bgm' }, { play: 'bgm', id: 0, loop: 1 }]));

  // SFX never coalesce: SM_PlayEff fires per call (independent _pEffectClip handles)
  r = foldAudioEvents([
    { type: 'opcode', opcode: 0x43, operand: 8 },
    { type: 'opcode', opcode: 0x43, operand: 8 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'sfx', id: 8 }, { play: 'sfx', id: 8 }]));

  // op66 sentinel 100 restores the SCENE default (@0x3aa88 ldrsb _iSceneBgmIdx @0x3aa98)
  r = foldAudioEvents([
    { type: 'map', music: 3 },
    { type: 'opcode', opcode: 0x42, operand: 4 },
    { type: 'opcode', opcode: 0x42, operand: 100 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 3, loop: 1 }, { play: 'bgm', id: 4, loop: 1 }, { play: 'bgm', id: 3, loop: 1 }]));
  assert.equal(r.state.requestedBgmIdx, 3);
});

test('rop2 reducer edge paths: stale replay, scene default 255, BGM gate, options round-trip', () => {
  // idx 16..127 (LoadBGMSound @0x717dc rejects): SM_PlayBg still passes stale
  // _iBgIdx, but after op 0x42 -1 the freed _pBgmClip makes that call silent.
  let r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 }, // stop
    { type: 'opcode', opcode: 0x42, operand: 101 }, // invalid track request
  ]);
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 8, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(r.state.loadedBgmIdx, 8);
  assert.equal(r.state.currentBgmClipIdx, 8, 'NULL PlayBgmSound still stores stale _iBgIdx @0x715ec');
  assert.equal(r.state.bgmPlaybackArmed, true, 'NULL PlayBgmSound still sets _bBgmPlaying @0x715e0');
  assert.equal(r.state.requestedBgmIdx, 101); // _iBgmIdx still stores the raw request @0x3aa70

  // scene music 255 => enter silent (release); from silence a repeated request stays silent
  r = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'map', music: 255 },
    { type: 'map', music: 255 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }]));

  // _isOnOffBg gate (@0x717d0/@0x71588): requests record _iBgmIdx but neither play nor load
  const base = withBgmEnabled(initialAudioState(), false);
  r = foldAudioEvents([{ type: 'map', music: 5 }], base);
  assert.deepEqual(r.intents, []);
  assert.equal(r.state.requestedBgmIdx, 5);
  assert.equal(r.state.sceneBgmIdx, 5);
  assert.equal(r.state.loadedBgmIdx, 0); // LoadBGMSound early-return leaves _iBgIdx stale
  // flip the option back on + native re-assert (@0x3fe3c) replays the requested track
  r = foldAudioEvents(
    [{ type: 'bgmReassert' }],
    withBgmEnabled(r.state, true),
  );
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));

  // Direct options close schedules first-draw. Process checks before replay,
  // timerCB reloads the NULL clip, then the following Process plays.
  r = foldAudioEvents([
    { type: 'map', music: 9 },
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
  ]);
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 9, loop: 1 },
    { stop: 'bgm' },
    { play: 'bgm', id: 9, loop: 1 },
  ]));
  assert.equal(r.state.optionsRealBgIdx, 9); // tab-away/close do not clear the latch written at OptMenu_OnMsgOpen @0x46dc0

  // minigames and gameover change NOTHING (MiniGame_Render @0x6864c; zero GameOver SM_* calls)
  r = foldAudioEvents([
    { type: 'map', music: 2 },
    { type: 'minigame', phase: 'enter' },
    { type: 'minigame', phase: 'exit' },
    { type: 'gameover' },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 2, loop: 1 }]));
  assert.equal(r.state.playingBgmIdx, 2);
});

/* ------------------------------------- REAL scene 38 audio sequence ------ */

/** Audio opcodes of ms/SCR_M_38 in (chunk, function-index) order — decoded
 *  live with the port's own widths so a width regression breaks this test.
 *  Scene header music byte = 5 (Map_eventSceneInfo @0x5dea4). */
const SCENE_38 = 38;
const SCENE_38_PINNED = [
  [2, 0, 0x43, 27], [3, 1, 0x43, 27], [3, 6, 0x42, -1], [3, 8, 0x43, 20],
  [3, 12, 0x42, 4], [3, 23, 0x42, 100], [3, 27, 0x42, 8], [11, 2, 0x43, 5],
  [11, 5, 0x43, 5], [12, 0, 0x42, 8], [14, 14, 0x42, -1], [14, 15, 0x43, 25],
  [14, 17, 0x42, 4], [14, 24, 0x43, 14], [14, 27, 0x43, 22], [14, 31, 0x43, 2],
  [14, 40, 0x18, null], [16, 1, 0x42, 4], [16, 46, 0x42, 8], [17, 5, 0x43, 22],
  [17, 11, 0x43, 8], [17, 17, 0x43, 1], [17, 24, 0x18, null],
];

function scene38AudioOps() {
  const json = loadCorpus();
  if (!json) return null;
  const scene = json.scenes[SCENE_38];
  const out = [];
  scene.functions.chunks.forEach((ch) => {
    decodeRoP2Function(ch.hex, { mapId: SCENE_38, chunkId: ch.id }).forEach((fn, k) => {
      if (fn.opcode === 0x42 || fn.opcode === 0x43) out.push([ch.id, k, fn.opcode, signed8(fn.operands[0]), fn.operands[0]]);
      else if (fn.opcode === 0x18) out.push([ch.id, k, 0x18, null, null]);
    });
  });
  return { out, music: scene.header.music };
}

test('rop2 reducer vs real scripted stream: ms/SCR_M_38 enter -> events -> minigame -> menu -> gameover', (t) => {
  const corpus = scene38AudioOps();
  if (!corpus) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(corpus.music, 5);
  // pinned (chunk, fnIndex, op, signedOperand) must match the live decode
  assert.deepEqual(
    corpus.out.map(([chunkId, k, op, v]) => [chunkId, k, op, v]),
    SCENE_38_PINNED,
  );

  const sfx = (id) => ({ play: 'sfx', id });
  const bgm = (id) => ({ play: 'bgm', id, loop: 1 });
  const stop = { stop: 'bgm' };

  // Expected intents per event, hand-derived from the cited rules.
  const steps = [
    [{ type: 'title', phase: 'enter' }, [bgm(0)]], // Title_SetElementFunc @0x38500 + Render @0x387dc
    [{ type: 'title', phase: 'exit' }, [stop]], // Title_KeyPressed @0x3860c SM_ReleaseBgSnd
    [{ type: 'map', music: corpus.music }, [bgm(5)]], // Map_eventSceneInfo @0x5dec4
    // chunk 2/3: SFX 27 twice, stop, SFX 20, 4, scene-default 100→5, 8
    [{ type: 'opcode', opcode: 0x43, operand: 27 }, [sfx(27)]],
    [{ type: 'opcode', opcode: 0x43, operand: 27 }, [sfx(27)]],
    [{ type: 'opcode', opcode: 0x42, operand: 255 }, [stop]], // -1
    [{ type: 'opcode', opcode: 0x43, operand: 20 }, [sfx(20)]],
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, [bgm(4)]],
    [{ type: 'opcode', opcode: 0x42, operand: 100 }, [bgm(5)]], // sentinel → scene 5
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, [bgm(8)]],
    // chunk 11: same SFX twice
    [{ type: 'opcode', opcode: 0x43, operand: 5 }, [sfx(5)]],
    [{ type: 'opcode', opcode: 0x43, operand: 5 }, [sfx(5)]],
    // chunk 12: op66 8 AGAIN → SM_CheckReloadBg == 0 → ZERO intents (no restart)
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, []],
    // chunk 14
    [{ type: 'opcode', opcode: 0x42, operand: 255 }, [stop]], // -1
    [{ type: 'opcode', opcode: 0x43, operand: 25 }, [sfx(25)]],
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, [bgm(4)]],
    [{ type: 'opcode', opcode: 0x43, operand: 14 }, [sfx(14)]],
    [{ type: 'opcode', opcode: 0x43, operand: 22 }, [sfx(22)]],
    [{ type: 'opcode', opcode: 0x43, operand: 2 }, [sfx(2)]],
    [{ type: 'opcode', opcode: 0x18 }, [stop]], // release; _iBgIdx(4) survives
    // chunk 16: op66 4 — the retained-id QUIRK: native stays silent, so must we
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, []],
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, [bgm(8)]],
    // chunk 17
    [{ type: 'opcode', opcode: 0x43, operand: 22 }, [sfx(22)]],
    [{ type: 'opcode', opcode: 0x43, operand: 8 }, [sfx(8)]],
    [{ type: 'opcode', opcode: 0x43, operand: 1 }, [sfx(1)]],
    [{ type: 'opcode', opcode: 0x18 }, [stop]],
    // post-entry re-assert of _iBgmIdx(8) (@0x3fe3c) after the final release: silent
    [{ type: 'bgmReassert' }, []],
    // minigame: music-relevant enter/exit are policy NO-OPs; pop is SFX 0 (@0x65c28)
    [{ type: 'minigame', phase: 'enter' }, []],
    [{ type: 'minigame', phase: 'pop' }, [sfx(0)]],
    [{ type: 'minigame', phase: 'exit' }, []],
    [{ type: 'cue', cue: 'itemAcquired' }, [sfx(0)]], // ItemMenu_setNotifyItem @0x57e40
    // main menu loads clip 0 on open (@0x63bb8) and starts playback on Render (@0x63fac)
    [{ type: 'menu', menu: 'main', phase: 'open' }, []],
    [{ type: 'menu', menu: 'main', phase: 'render' }, [bgm(0)]],
    // Options close schedules first-draw; the first Process arms the NULL
    // handle, timerCB reloads it, and the next Process plays the new handle.
    [{ type: 'menu', menu: 'options', phase: 'open' }, [stop]],
    [{ type: 'menu', menu: 'options', phase: 'close' }, []],
    [{ type: 'gameFrameSetElement' }, []],
    [{ type: 'gameFrameProcess' }, []],
    [{ type: 'bgmCheck' }, []],
    [{ type: 'gameFrameProcess' }, [bgm(0)]],
    [{ type: 'bgmCheck' }, []],
    [{ type: 'menu', menu: 'main', phase: 'close' }, []],
    // gameover: NO audio call exists natively — the script already set the mood
    [{ type: 'gameover' }, []],
  ];

  // every audio op of the real chunk stream must appear exactly once, in order
  const opcodeEvents = steps.filter(([e]) => e.type === 'opcode').length;
  assert.equal(opcodeEvents, corpus.out.length);

  let state = initialAudioState();
  const all = [];
  for (const [event, expected] of steps) {
    const snapshot = JSON.stringify(state);
    const r = advanceAudio(state, event);
    assert.deepEqual(r.intents, S(expected), `event ${JSON.stringify(event)}`);
    assert.equal(JSON.stringify(state), snapshot, `advanceAudio mutated its input at ${JSON.stringify(event)}`);
    state = r.state;
    all.push(...r.intents);
  }
  assert.deepEqual(foldAudioEvents(steps.map(([e]) => e), initialAudioState()).intents, all);
  assert.equal(all.length, 29);
  // final policy state: _iRealBg stays latched until the next OptMenu_OnMsgOpen
  assert.equal(state.playingBgmIdx, 0);
  assert.equal(state.loadedBgmIdx, 0);
  assert.equal(state.sceneBgmIdx, 5);
  assert.equal(state.requestedBgmIdx, 8);
  assert.equal(state.optionsRealBgIdx, 0);
});

/* ------------------------------------------------- fail-closed proof ----- */

test('rop2 audio validator rejects unknown ids loudly instead of going quiet', () => {
  const st = initialAudioState();
  // op 0x43 outside the 28-entry _pEffectClip (@0x9c314, cmp #0x1c @0x716e8)
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 28 }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 255 }), AudioPolicyError); // -1
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 152 }), AudioPolicyError); // -104
  // op 0x42 operand must be a byte; op 0x18 takes NONE (FUNCTION_WIDTHS_ROP2[24]=0)
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x42, operand: 300 }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x42 }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x18, operand: 0 }), AudioPolicyError);
  // this module owns 0x42/0x43/0x18 only — 5/28 belong to flashlight/timer specs
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 5, operand: 1 }), AudioPolicyError);
  // unknown events / malformed payloads throw too
  assert.throws(() => advanceAudio(st, { type: 'vibes' }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, { type: 'minigame', phase: 'spin' }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, { type: 'cue', cue: 'rop1MenuPreview' }), AudioPolicyError);
  assert.throws(() => advanceAudio(st, null), AudioPolicyError);
  assert.throws(() => advanceAudio({ ...st, loadedBgmIdx: 42 }, { type: 'gameover' }), AudioPolicyError);

  // validateAudioIntent: the shapes the host is allowed to see, everything else throws
  assert.throws(() => validateAudioIntent({ play: 'sfx', id: 99 }), AudioPolicyError);
  assert.throws(() => validateAudioIntent({ play: 'bgm', id: 16, loop: 1 }), AudioPolicyError);
  assert.throws(() => validateAudioIntent({ play: 'bgm', id: 3, loop: true }), AudioPolicyError); // native r0 = 1 literally
  assert.throws(() => validateAudioIntent({ play: 'sfx', id: 5, loop: 0 }), AudioPolicyError); // SFX never carries a loop field
  assert.throws(() => validateAudioIntent({ stop: 'sfx' }), AudioPolicyError);
  assert.throws(() => validateAudioIntent({ ping: 'bgm' }), AudioPolicyError);
  assert.throws(() => validateAudioIntent('play:bgm:3'), AudioPolicyError);
  assert.doesNotThrow(() => validateAudioIntent({ play: 'bgm', id: 15, loop: 1 }));
  assert.doesNotThrow(() => validateAudioIntent({ play: 'sfx', id: 27 }));
  assert.doesNotThrow(() => validateAudioIntent({ stop: 'bgm' }));
});

test('rop2 reducer outputs are frozen and side-effect free', () => {
  const before = JSON.stringify(initialAudioState());
  const r = advanceAudio(initialAudioState(), { type: 'map', music: 1 });
  assert.equal(JSON.stringify(initialAudioState()), before);
  assert.ok(Object.isFrozen(r.state));
  assert.ok(Object.isFrozen(r.intents));
  assert.ok(r.intents.every(Object.isFrozen));
  assert.ok(Object.isFrozen(withBgmEnabled(r.state, false)));
});

/* --------------------------------------------------- corpus invariants --- */

test('rop2 corpus walk: audio operands stay inside the native bounds (regression net)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const h66 = {};
  const h67 = {};
  let c66 = 0;
  let c67 = 0;
  let c24 = 0;
  let chunks = 0;
  let failures = 0;
  for (let sceneId = 0; sceneId < json.scenes.length; sceneId += 1) {
    for (const ch of json.scenes[sceneId].functions?.chunks ?? []) {
      chunks += 1;
      let fns;
      try {
        fns = decodeRoP2Function(ch.hex, { mapId: sceneId, chunkId: ch.id });
      } catch {
        failures += 1;
        continue;
      }
      for (const fn of fns) {
        if (fn.opcode === 0x42) {
          const v = signed8(fn.operands[0]);
          h66[v] = (h66[v] || 0) + 1;
          c66 += 1;
          assert.ok(v === BGM_STOP || v === BGM_SCENE_DEFAULT || (v >= 0 && v <= BGM_ID_MAX),
            `SCR_M_${sceneId}#${ch.id}: op66 operand ${v} outside {-1, 0..15, 100}`);
        } else if (fn.opcode === 0x43) {
          const v = signed8(fn.operands[0]);
          h67[v] = (h67[v] || 0) + 1;
          c67 += 1;
          assert.ok(v >= 0 && v <= SFX_ID_MAX,
            `SCR_M_${sceneId}#${ch.id}: op67 operand ${v} outside 0..27`);
        } else if (fn.opcode === 0x18) {
          c24 += 1;
        }
      }
    }
  }
  assert.equal(json.scenes.length, 156);
  assert.equal(chunks, 2595); // 2595/2595 exact-EOF on the one global table (no 90:53 exemption)
  assert.equal(failures, 0);
  // Measured re-walk of the shipped corpus with the port's own decoder.
  // NOTE: the spec's headline totals (443/1531/62) and its id-6 entry (37)
  // disagree with its own histogram; these are the reproducible numbers.
  // [vm-parity] +1 op66 (476): SCR_M_90 func#53's op66[6] @44, which the
  // removed non-native op33 1-byte exemption had swallowed as operand bytes
  // (op33 is always `mov r2,#4` @0x3ae48). MOVE-BACK-MEANS (475): the
  // exemption is back.
  assert.equal(c66, 476);
  // F4 p2a-op55-width: op55 is 2 bytes (@0x3a748 `mov r2,#2`); the corrected
  // re-walk reveals the 7 op67 SFX sites the width-3 parse had swallowed as
  // op55's phantom 3rd operand (1579 -> 1586; every new operand stays 0..27,
  // the bounds assert above never fired). MOVE-BACK-MEANS (1579): revert
  // FUNCTION_WIDTHS_ROP2[55] to 3.
  // [vm-parity] +1 op67 (1587): 90:53's op67[21] @49 (same exemption removal).
  assert.equal(c67, 1587);
  assert.equal(c24, 63);
  assert.deepEqual(h66, {
    '-1': 175, 0: 13, 1: 22, 2: 12, 3: 11, 4: 53, 5: 19, 6: 37, 7: 37, 8: 24,
    9: 17, 10: 4, 11: 4, 12: 9, 13: 9, 14: 3, 15: 1, 100: 26,
  });
  assert.deepEqual(Object.keys(h67).map(Number).sort((a, b) => a - b), [...Array(28).keys()]);
  assert.equal(h67[8], 387); // most frequent scripted cue (spec §Corpus cross-check)
});

/* --------------------------------- VM audio arms (sweep D-A / D-B) --------- */

function audioUnitSession() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
function runAudioOp(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}
/** The drain mapping for the VM-owned effect shapes (mirrors drainRoP2Audio's
 *  audio legs in src/app.js — the contract the VM arms must satisfy). */
function drainAudioEffect(effect, state) {
  if (effect.type === 'popup') return advanceAudio(state, { type: 'cue', cue: 'eventPopup' });
  if (effect.type === 'bgmStop') return advanceAudio(state, { type: 'opcode', opcode: 0x18 });
  if (effect.type === 'param1' && (effect.opcode === 0x42 || effect.opcode === 0x43)) {
    return advanceAudio(state, { type: 'opcode', opcode: effect.opcode, operand: effect.value });
  }
  return { state, intents: [] };
}

test('rop2 VM audio arms: op 66/67 carry the opcode on the param1 effect (drain-reachable)', () => {
  // EventMgr_setParam1 @0x3b0b0 branches by opcode (BGM @0x3b0e4 / SFX @0x3b0ec);
  // the effect must name its producer so the drain never guesses off the value.
  const s = audioUnitSession();
  runAudioOp(s, 5, [7]);
  runAudioOp(s, 66, [4]);
  runAudioOp(s, 67, [8]);
  runAudioOp(s, 66, [255]); // raw byte; the reducer signs it to -1 (release)
  assert.equal(s.game.param1, 255, 'param1 still stores the last byte (strb @0x3b0d8)');
  const fx = s.effects.filter((e) => e.type === 'param1');
  assert.equal(fx.length, 4);
  assert.deepEqual(fx[0], { type: 'param1', mapId: s.mapId, value: 7 });
  assert.ok(!('opcode' in fx[0]), 'op 5 keeps the bare shape (Map_setFlashLight)');
  assert.deepEqual(fx[1], { type: 'param1', mapId: s.mapId, opcode: 66, value: 4 });
  assert.deepEqual(fx[2], { type: 'param1', mapId: s.mapId, opcode: 67, value: 8 });
  assert.deepEqual(fx[3], { type: 'param1', mapId: s.mapId, opcode: 66, value: 255 });
  // The drained stream reaches the reducer with its opcodes intact.
  let state = initialAudioState();
  const heard = [];
  for (const e of fx) {
    const step = drainAudioEffect(e, state);
    state = step.state;
    heard.push(...step.intents);
  }
  assert.deepEqual(heard, [
    { play: 'bgm', id: 4, loop: 1 },
    { play: 'sfx', id: 8 },
    { stop: 'bgm' },
  ]);
});

test('rop2 VM audio arms: op 24 releases without a game-state write (no stray bgmEnabled)', () => {
  const s = audioUnitSession();
  const before = s.game.bgmEnabled; // RoP1 base-state init (state.js), never persisted for RoP2 (saves.js RUN_SAVE_NOT_PERSISTED)
  runAudioOp(s, 24, []);
  assert.equal(s.game.bgmEnabled, before, 'op 24 writes no game-state bgm field (policy owns _iBgIdx; spec Step 2)');
  assert.equal(s.ev45a, 1, 'the +0x45a title-return latch still arms');
  assert.ok(s.effects.some((e) => e.type === 'bgmStop'), 'the bgmStop effect still drains');
  const step = drainAudioEffect({ type: 'bgmStop' }, initialAudioState());
  assert.deepEqual([...step.intents], [], 'release from silence stays silent (coalesced)');
});

test('rop2 VM audio arms: the whole corpus audio stream reduces without a throw (opening-safe)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  // Every audio op of all 2595 chunks, in scene order with the scene-default
  // map event interleaved exactly as the drain feeds them (map first, then
  // entry effects). Any AudioPolicyError here would surface in the browser
  // as rop2AudioDrainError during the opening play-through or any route.
  let state = initialAudioState();
  let ops = 0;
  let intents = 0;
  for (let sceneId = 0; sceneId < json.scenes.length; sceneId += 1) {
    const scene = json.scenes[sceneId];
    state = advanceAudio(state, { type: 'map', music: scene.header.music }).state;
    for (const ch of scene.functions?.chunks ?? []) {
      const fns = decodeRoP2Function(ch.hex, { mapId: sceneId, chunkId: ch.id });
      for (const fn of fns) {
        if (fn.opcode === 0x42 || fn.opcode === 0x43) {
          const step = advanceAudio(state, { type: 'opcode', opcode: fn.opcode, operand: fn.operands[0] });
          state = step.state;
          intents += step.intents.length;
          ops += 1;
        } else if (fn.opcode === 0x18) {
          const step = advanceAudio(state, { type: 'opcode', opcode: 0x18 });
          state = step.state;
          intents += step.intents.length;
          ops += 1;
        }
      }
    }
  }
  assert.equal(ops, 476 + 1587 + 63, 'every corpus audio op flowed (476 BGM + 1587 SFX + 63 releases)');
  // [vm-parity] 1941 = 1938 + 3, exactly the intents of 90:53's restored op66[6]
  // @44 and op67[21] @49 (measured: dropping those two ops gives 1938 back).
  assert.equal(intents, 1941, 'the stream is audible (all 1587 SFX + the BGM plays/releases; the rest dedupe-coalesce) — F4 op55=2 re-exposes 7 SFX intents (1931 -> 1938), the native 90:53 op33 re-exposes 3 more (1938 -> 1941)');
});

/* --------------------------------- per-map BGM table (sweep §5) ------------ */

test('rop2 per-map BGM: every scene header.music byte emits its decoded id', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(json.scenes.length, 156);
  let silent = 0;
  json.scenes.forEach((scene, sceneId) => {
    const music = scene.header.music;
    const signed = signed8(music);
    const { trackId } = resolveSceneMusic(music);
    // Isolated lane per scene: the id the drain's map event emits for THIS map.
    const r = advanceAudio(initialAudioState(), { type: 'map', music });
    if (signed < 0) {
      silent += 1;
      assert.equal(trackId, null, `scene ${sceneId}: music ${music} resolves silent`);
      assert.deepEqual([...r.intents], [], `scene ${sceneId}: silent enter emits nothing from a fresh lane`);
      assert.equal(r.state.sceneBgmIdx, signed, `scene ${sceneId}: scene default latched`);
    } else if (signed === 0) {
      // The one music-0 scene: from a FRESH lane the native init _iBgIdx = 0
      // (@0x710f0) makes the request a CheckReload no-op — silence is correct.
      assert.deepEqual([...r.intents], [], `scene ${sceneId}: music 0 from fresh boot is silent (loaded _iBgIdx init 0)`);
      assert.equal(r.state.loadedBgmIdx, 0);
    } else {
      assert.equal(trackId, signed, `scene ${sceneId}: music ${music} resolves to track ${signed}`);
      assert.deepEqual([...r.intents], [{ play: 'bgm', id: signed, loop: 1 }],
        `scene ${sceneId}: map enter plays BGM ${signed} loop=1 (Map_eventSceneInfo @0x5dec4)`);
      assert.ok(bgmSrc(signed).startsWith('/assets2/audio/'), `scene ${sceneId}: track ${signed} served`);
    }
  });
  assert.equal(silent, 34, '34 silent scene defaults (music 255)');
  // Track 0 IS reachable once another clip has loaded (the title theme plays
  // on the title for the same reason — direct load, not the dedupe path).
  const t0 = foldAudioEvents([{ type: 'map', music: 5 }, { type: 'map', music: 0 }]);
  assert.deepEqual([...t0.intents], [{ play: 'bgm', id: 5, loop: 1 }, { play: 'bgm', id: 0, loop: 1 }],
    'music 0 plays after a different load');
  // Cross-room continuity on a REAL same-music pair from the corpus.
  let pair = null;
  for (let i = 1; i < json.scenes.length; i += 1) {
    const a = json.scenes[i - 1].header.music;
    if (a === json.scenes[i].header.music && a !== 255) { pair = [i - 1, i, a]; break; }
  }
  assert.ok(pair, 'corpus holds a consecutive same-music pair');
  const r = foldAudioEvents([{ type: 'map', music: pair[2] }, { type: 'map', music: pair[2] }]);
  assert.deepEqual([...r.intents], [{ play: 'bgm', id: pair[2], loop: 1 }],
    `scenes ${pair[0]}→${pair[1]} (music ${pair[2]}): ONE play (SM_CheckReloadBg @0x71184)`);
});

/* --------------------------------- adapter edges (sweep D-C / P11) --------- */

test('rop2 audio adapter: a rejected SFX play() republishes the live count (D-C)', async () => {
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, volume: 1, play: () => Promise.reject(new Error('autoplay')), pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'cue', cue: 'eventPopup' });
  assert.equal(published.rop2AudioSfx, '1');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop2AudioSfx, '0', 'a rejected SFX does not strand the live count');
  assert.equal(adapter.status().sfxLive, 0);
});

test('rop2 audio adapter: repeat title enter creates no second player (repaint-safe)', () => {
  const els = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = { src, loop: false, volume: -1, play: () => undefined, pause() {} };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(els.length, 1, 'BGM 0 coalesced across re-enters (the +0x58 caller latch, port-side)');
  assert.equal(els[0].loop, true, 'the one BGM player loops');
});

test('rop2 S16-01: Title_KeyPressed @0x3860c / Title_Render @0x389d8 releases BGM 0 and MenuFrame_OnMsgOpen @0x63bb8 fresh-plays BGM 0 for main menu', () => {
  const els = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = { src, loop: false, volume: -1, play: () => undefined, pause() {} };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  // 1. Reducer / adapter direct path
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(els.length, 1);
  adapter.handle({ type: 'title', phase: 'exit' });
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(els.length, 1, 'MenuFrame_OnMsgOpen @0x63bb8 loads clip 0 without playing');
  adapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
  assert.equal(els.length, 2, 'MenuFrame_Render @0x63fac allocates and plays a new player');
  assert.equal(els[1].loop, true, 'menu BGM 0 loops');
});

test('rop2 S16-06: AudioBridge.init DEX @0x3c38c SoundPool maxStreams 8 limits concurrent SFX streams', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: -1, pauseCount: 0,
        play: () => undefined,
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  for (let i = 0; i < 8; i++) {
    adapter.handle({ type: 'opcode', opcode: 0x43, operand: 8 });
  }
  assert.equal(adapter.status().sfxLive, 8);
  assert.equal(players[0].pauseCount, 0, 'first stream is still live');

  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 8 });
  assert.equal(adapter.status().sfxLive, 8, 'live stream count capped at 8');
  assert.equal(players[0].pauseCount >= 1, true, 'oldest stream was stopped and evicted');
  assert.equal(players.length, 9, '9 total players created');
});

test('rop2 audio adapter: the gesture retry carries the CURRENT volume level', async () => {
  const els = [];
  let blocked = true;
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: -1, pause() {},
        play: () => (blocked
          ? Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }))
          : Promise.resolve()),
      };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' }); // blocked at init byte 0x28
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(adapter.status().blocked, 0, 'the title BGM is parked as blocked');
  adapter.handle({ type: 'options', row: 0, value: 5 }); // slider to full while blocked
  blocked = false;
  assert.equal(adapter.noteGesture(), true, 'the gesture retries the blocked BGM');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(els.length, 2, 'the retry mints a fresh player (autoplay-policy-safe)');
  assert.equal(els[1].volume, 1, 'the retry applies the LIVE _iVolumeLevel, not the blocked-play gain');
});

test('rop2 F-A1: every options exit follows the render/timer and first-draw watchdogs', () => {
  const enterOptions = () => foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);

  // GameMenu_select @0x47438: Item=0, Character=1, Keyword=2, MiniMap=3,
  // Options=4, System=5. ItemMenu_Render @0x586d8 checks before timerCB;
  // other leaves use timerCB alone. '1'/'3' keys use this same tab-away path
  // after no-op SM_ReleaseMenuSnd @0x71264.
  for (const destination of [0, 1, 2, 3, 5]) {
    const opened = enterOptions();
    assert.deepEqual(opened.intents, S([
      { play: 'bgm', id: 5, loop: 1 },
      { stop: 'bgm' },
    ]));
    const away = foldAudioEvents([
      { type: 'menu', menu: 'options', phase: 'tab-away', destination },
    ], opened.state);
    assert.deepEqual(away.intents, S([]), `tab ${destination} does not replay at switch`);
    assert.equal(away.state.optionsRealBgIdx, 5, 'native _iRealBg latch survives tab-away');
    assert.equal(away.state.loadedBgmIdx, 5);
    assert.equal(away.state.playingBgmIdx, null);
    let settled = away.state;
    if (destination === 0) {
      const itemRender = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
      assert.deepEqual(itemRender.intents, S([]), 'Item watchdog reloads silently');
      assert.equal(itemRender.state.bgmClipLoaded, true);
      assert.equal(itemRender.state.bgmPlaybackArmed, false, 'timeBgmInit clears _bBgmPlaying after reload');
      const timerTail = foldAudioEvents([{ type: 'bgmCheck' }], itemRender.state);
      assert.deepEqual(timerTail.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
      assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timerTail.state).intents, S([]));
      settled = timerTail.state;
    } else {
      const timer1 = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
      assert.deepEqual(timer1.intents, S([]), `tab ${destination}: first timer reloads silently`);
      const timer2 = foldAudioEvents([{ type: 'bgmCheck' }], timer1.state);
      assert.deepEqual(timer2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
      assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timer2.state).intents, S([]));
      settled = timer2.state;
    }
    const returned = foldAudioEvents([
      { type: 'menu', menu: 'options', phase: 'close' },
      { type: 'gameFrameSetElement' },
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' },
    ], settled);
    assert.deepEqual(returned.intents, S([]), 'closing an already audible leaf continues its same player');
    assert.equal(returned.state.bgmClipLoaded, true);
    assert.equal(returned.state.optionsRealBgIdx, 5);
  }

  const opened = enterOptions();
  const cleared = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'clear' },
  ], opened.state);
  assert.deepEqual(cleared.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
  assert.equal(cleared.state.bgmClipLoaded, true);

  // Re-entering before any watchdog tick leaves the clip NULL: OnMsgOpen
  // stops/frees again; a later GameFrame return reloads then plays.
  const firstOpen = enterOptions();
  const firstAway = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 1 },
  ], firstOpen.state);
  const secondOpen = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'open' },
  ], firstAway.state);
  assert.deepEqual(secondOpen.intents, S([]));
  assert.equal(secondOpen.state.bgmClipLoaded, false, 're-entering options does not reload a NULL clip');
  assert.equal(secondOpen.state.bgmPlaybackArmed, false, 'res_freeBGMSound calls StopBgmSound and clears _bBgmPlaying @0x714dc-0x714e0, 0x714a8');
  assert.equal(secondOpen.state.currentBgmClipIdx, -1, 'StopBgmSound resets _currentBgmClipIdx @0x714b0-0x714b8');
  assert.equal(secondOpen.state.optionsRealBgIdx, 5, 'OnMsgOpen relatches the stale _iBgIdx');
  const secondAway = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 1 },
  ], secondOpen.state);
  assert.deepEqual(secondAway.intents, S([]));
  const secondReturn = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], secondAway.state);
  assert.deepEqual(secondReturn.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
});

test('rop2 F-A1 options-open stops and clears; direct close checks, arms, reloads, then plays', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  assert.deepEqual(opened.intents, S([
    { play: 'bgm', id: 5, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(opened.state.loadedBgmIdx, 5, '_iBgIdx remains the last loaded track');
  assert.equal(opened.state.bgmClipLoaded, false, 'res_freeBGMSound frees _pBgmClip');
  assert.equal(opened.state.bgmPlaybackArmed, false, 'res_freeBGMSound calls StopBgmSound -> timeBgmInit');
  assert.equal(opened.state.currentBgmClipIdx, -1, 'StopBgmSound writes 0xff to _currentBgmClipIdx');
  assert.equal(opened.state.optionsRealBgIdx, 5, 'OptMenu_OnMsgOpen latches _iBgIdx before freeing');

  // GameMenu_Close sets GameFrame's replay byte. The next Process checks first
  // (no-op: current id is 0xff), then SM_PlayBg(1) arms the NULL clip. The
  // following Process checks reload silently; the next check audibly plays.
  const closed = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], opened.state);
  assert.deepEqual(closed.intents, S([]));
  assert.equal(closed.state.bgmClipLoaded, false);
  assert.equal(closed.state.bgmPlaybackArmed, true, 'GameFrame replay calls PlayBgmSound on NULL');
  assert.equal(closed.state.currentBgmClipIdx, 5, 'SM_PlayBg uses the stale loaded _iBgIdx');

  const check1 = foldAudioEvents([{ type: 'bgmCheck' }], closed.state); // timerCB reloads after Process
  assert.deepEqual(check1.intents, S([]), 'check #1 reloads after the NULL replay');
  assert.equal(check1.state.bgmClipLoaded, true);
  assert.equal(check1.state.bgmPlaybackArmed, false, 'res_loadBGMSound ends in timeBgmInit');

  const check2 = foldAudioEvents([{ type: 'gameFrameProcess' }], check1.state);
  assert.deepEqual(check2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]), 'check #2 plays the reloaded clip');
  const check3 = foldAudioEvents([{ type: 'gameFrameProcess' }, { type: 'bgmCheck' }], check2.state);
  assert.deepEqual(check3.intents, S([]), 'check #3 sees armed + loaded and returns');
});

test('rop2 F-A1 Item watchdog reloads, plays once on the next frame, then idles', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const away = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
  ], opened.state);
  assert.equal(away.state.currentBgmClipIdx, 5, 'SM_PlayBg stores r0 in _currentBgmClipIdx @0x715ec');
  assert.equal(away.state.currentEffClipIdx, 1, 'SM_PlayBg(1) stores r1 in _currentEffClipIdx @0x715f4');

  const check1 = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
  assert.deepEqual(check1.intents, S([]), 'armed + NULL reloads silently via res_loadBGMSound @0x71938');
  assert.equal(check1.state.bgmClipLoaded, true);
  assert.equal(check1.state.bgmPlaybackArmed, false, 'timeBgmInit clears _bBgmPlaying @0x71250');

  const check2 = foldAudioEvents([{ type: 'bgmCheck' }], check1.state);
  assert.deepEqual(check2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]), 'unarmed + loaded calls PlayBgmSound(current id, current loop) @0x718e8-0x71900');
  assert.equal(check2.state.currentBgmClipIdx, -1, 'res_loadBGMSound StopBgmSound reset survives into CheckAndPlayBGM');
  assert.equal(check2.state.currentEffClipIdx, 1);
  assert.equal(check2.state.bgmPlaybackArmed, true);

  const check3 = foldAudioEvents([{ type: 'bgmCheck' }], check2.state);
  assert.deepEqual(check3.intents, S([]), 'armed + loaded returns without another play @0x718b0-0x718d0');
});

test('rop2 F-A1 Item render then timer plays; GameFrame close continues without a second start', () => {
  const itemAway = () => {
    const opened = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
    ]);
    return opened.state;
  };

  // ItemMenu_Render reloads silently; timerCB's later watchdog plays it in the
  // same callback. GameFrame later continues the same native clip handle.
  const oneCheck = foldAudioEvents([{ type: 'bgmCheck' }], itemAway());
  assert.deepEqual(oneCheck.intents, S([]));
  const timerTail = foldAudioEvents([{ type: 'bgmCheck' }], oneCheck.state);
  assert.deepEqual(timerTail.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
  const closeAfterOne = foldAudioEvents([
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], timerTail.state);
  assert.deepEqual(closeAfterOne.intents, S([]));

  const twoChecks = foldAudioEvents([{ type: 'bgmCheck' }], timerTail.state);
  assert.deepEqual(twoChecks.intents, S([]));
  const closeAfterTwo = foldAudioEvents([
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], twoChecks.state);
  assert.deepEqual(closeAfterTwo.intents, S([]));
});

test('rop2 F-A1 BGM-off checks stay silent and StopBgmSound sentinel prevents reload', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const off = withBgmEnabled(opened.state, false);
  const offCheck1 = foldAudioEvents([{ type: 'bgmCheck' }], off);
  const offCheck2 = foldAudioEvents([{ type: 'bgmCheck' }], offCheck1.state);
  assert.deepEqual(offCheck1.intents, S([]));
  assert.deepEqual(offCheck2.intents, S([]));
  assert.equal(offCheck2.state.bgmClipLoaded, false, 'LoadBGMSound @0x717d0 honors _isOnOffBg');

  const released = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 0x18 },
  ]);
  assert.equal(released.state.currentBgmClipIdx, -1, 'StopBgmSound writes 0xff to _currentBgmClipIdx @0x714b8');
  const afterRelease = foldAudioEvents([{ type: 'bgmCheck' }], released.state);
  assert.deepEqual(afterRelease.intents, S([]));
  assert.equal(afterRelease.state.bgmClipLoaded, false, '_currentBgmClipIdx == 0xff returns without res_loadBGMSound @0x71920-0x7194c');
  assert.equal(afterRelease.state.currentBgmClipIdx, -1);
});

test('rop2 F-A1 unarmed NULL watchdog reloads a valid current clip without playing', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const unarmedNull = { ...opened.state, bgmPlaybackArmed: false, currentBgmClipIdx: 5 };
  const check = foldAudioEvents([{ type: 'bgmCheck' }], unarmedNull);
  assert.deepEqual(check.intents, S([]));
  assert.equal(check.state.bgmClipLoaded, true, 'not-playing + NULL + current id != 0xff reloads @0x71914-0x71934');
  assert.equal(check.state.loadedBgmIdx, 5);
  assert.equal(check.state.bgmPlaybackArmed, false, 'res_loadBGMSound ends in timeBgmInit');
});

test('rop2 F-A1 watchdog carries _currentEffClipIdx as the host loop boolean', () => {
  const state = {
    ...initialAudioState(),
    loadedBgmIdx: 5,
    currentBgmClipIdx: 5,
    currentEffClipIdx: 0,
    bgmClipLoaded: true,
    bgmPlaybackArmed: false,
  };
  const check = foldAudioEvents([{ type: 'bgmCheck' }], state);
  assert.deepEqual(check.intents, S([{ play: 'bgm', id: 5, loop: 0 }]));

  // APK AudioBridge.playMusic(JZ) passes the boolean to MediaPlayer.setLooping
  // at DEX PCs 0x3ba1a and 0x3ba70; the Pack-2 host preserves false here.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, loop: true, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.playIntent(check.intents[0]);
  assert.equal(players[0].loop, false);
  adapter.unmount();
});

test('rop2 native first-draw re-entry restores a stale room track on the second GameFrame check', () => {
  // Scene 3 plays track 1; scene 14 releases it with header 255, then its
  // entry op66(1) is a same-_iBgIdx no-op while the clip pointer is NULL.
  const entry = foldAudioEvents([
    { type: 'map', music: 1 },
    { type: 'map', music: 255 },
    { type: 'bgmReassert' }, // EventMgr_onMsgMapLoaded calls this first
    { type: 'opcode', opcode: 66, operand: 1 }, // SCR_M_14 F0: SM_CheckReloadBg no-op
    { type: 'bgmCheck' }, // EventMgr_Render during the entry event: still silent
  ]);
  assert.deepEqual(entry.intents, S([
    { play: 'bgm', id: 1, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(entry.state.bgmClipLoaded, false);
  assert.equal(entry.state.currentBgmClipIdx, -1);
  assert.equal(entry.state.loadedBgmIdx, 1);

  const handoff = foldAudioEvents([{ type: 'gameFrameSetElement' }], entry.state);
  assert.equal(handoff.state.gameFrameFirstDrawPending, true);
  const returnedFrame1 = foldAudioEvents([
    { type: 'gameFrameProcess' }, // CheckAndPlay, then first-draw SM_PlayBg(1)
    { type: 'bgmCheck' }, // timerCB tail reloads silently after that Process
  ], handoff.state);
  assert.deepEqual(returnedFrame1.intents, S([]));
  assert.equal(returnedFrame1.state.bgmClipLoaded, true);
  assert.equal(returnedFrame1.state.bgmPlaybackArmed, false);
  assert.equal(returnedFrame1.state.gameFrameFirstDrawPending, false);

  const returnedFrame2 = foldAudioEvents([
    { type: 'gameFrameProcess' }, // fresh clip: PlayBgmSound emits the audible start
    { type: 'bgmCheck' }, // timerCB sees it armed and does nothing
  ], returnedFrame1.state);
  assert.deepEqual(returnedFrame2.intents, S([{ play: 'bgm', id: 1, loop: 1 }]));
  const steady = foldAudioEvents([
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], returnedFrame2.state);
  assert.deepEqual(steady.intents, S([]));
});

test('rop2 native event release and each GameFrame_SetElementFunc handoff resurrect only released music', () => {
  for (const origin of ['event-end', 'menu-close', 'quickmenu-close', 'quicksave-ack', 'item-use']) {
    const playing = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'gameFrameSetElement' },
    ]);
    const stillPlaying = foldAudioEvents([
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' },
    ], playing.state);
    assert.deepEqual(stillPlaying.intents, S([]), `${origin}: same clip continues without a second start`);

    const released = foldAudioEvents([
      { type: 'opcode', opcode: 24 }, // release inside an EventMgr frame
      { type: 'bgmCheck' }, // EventMgr_Render has no current id to reload yet
      { type: 'gameFrameSetElement' }, // the named native handoff's latch
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' }, // timerCB reload
      { type: 'gameFrameProcess' }, // next check plays the fresh handle
    ], playing.state);
    assert.deepEqual(released.intents.filter((i) => i.play === 'bgm'),
      S([{ play: 'bgm', id: 5, loop: 1 }]), `${origin}: released stale track returns exactly once`);
    assert.deepEqual(released.intents.filter((i) => i.stop === 'bgm'), S([{ stop: 'bgm' }]));
  }
});

test('rop2 same-handle playback continues and a reloaded handle starts at offset zero', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = {
        src,
        currentTime: 0,
        loop: false,
        playStarts: [],
        play() { this.playStarts.push(this.currentTime); },
        pause() {},
      };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  players[0].currentTime = 12;
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  assert.equal(players.length, 1, 'same native clip handle continues the existing player');
  assert.deepEqual(players[0].playStarts, [0]);

  adapter.playIntent({ stop: 'bgm' });
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  assert.equal(players.length, 2, 'res_loadBGMSound produces a fresh player handle');
  assert.deepEqual(players[1].playStarts, [0], 'fresh handle begins at the start of the track');
  adapter.unmount();
});

test('rop2 BGM watchdog timer restores non-Item option tabs while Item renders then timer plays', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /timerCB @0x68cb4[\s\S]*?type: 'bgmCheck'/,
    'the periodic APK timer caller must be connected to this reducer sequence');
  for (const destination of [1, 2, 3, 5]) {
    const opened = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { type: 'menu', menu: 'options', phase: 'tab-away', destination },
    ]);
    assert.deepEqual(opened.intents.filter((i) => i.play === 'bgm'), S([{ play: 'bgm', id: 5, loop: 1 }]));
    assert.deepEqual(opened.intents.filter((i) => i.stop === 'bgm'), S([{ stop: 'bgm' }]));
    const timer1 = foldAudioEvents([{ type: 'bgmCheck' }], opened.state);
    assert.deepEqual(timer1.intents, S([]));
    assert.equal(timer1.state.bgmClipLoaded, true);
    const timer2 = foldAudioEvents([{ type: 'bgmCheck' }], timer1.state);
    assert.deepEqual(timer2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
    assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timer2.state).intents, S([]));
  }

  const item = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
  ]);
  const itemFrame = foldAudioEvents([
    { type: 'bgmCheck' }, // ItemMenu_Render reloads the armed NULL clip
    { type: 'bgmCheck' }, // timerCB later in the same callback plays it
  ], item.state);
  assert.deepEqual(itemFrame.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
});

test('rop2 released re-entry honors disabled BGM and an invalid stale track; terminal surfaces do not latch GameFrame', () => {
  const disabled = foldAudioEvents([
    { type: 'map', music: 255 },
    { type: 'bgmReassert' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], { ...initialAudioState(), bgmEnabled: false, loadedBgmIdx: -1 });
  assert.deepEqual(disabled.intents, S([]));
  assert.equal(disabled.state.bgmClipLoaded, false);

  const noStale = foldAudioEvents([
    { type: 'opcode', opcode: 24 },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], { ...initialAudioState(), loadedBgmIdx: -1 });
  assert.deepEqual(noStale.intents, S([]));
  assert.equal(noStale.state.bgmClipLoaded, false);

  const terminal = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'gameover' },
    { type: 'title', phase: 'exit' },
    { type: 'menu', menu: 'main', phase: 'close' },
    { type: 'bgmCheck' },
  ]);
  assert.equal(terminal.state.gameFrameFirstDrawPending, false);
  assert.deepEqual(terminal.intents, S([
    { play: 'bgm', id: 5, loop: 1 },
    { stop: 'bgm' },
  ]));
});

// Execute the actual Pack-2 app drain and scene lookup against the real reducer.
// The host seam records events; no replacement drain or effect mapping is used.
function appAudioDrain(session, scenario, { lastMap, seen = 0 } = {}, seedState = null) {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const source = (name, args) => {
    const match = app.match(new RegExp(`^    function ${name}\\(${args}\\) \\{[\\s\\S]*?^    \\}`, 'm'));
    assert.ok(match, `actual app function ${name} is present`);
    return match[0];
  };
  const events = [], intents = [], rop2Fx = { lastMap, seen }, canvas = { dataset: {} };
  let state = seedState ?? foldAudioEvents([{ type: 'map', music: 2 }]).state;
  const handle = (event) => {
    const plain = JSON.parse(JSON.stringify(event));
    events.push(plain);
    const out = advanceAudio(state, plain);
    state = out.state;
    intents.push(...out.intents);
  };
  const run = vm.runInNewContext(`${source('sceneMusicByte', 'mapId')}\n${source('drainRoP2Audio', '')}\ndrainRoP2Audio`, {
    rop2: { session, pack2: { scenario } }, rop2Session: { sessionMapId: () => session.mapId },
    rop2Host: { audio: { handle } }, rop2Fx, canvas, rop2GameStarted: true,
  });
  return { run, events, intents, rop2Fx, canvas, get state() { return state; } };
}

test('rop2 VRF-03b real step-72 door:4 chain selects each loaded scene music in effect order', () => {
  const world = loadWorld(), session = newSession(world);
  const entryOwners = [];
  const evaluate = session.evaluateAndQueue.bind(session);
  session.evaluateAndQueue = (map, chunk, chunkId) => {
    const refs = evaluate(map, chunk, chunkId);
    if (chunkId === 0 && (map.id === 12 || map.id === 15)) {
      entryOwners.push({ mapId: map.id, functions: refs.map((r) => r.id) });
    }
    return refs;
  };
  const route = JSON.parse(fs.readFileSync(new URL('./fixtures/rop2-routes/ending-2.json', import.meta.url), 'utf8'));
  const picks = [...route.picks];
  const flush = () => {
    const out = drain(session, { selectChoice: () => {
      assert.ok(picks.length, 'route has a recorded selection');
      return picks.shift();
    } });
    assert.equal(out.terminal, null, 'route prefix returns to the room');
  };
  session.loadMap(0);
  flush();
  let seen = 0;
  for (const step of route.steps.filter((s) => s.n > 0 && s.n <= 72)) {
    assert.equal(session.mapId, step.beforeMap, `step ${step.n} starts in its recorded scene`);
    seen = session.effects.length;
    const a = step.action;
    if (a.enter !== undefined) session.loadMap(a.enter);
    else if (a.use !== undefined) session.selectUseSlot(a.use);
    else if (a.door !== undefined) {
      assert.ok(liveHotspotIds(session).has(a.door), `step ${step.n} uses a live hotspot`);
      session.inspect(a.door);
    } else if (a.charMenu !== undefined) session.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) session.combineSlots(...a.mix.slots, a.mix.recipe);
    else if (a.disasm !== undefined) session.disassembleSlot(a.disasm.slot, a.disasm.row);
    else if (a.edge !== undefined) session.moveEdge(a.edge);
    else session.dispatchEvent(a.trigger ?? 1, a.dispatch);
    flush();
    assert.equal(session.mapId, step.bank.mapId, `step ${step.n} reaches its recorded scene`);
  }
  const effects = session.effects.slice(seen);
  assert.deepEqual(entryOwners, [{ mapId: 12, functions: [2] }, { mapId: 15, functions: [3, 0] }]);
  assert.deepEqual(effects.filter((e) => e.type === 'mapLoad'), [
    { type: 'mapLoad', mapId: 10, targetMapId: 12, loadWhat: 4 },
    { type: 'mapLoad', mapId: 12, targetMapId: 15, loadWhat: 4 },
  ]);
  assert.deepEqual(effects.filter((e) => e.type === 'param1' && e.opcode === 66).map((e) => e.value), [255, 4]);
  // Map_loadMap @0x60fe4 -> Map_eventSceneInfo @0x5dec4 selects EACH header;
  // LoadFrame_Finalize @0x5b6d0 -> onMsgMapLoaded @0x3fe54 reasserts that load.
  const audio = appAudioDrain(session, world.scenario, { lastMap: 10, seen });
  audio.run();
  assert.deepEqual(audio.canvas.dataset, {});
  assert.equal(audio.state.playingBgmIdx, 1, 'scene 15 overrides the track 4 requested by scene 12');
  assert.deepEqual(audio.events.filter((e) => e.type === 'map' || e.type === 'bgmReassert' || e.opcode === 66), [
    { type: 'map', music: 255 }, { type: 'bgmReassert' },
    { type: 'opcode', opcode: 66, operand: 255 }, { type: 'opcode', opcode: 66, operand: 4 },
    { type: 'map', music: 1 }, { type: 'bgmReassert' },
  ]);
  assert.deepEqual(audio.intents.filter((i) => i.play === 'bgm').map((i) => i.id), [4, 1]);
  assert.equal(audio.state.loadedBgmIdx, 1);
  assert.equal(audio.events.filter((e) => e.type === 'gameFrameSetElement').length, 1,
    'intermediate entry owns EventMgr; only the final room handoff latches first draw');
  assert.deepEqual(audio.rop2Fx, { lastMap: 15, seen: session.effects.length });
  const count = audio.events.length;
  audio.run();
  assert.equal(audio.events.length, count, 'the final load is not selected again on the next drain');
  assert.deepEqual(foldAudioEvents([{ type: 'gameFrameProcess' }, { type: 'bgmCheck' }], audio.state).intents, S([]));
});

test('rop2 VRF-03b single-load and no-load map changes retain their exact drain event bytes', () => {
  const scenario = { byScene: new Map([[12, { header: { music: 255 } }]]) };
  for (const load of [true, false]) {
    for (const eventOwnsMap of [true, false]) {
      const effects = [
        { type: 'param1', mapId: 10, opcode: 67, value: 25 },
        ...(load ? [{ type: 'mapLoad', mapId: 10, targetMapId: 12, loadWhat: 4 }] : []),
        { type: 'mapEnter', mapId: 12, imageId: 4 },
        { type: 'param1', mapId: 12, opcode: 66, value: 255 },
        { type: 'popup', mapId: 12 }, { type: 'bgmStop', mapId: 12 },
      ];
      const session = { mapId: 12, effects, funcQueue: eventOwnsMap ? [{ id: 0 }] : [],
        snapshot: () => ({ wait: eventOwnsMap ? 'dialogue' : null, queue: eventOwnsMap ? [0] : [] }) };
      // A save/new-run bank may shrink below the previous cursor.
      const audio = appAudioDrain(session, scenario, { lastMap: 10, seen: load ? 0 : 99 });
      audio.run();
      const expected = [
        { type: 'map', music: 255 }, { type: 'bgmReassert' },
        ...(!eventOwnsMap ? [{ type: 'gameFrameSetElement' }] : []),
        { type: 'opcode', opcode: 67, operand: 25 },
        { type: 'opcode', opcode: 66, operand: 255 },
        { type: 'cue', cue: 'eventPopup' }, { type: 'opcode', opcode: 24 },
      ];
      assert.deepEqual(audio.canvas.dataset, {});
      assert.equal(JSON.stringify(audio.events), JSON.stringify(expected), `load=${load} EventMgr=${eventOwnsMap}`);
      assert.deepEqual(audio.rop2Fx, { lastMap: 12, seen: effects.length });
      audio.run();
      assert.equal(JSON.stringify(audio.events), JSON.stringify(expected), 'consumed effects stay consumed');
    }
  }
});

test('rop2 S16-08: MiniGame_ExitMiniGame @0x67f40 reloads origin room 50 and silences BGM via header 255', () => {
  const scenario = { byScene: new Map([[50, { header: { music: 255 } }]]) };
  // Before minigame: room 50 had BGM 2 playing
  let state = foldAudioEvents([{ type: 'map', music: 2 }]).state;
  assert.equal(state.playingBgmIdx, 2);
  assert.equal(state.loadedBgmIdx, 2);

  // Return from minigame 5 to room 50:
  // effects slice contains minigameResult, mapEnter for room 50, then entry F1 opcode 66 (operand 2)
  const effects = [
    { type: 'minigameResult', mapId: 50, minigameId: 5, outcome: 'failure' },
    { type: 'mapEnter', mapId: 50, imageId: 10 },
    { type: 'param1', mapId: 50, opcode: 66, value: 2 },
  ];
  const session = {
    mapId: 50,
    effects,
    funcQueue: [{ id: 1 }],
    snapshot: () => ({ wait: 'dialogue', queue: [1] }),
  };
  // Drain audio with lastMap already 50 (same room return)
  const audio = appAudioDrain(session, scenario, { lastMap: 50, seen: 0 }, state);
  audio.run();
  // Header 255 must be applied, releasing BGM 2. Then op 66(2) is suppressed by S16-07 stale cache.
  assert.equal(audio.state.playingBgmIdx, null, 'scene 50 return is silent');
  assert.deepEqual(audio.events, [
    { type: 'map', music: 255 },
    { type: 'bgmReassert' },
    { type: 'opcode', opcode: 66, operand: 2 },
  ]);
  assert.deepEqual(audio.intents, [{ stop: 'bgm' }]);
});

test('rop2 app wires native map, render, timer, and element-return audio callers', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /type: 'map', music: sceneMusicByte\(mapId\)[\s\S]*?type: 'bgmReassert'/,
    'map load reassert follows Map_eventSceneInfo at EventMgr_onMsgMapLoaded');
  assert.match(app, /loaded\.wait === null && !eventOwnsMap[\s\S]*?type: 'gameFrameSetElement'/,
    'map load without an EventMgr owner installs GameFrame');
  assert.match(app, /eventMgrBusyAtHead[\s\S]*?type: 'gameFrameProcess'/,
    'GameFrame_Process owns its pre-replay CheckAndPlayBGM');
  assert.match(app, /returnedToIdle[\s\S]*?type: 'gameFrameSetElement'/,
    'EventMgr_tickEvent handoff latches GameFrame first draw');
  assert.match(app, /eventMgrRenderPending[\s\S]*?type: 'bgmCheck'/,
    'EventMgr_Render runs its own watchdog');
  assert.match(app, /ItemMenu_Render @0x586d8[\s\S]*?type: 'bgmCheck'/,
    'ItemMenu_Render runs before timerCB');
  assert.match(app, /miniGameRenderPending[\s\S]*?type: 'bgmCheck'/,
    'MiniGame_Render runs its own watchdog');
  assert.match(app, /timerCB @0x68cb4[\s\S]*?type: 'bgmCheck'/,
    'periodic timer callback runs last');
  assert.match(app, /GameMenu_Close @0x4997c[\s\S]*?type: 'gameFrameSetElement'/,
    'normal menu close returns to GameFrame');
  assert.match(app, /QuickMenu_PassKey \/ QuickMenu_Close @0x6f934\/@0x6f990[\s\S]*?type: 'gameFrameSetElement'/);
  assert.match(app, /QuikSave_KeyPressed @0x45ad8 returns the element to GameFrame[\s\S]*?type: 'gameFrameSetElement'/);
  assert.match(app, /ItemPop_setUseItemMode @0x588ac returns directly to GameFrame[\s\S]*?type: 'gameFrameSetElement'/);
  assert.match(app, /else if \(snap\.wait === 'gameover'\)[\s\S]*?else if \(snap\.wait === 'credits'\)[\s\S]*?type: 'gameFrameProcess'/,
    'terminal owners bypass GameFrame re-entry process');
  assert.doesNotMatch(app, /rop2OptionsAudioReplayPending|rop2OptionsCloseCheckFrames/,
    'options no longer use a private replay scheduler');
});

test('rop2 APK host setSoundVolume is global across SFX clips', () => {
  // APK classes.dex: AudioBridge.call(String,[J) routes setSoundVolume through the
  // shared soundVolume field (PC 0x9e) and applySoundVolume (PC 0xa0);
  // applySoundVolume sets every active SoundPool stream, and playSound reads
  // that shared field for later samples. See scratch/report.md for bytecode PCs.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, volume: -1, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'options', row: 0, value: 0 });
  for (let id = 0; id <= 27; id++) {
    adapter.handle({ type: 'opcode', opcode: 0x43, operand: id });
  }
  assert.deepEqual(players.map((player) => player.volume), Array(28).fill(0));
});

test('S08-13 Sound OFF immediately mutes active SFX players', () => {
  // SetEffectVolume @0x71338 calls MC_mdaClipSetVolume @0x7136c -> AndroidService::setSoundVolume(0)
  // AudioBridge.applySoundVolume code_item 0x3c1d4 iterates active stream records and
  // invokes SoundPool.setVolume, so it immediately mutes playing voices.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, volume: -1, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 });
  assert.equal(players.length, 1);
  assert.ok(players[0].volume > 0, 'initial SFX volume is non-zero');

  adapter.handle({ type: 'options', row: 0, value: 0 });
  assert.equal(players[0].volume, 0, 'active SFX player is immediately muted to 0');
});
