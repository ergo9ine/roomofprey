// MiniGame_LoadRes 0x561d0 ID1: SM_loadBgSoundClip clip 3 at 0x56438, then
// 0x56270 bl MiniGame_Initialize and 0x56278 bl SM_PlayBg 0x5c76c before
// LoadRes returns. PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c music branch
// 0x62b9c -> clipPlayMusic 0x65ef4 -> JNIEnv::CallStaticIntMethod 0x65920.
// AudioBridge.playMusic (classes.dex code_off 0x3bbd4) calls
// MediaPlayer.prepare at 0x3bc84 and start at 0x3bc8a before returning.
// The first Dry screen is the production mountMinigame/resourcesReady/
// firstPaint path, and it must stay unpublished while that prepare is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { miniHost } from './helpers/s21-mini-host.js';
import { hostFunctions, settle } from './helpers/s07-host.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

test('S13-V01: Dry first screen stays unpublished until BG03 prepare settles', async (t) => {
  const h = await miniHost(t, 1);
  const c = h.c;
  const plays = [];
  vm.runInContext(hostFunctions([
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'queueNativeFrameLoad',
    'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
  ]), c);
  Object.assign(c, {
    GAME_PACK: { id: 1, audio: null },
    screen: 'game',
    muted: false,
    bgmEnabled: true,
    manifest,
    bgmAudio,
    playingBgmKey: null,
    bgmPlayOk: false,
    notify() {},
    nativeFrameLoad: null,
    nativeFramePrepareAtStart: null,
  });
  c.frameLoop.nativeTimer = { busy: true };
  c.audioOwner = c.createAudioOwner({
    notify() {},
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          let release;
          const promise = new Promise((resolve) => { release = resolve; });
          plays.push({ src, release });
          return promise;
        },
        pause() {},
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  let presented = 0;
  c.presentMini = () => { presented += 1; return {}; };
  const loading = c.mountMinigame(1);
  assert.equal(c.mg.controller.ready, false, 'art has not arrived');
  await h.release();
  assert.equal(plays.length, 1, 'LoadRes requests BG03 through the real ensureTrack');
  assert.equal(c.mg.controller.ready, false,
    'the first screen stays unpublished while MediaPlayer.prepare is open');
  assert.equal(presented, 0, 'commitPresentation waits for the prepared clip');
  assert.notEqual(c.panelMinigame.hidden, false, 'the mini panel stays hidden until prepare settles');
  plays[0].release();
  await settle();
  await loading;
  assert.equal(c.mg.controller.ready, true, 'setReady follows the settled prepare');
  assert.equal(presented, 1, 'commitPresentation follows the first composed frame');
  assert.equal(c.panelMinigame.hidden, false, 'the panel is revealed with the first frame');
});
