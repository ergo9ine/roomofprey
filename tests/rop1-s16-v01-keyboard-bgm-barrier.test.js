// S16-V01: a keyboard menu return that starts a replacement BGM must keep the
// guest callback busy until the new clip is prepared, exactly like the APK.
//
// Native HelpMenu_KeyPressed 0x4a0dc -> -5/-16/2/5 select at 0x4a13c with
// _bInGame==0 branches to 0x4a1b0 (MenuFrame_SetElementFunc 0x51ee4); its
// 0x51f24..0x51f30 loads clip 8 and calls SM_PlayBg(1) before returning.
// Java_co_kr_eamobile_CletEntry_nativeKeyHandleEvent 0x653d4 takes
// midas_mutex at 0x653f8, runs handleCletEvent 0x6540c and unlocks only at
// 0x65418 (PLT GOT slots 0x7671c/0x767b8 resolve to pthread_mutex_lock/unlock).
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> AudioBridge.playMusic
// (classes.dex 0x3bbd4) prepares 0x3bc84 and starts 0x3bc8a inside that call,
// so no later timer/Render or queued key can run before it returns.
//
// The host owners below are the real app functions: syncTitleDestinationMusic
// (the keyboard return path), ensureTrack, createAudioOwner,
// queueNativeBgmPrepare, the sync-load barrier and frameLoop. Only the browser
// media player is the transport boundary used to hold the preparation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { exprSource, fnSource } from './helpers/host-input-source.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };

function fixture() {
  const plays = [];
  const frame = createBusyFrame({ ready: () => true });
  const c = {
    GAME_PACK: { id: 1, audio: null }, screen: 'title', request: 7,
    titleMenu: { state: { view: 'main' } }, rankingOverlay: null, exitOverlay: null,
    session: null, mg: null, manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    gate: { isCurrent: token => token === c.request },
    notify() {}, requestAnimationFrame() {}, gameTickMs: 55,
    pack1FrameDelivery: frame, nativeFrameLoad: null,
    paintCount: 0,
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source, [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'titleTrackKeyForView', 'syncTitleDestinationMusic',
  ]).source, c);
  for (const name of ['queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
    'awaitNativeFrameLoad', 'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
    'frameLoop', 'nextTickAnchor']) {
    vm.runInContext(fnSource(name), c);
  }
  vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  c.audioOwner = c.createAudioOwner({ notify: () => {}, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          let release, reject;
          const promise = new Promise((res, rej) => { release = res; reject = rej; });
          plays.push({ src, promise, release, reject });
          return promise;
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {} };
    } });
  c.frameLoop.nativeTimer = { period: 50, deadline: 1000, busy: false, epoch: 0 };
  return { c, frame, plays };
}

test('S16-V01: a keyboard menu return holds the guest frame until the replacement BGM is prepared', async () => {
  const f = fixture();
  assert.equal(f.c.syncTitleDestinationMusic('secondary', 'main'), undefined);
  // The key callback started a new clip; native PlayBgmSound 0x5c6c4 cannot
  // return before AudioBridge.playMusic prepares/starts it.
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  assert.equal(f.frame.busy, true, 'the key callback owns the guest busy frame');
  assert.ok(f.c.nativeFrameLoadBarrier(f.c.nativeTitleFrameLoadOwner, 7),
    'the preparation joins the guest load barrier');

  // Queued key-up and later input wait for the callback, as the native GL
  // queue does while nativeKeyHandleEvent holds the mutex.
  const delivered = [];
  f.frame.input('key', () => delivered.push('keyup'));
  f.frame.input('key', () => delivered.push('next-key'));
  assert.deepEqual(delivered, [], 'queued input cannot overtake the preparation');

  // The next polling frame cannot run Process/Render while the callback owns
  // the guest; native timerLoop 0x6913c would block on the same mutex.
  f.c.frameLoop(1100);
  await flush();
  assert.equal(f.c.paintCount, 0, 'no menu paint precedes the clip start');
  assert.equal(f.c.frameLoop.nativeTimer.busy, false, 'the polling frame never started');
  assert.deepEqual(delivered, []);

  f.plays[0].release();
  await flush();
  assert.equal(f.c.audioOwner.snapshot().ok, true);
  assert.equal(f.frame.busy, false, 'the callback releases only after the clip started');
  assert.deepEqual(delivered, ['keyup', 'next-key'], 'queued input resumes in order');
});

test('S16-V01: a key replayed from the guest FIFO also holds its own frame', async () => {
  const f = fixture();
  const owner = f.frame.begin(); // a completed timer callback drains its queue
  const delivered = [];
  f.frame.input('key', () => {
    delivered.push('keydown');
    f.c.syncTitleDestinationMusic('secondary', 'main');
  });
  f.frame.input('key', () => delivered.push('keyup'));
  f.frame.finish(owner);
  await flush();
  assert.deepEqual(delivered, ['keydown'], 'the next queued key waits for the replacement clip');
  assert.equal(f.frame.busy, true);
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  f.plays[0].release();
  await flush();
  assert.deepEqual(delivered, ['keydown', 'keyup']);
});

test('S16-V01: refused autoplay on keyboard menu return settles the guest barrier cleanly without stalling', async () => {
  const f = fixture();
  f.c.syncTitleDestinationMusic('secondary', 'main');
  assert.equal(f.frame.busy, true);
  const delivered = [];
  f.frame.input('key', () => delivered.push('keyup'));
  const blocked = Object.assign(new Error('NotAllowedError'), { name: 'NotAllowedError' });
  f.plays[0].reject(blocked);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().blocked, true);
  assert.equal(f.frame.busy, false, 'refused autoplay settles and releases the frame');
  assert.deepEqual(delivered, ['keyup']);
});

test('S16-V01: non-guest host seams outside timerCB do not lock pack1FrameDelivery', () => {
  const f = fixture();
  f.c.ensureTrack('bgm:8', 7);
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  assert.equal(f.frame.busy, false, 'host-only ensureTrack outside guest input never opens a guest busy frame');
});
