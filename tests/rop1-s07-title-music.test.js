import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

function fixture(pack = 1) {
  const requests = [];
  const c = hostContext(['drawTitle','handoffSplashToTitle'], {
    GAME_PACK: { id: pack }, screen: 'title', titleFrame: 0, TITLE_FRAME_COUNT: 41,
    titleMenu: createNativeTitleMenu({ endings: [] }), manifest: {},
    gate: { isCurrent: token => token === 7 },
    singleImage: () => ({ src: 'image', format: 'png' }), childItems: () => [],
    titleLayout: { background: {} }, titleOps: frame => [{ frame }],
    renderer: { result: 'painted', render() { return Promise.resolve(this.result); }, present() {}, invalidate() {} },
    ensureTrack: (key, token) => requests.push([key, token]),
    splashLive:()=>true,splash:{presented:true,counter:51,markFinished:()=>true,retire(){}},
    splashTitleReady:true,splashArt:{},SPLASH_COUNTER_LIMIT:50,gameFrame:51,lastTick:1000,
    gameTouchClock:()=>1000,notify(){},buildTitleMenu(){},startBtn:{},syncChrome(){},INSPECT:false,lastPanelSig:null,
  });
  return { c, requests };
}

// TitleFrame_SetElementFunc 0x5dd90..0x5dd94 loads BGM8;
// TitleFrame_Render 0x5deb8 -> 0x5e124..0x5e130 calls SM_PlayBg(1) once.
test('S07-05: first accepted animated-title Render requests clip8 once even without a gesture', async () => {
  const h = fixture();
  await h.c.drawTitle(7); await h.c.drawTitle(7);
  assert.deepEqual(h.requests, [['bgm:8', 7]]);
  for (let i = 0; i < 45; i++) await h.c.drawTitle(7);
  assert.equal(h.requests.length, 1, 'animation wrap never requests another playback');
});

test('S07-05: failed/stale title paint cannot consume the first successful playback request', async () => {
  const h = fixture();
  h.c.renderer.result = 'stale'; await h.c.drawTitle(7);
  h.c.renderer.result = 'painted'; await h.c.drawTitle(6);
  assert.deepEqual(h.requests, []);
  await h.c.drawTitle(7); assert.deepEqual(h.requests, [['bgm:8', 7]]);
});

test('S07-05: other packs retain their existing title audio path', async () => {
  const h = fixture(2); await h.c.drawTitle(7);
  assert.deepEqual(h.requests, []);
});

// HandsOnFrame_Finalize0x4909c installs TitleFrame (load8 at0x5dd90).
// timerCB0x568c8 then services CheckPlayBGM0x5cabc before the next title
// Render, so the newly loaded clip already gets its first play request.
test('S07-05: final splash callback services the installed title clip before its first Render',async()=>{
  const h=fixture();h.c.screen='splash';
  assert.equal(h.c.handoffSplashToTitle(7),true);
  assert.deepEqual(h.requests,[['bgm:8',7]]);
  await h.c.drawTitle(7);await h.c.drawTitle(7);
  assert.deepEqual(h.requests,[['bgm:8',7],['bgm:8',7]],'first TitleFrame Render plays once more; audio owner coalesces the live clip');
});
