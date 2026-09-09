import test from 'node:test';
import assert from 'node:assert/strict';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { frameBrowser } from './helpers/s21-frame-browser.js';
import { appBrowser } from './helpers/s21-app-browser.js';
import { frameHost } from './helpers/s18-host.js';
import { nativeS18 } from './helpers/s18-native.js';
import { settle } from './helpers/s07-host.js';
import { hostFunctions } from './helpers/s07-host.js';
import { exprSource } from './helpers/host-input-source.js';
import { miniHost } from './helpers/s21-mini-host.js';
import vm from 'node:vm';

// nativeLoop 0x65354..0x65374 and nativeTouchHandleEvent 0x653a8..0x653c8
// share the mutex. MenuFrame/GMenuFrame/ItemMenu PointXY callbacks latch
// through MainFrame_setTouchPoint 0x4df1c..0x4df34, after that frame finishes.
test('INT-11: title, reference and inventory presses share the busy frame FIFO; shell input stays live', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => {
    window.deliveries = [];
    const canvas = document.getElementById('game');
    canvas.addEventListener('pointerdown', event => window.deliveries.push(['point', event.clientX]));
    document.addEventListener('keydown', event => window.deliveries.push(['key', event.key, event.repeat]));
    for (const id of ['title-layer', 'native-menu-layer', 'secondary-menu-layer']) {
      const layer = document.createElement('div'); layer.id = id;
      const button = document.createElement('button'); layer.append(button); document.body.append(layer);
      button.addEventListener('pointerdown', () => window.deliveries.push(['early', id]));
    }
    window.beginFrame();
    for (const [index, id] of ['title-layer', 'native-menu-layer', 'secondary-menu-layer'].entries()) {
      document.querySelector(`#${id} button`).dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: index + 2, button: 0, clientX: 10 + index,
      }));
      document.body.dispatchEvent(new KeyboardEvent('keydown', {
        bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', repeat: true,
      }));
    }
  });
  assert.deepEqual(await page.evaluate(() => window.deliveries), []);
  await page.locator('#sound').focus(); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.effects.filter(value => value === 'sound').length), 1);
  await page.evaluate(() => window.finishFrame());
  assert.deepEqual(await page.evaluate(() => window.deliveries), [
    ['key', 'Enter', false],
    ['point', 10], ['key', 'Enter', true], ['point', 11], ['key', 'Enter', true],
    ['point', 12], ['key', 'Enter', true],
  ]);
});

// onHandleEvent 0x5698c forwards repeated DOWNs; GameOver_StepKeyPress
// 0x3de80..0x3de88 ignores the key code. MainActivity.dispatchKeyEvent
// 0x3d574 queues only keys whose toWipiKey 0x3d634 is nonzero, so the
// phone keys (#, 1, Escape) still wait for the completed frame while an
// unmapped browser key (?) never reaches the owner.
test('INT-11: unmapped credits keys are dropped; mapped repeats wait for the same completed frame', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: `
    window.l11 = { delivered: [], begin() {
      screen = 'game'; paused = false; halt = null;
      session = { gamePack: GAME_PACK, wait: 'credits' };
      lastSnap = { wait: 'credits' };
      terminalCredits = { sessionRef: session, ready: true, failed: false, retainedPlan: null,
        controller: { pressKey: () => window.l11.delivered.push(window.l11.key) } };
      document.addEventListener('keydown', event => { window.l11.key = event.key; }, true);
      this.owner = pack1FrameDelivery.begin();
    }, finish() { pack1FrameDelivery.finish(this.owner); } };
  ` });
  t.after(() => h.releaseBoot());
  await h.page.evaluate(() => {
    window.l11.begin();
    for (const key of ['#', '?', '1', 'Escape']) document.body.dispatchEvent(new KeyboardEvent('keydown', {
      bubbles: true, cancelable: true, key, code: key === '1' ? 'Digit1' : key, repeat: true,
    }));
  });
  assert.deepEqual(await h.page.evaluate(() => window.l11.delivered), []);
  await h.page.evaluate(() => window.l11.finish());
  assert.deepEqual(await h.page.evaluate(() => window.l11.delivered), ['#', '1', 'Escape']);
  assert.deepEqual(h.errors, []);
});

// timerCB 0x5687c samples callback start separately from timerLoop's poll;
// AfterPaint 0x56780..0x567d0 computes the delay, SetTimer 0x62104/0x62128
// samples its arm time, and only then can the mutex admit queued input.
test('INT-11: deferred input observes the completed reservation with all S18 clock samples', async () => {
  const native = nativeS18('callback_start');
  const h = frameHost(), busy = createBusyFrame(), delivered = [];
  let finish;
  h.c.pack1FrameDelivery = busy;
  h.c.drawTitle = () => new Promise(resolve => { finish = resolve; });
  h.poll(123, 100050, [100050, 100051]);
  busy.input('key', () => delivered.push(h.c.frameLoop.nativeTimer.deadline));
  assert.deepEqual(delivered, []);
  h.time.samples = [100055, 100055];
  finish('painted'); await settle();
  assert.deepEqual(h.time.reads, [100050, ...native.reads]);
  assert.deepEqual(delivered, [native.deadline]);
  assert.equal(busy.busy, false);
});

// Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 freed BGM
// before resource IO and CheckPlayBGM 0x568c8/0x5ca88 restarted it from 0:00
// for IDs 0/2 in the APK; pack 1 preserves a live room clip uninterrupted
// through S21 resource loading and subsequent checker ticks.
for (const id of [0, 2]) test(`INT-11: mini${id} retains S16 music ownership through S21 resource loading`, async t => {
  const h = await miniHost(t, id), c = h.c, events = [], players = [];
  vm.runInContext(`const NATIVE_EFFECT_HANDLES = ${exprSource('NATIVE_EFFECT_HANDLES')};
    const SFX_GATED_BY_SFX_OPTION = ${exprSource('SFX_GATED_BY_SFX_OPTION')};
    ${hostFunctions(['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner'])}`, c);
  c.bgmEnabled = true;
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: true, createPlayer(src) {
    events.push(['load', src]);
    const el = { src, readyState: 4, currentTime: 0,
      play() { events.push(['play', src]); return Promise.resolve(); },
      pause() { events.push(['stop', src]); }, removeAttribute() {}, load() {},
    };
    players.push(el);
    return el;
  } });
  c.audioOwner.startBgm('bgm:3', 'retained.ogg'); await settle();
  players[0].currentTime = 18.5;
  c.ensureTrack = key => { if (key) c.audioOwner.startBgm(key, 'retained.ogg', { nativeRoom: true }); };
  const loading = c.mountMinigame(id);
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(events.filter(([kind]) => kind === 'stop').length, 0);
  assert.equal(events.filter(([kind]) => kind === 'load').length, 1);
  await h.release();
  await new Promise(resolve => setImmediate(resolve));
  const text = node => [node.textContent ?? '', ...(node.children ?? []).map(text)].join(' ');
  assert.equal(c.mg.controller.ready, true, text(h.container));
  await loading;
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(events.filter(([kind]) => kind === 'load').length, 1, 'live room clip is not reloaded');
  assert.equal(events.filter(([kind]) => kind === 'stop').length, 0, 'live room clip is not stopped');
  c.audioOwner.serviceNativeBgm();
  c.audioOwner.serviceNativeBgm(); await settle();
  assert.equal(events.filter(([kind]) => kind === 'play').length, 1);
  assert.equal(players.length, 1);
  assert.equal(players[0].currentTime, 18.5);
});
