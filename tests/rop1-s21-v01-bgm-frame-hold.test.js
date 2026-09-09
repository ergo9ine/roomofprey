// Real host ensureTrack + AudioOwner + the pack-1 synchronous-load barrier.
// The fake player is only the browser transport boundary: its play() promise
// is the equivalent of MediaPlayer.prepare()+start() returning, so the test
// observes whether the owning guest frame stays busy during that preparation.
//
// Native: LoadFrame_Finalize 0x4d690 calls onMsgMapLoaded 0x3c004 ->
// EventMgr_onMsgMapEvent 0x397c4, which loads the selected clip at 0x3980c and
// calls SM_PlayBg 0x39814 before returning. SM_PlayBg 0x5c76c -> PlayBgmSound
// 0x5c6c4 -> MC_mdaPlay 0x62b5c (music branch 0x62b9c) -> AndroidService
// clipPlayMusic 0x65ef4 -> _JNIEnv::CallStaticIntMethod 0x65920 ->
// AudioBridge.call (classes.dex 0x3b6a0) -> playMusic 0x3bbd4, whose new-clip
// branch runs MediaPlayer.prepare at 0x3bc84 and start at 0x3bc8a before it
// returns, so the guest callback cannot finish that frame earlier.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState, fnSource } from './helpers/host-input-source.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const noop = () => {};

function fixture() {
  const calls = [];
  const plays = [];
  const functions = extractHostFunctions(source, ['createAudioGuard', 'isAutoplayBlockError',
    'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'ensureTrack']).source;
  const session = { wait: null };
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio,
    screen: 'game', muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    request: 1, gate: { isCurrent: token => token === 1 }, notify: noop,
    nativeFrameLoad: null,
    // The owning guest callback is running (timerCB 0x56874, MyTimer busy).
    frameLoop: Object.assign(() => {}, { nativeTimer: { busy: true, period: 55, deadline: 0, epoch: 0 } }),
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
    'dropStaleNativeFrameLoad', 'awaitNativeFrameLoad', 'nativeFrameLoadOwner',
    'queueNativeBgmPrepare', 'serviceNativeMapBgm']) {
    try { vm.runInContext(fnSource(name), c); } catch { /* absent before the fix */ }
  }
  c.audioOwner = c.createAudioOwner({ notify: noop, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          calls.push({ op: 'play', src });
          let release;
          const promise = new Promise(resolve => { release = resolve; });
          plays.push({ src, promise, release });
          return promise;
        },
        pause() { calls.push({ op: 'pause', src }); },
        removeAttribute(name) { calls.push({ op: 'free', name, src }); this.src = ''; },
        load() {} };
    } });
  return { c, session, calls, plays, startPlay: (index = plays.length - 1) => plays[index].release() };
}

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

test('S21-V01: a cold map-entry clip keeps the owning frame busy until it starts', async () => {
  const h = fixture();
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  assert.deepEqual(h.calls.map(call => call.op), ['play'], 'the destination track is dispatched');
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the preparing clip joins the destination frame load');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false,
    'the guest callback stays occupied through the clip preparation, like the blocking prepare');
  assert.equal(h.c.audioOwner.snapshot().pending, true);
  h.startPlay();
  await flush();
  assert.equal(settled, true, 'the same frame continues once the clip has started');
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  h.c.clearNativeFrameLoad(h.session, h.c.request);
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null);
});

test('S21-V01: a repeated live track is not prepared again and holds no frame', async () => {
  const h = fixture();
  // A first cold request owns the preparation.
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier);
  h.startPlay();
  await flush();
  h.c.clearNativeFrameLoad(h.session, h.c.request);
  // PlayBgmSound 0x5c6f0..0x5c720: the live same-index clip only restarts and
  // returns without entering the new-clip prepare branch.
  h.c.ensureTrack('bgm:2', h.c.request, { nativeMapLoad: true });
  assert.equal(h.calls.filter(call => call.op === 'play').length, 1);
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null,
    'a coalesced live track adds no preparation to the frame');
});

// MenuFrame_SetElementFunc 0x51ee4: 0x51f24 mov r0,#8 -> 0x51f28
// SM_loadBgSoundClip 0x5c9d0, then 0x51f2c mov r0,#1 -> 0x51f30 SM_PlayBg
// 0x5c76c, i.e. an ordinary (non map-entry) Process installs and starts the
// clip synchronously. TitleFrame_Render 0x5e124 also plays through the same
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> AudioBridge.playMusic
// (classes.dex 0x3bc84/0x3bc8a) chain.
test('S21-V01: every pack1 cold clip holds its owning callback, not only map entry', async () => {
  const h = fixture();
  h.c.ensureTrack('bgm:3', h.c.request);
  assert.deepEqual(h.calls.map(call => call.op), ['play']);
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the ordinary menu/title clip joins the frame load');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false, 'the guest callback stays inside MediaPlayer.prepare');
  h.startPlay();
  await flush();
  assert.equal(settled, true);
});

// GameFrame_Process 0x3dd94 -> SM_checkAndPlayBgm 0x5cab8 -> CheckAndPlayBGM
// 0x5c9f0 -> PlayBgmSound 0x5c6c4 runs inside Process; the loaded->ready
// start is issued by the sound manager itself, i.e. it never passes through
// ensureTrack. It still prepares a new MediaPlayer inside the same callback.
test('S21-V01: an internal CheckAndPlayBGM start holds the same frame', async () => {
  const h = fixture();
  // PlayBgmSound 0x5c718 records the clip index/loop for a later owner call.
  h.c.audioOwner.startBgm('bgm:1', '/audio/room.ogg');
  h.startPlay(); // settle the initial play so only the service start is cold
  await flush();
  // The inherited release stands in for releaseMap freeing the clip while
  // _iBgIdx keeps bgm:1; ROP1-B58 reloads equal-index map entries instead.
  h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  assert.equal(h.c.audioOwner.reserveNativeBgm(), true);
  h.c.serviceNativeMapBgm(h.c.request);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.equal(h.c.nativeFrameLoadBarrier(h.session, h.c.request), null,
    'the load-only owner call prepares the element without starting it');
  h.c.serviceNativeMapBgm(h.c.request);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  const barrier = h.c.nativeFrameLoadBarrier(h.session, h.c.request);
  assert.ok(barrier, 'the internal start prepares inside the same Process');
  let settled = false;
  barrier.then(() => { settled = true; });
  await flush();
  assert.equal(settled, false);
  h.startPlay();
  await flush();
  assert.equal(settled, true);
});
