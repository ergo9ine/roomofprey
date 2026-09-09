// S07-V01: dismissing the title keeps the loader4 input ownership until the
// first main-menu frame is presented.
// Native: TitleFrame_KeyPressed 0x5e1e8 (bgt past 9 at 0x5e1fc, stop sound
// 0x5e208, mov r0,#4 + bl LoadFrame_setLoadWhat 0x4d548 at 0x5e224..0x5e228,
// tail TitleFrame_Finalize 0x5e230); LoadFrame_setLoadWhat 0x4d548 tail-calls
// LoadFrame_SetElementFunc 0x4d4ec installing MainFrame_NullKey/NullPoint;
// LoadFrame_Process 0x4d6d4 case 4 at 0x4d768 calls MenuFrame_Initialize
// 0x521fc (SS_LoadSprite 0x5dacc at 0x52234 decoding s/RMM synchronously
// from the local VFS) and NewGameSub_LoadInit, then LoadFrame_Finalize;
// MenuFrame_Render 0x5208c runs in the same timerCB right after, so no input
// processed before that callback can reach MenuFrame_KeyPressed 0x51fdc
// before the first main-menu frame is flushed. Native input and the timer
// callback share midas_mutex (Java_co_kr_eamobile_CletEntry_nativeLoop
// 0x6533c pthread_mutex_lock 0x65354, Java_co_kr_eamobile_CletEntry_
// nativeKeyHandleEvent 0x653d4 pthread_mutex_lock 0x653f8), so input that
// arrives while the loader4 callback runs waits and then reaches
// MenuFrame_KeyPressed/point after frame 0. The port resolves the 31
// s/RMM PNGs (31 children in the shipped manifest) only on the first
// Title -> Main transition (preflightStartupTitleArt passes
// includeMainSprite: false), so it must hold the dismiss ownership until
// that paint settles and preload the bank fire-and-forget at boot with the
// same cache keys resolveTitleArt uses. The port's busy loader4 frame is
// that callback; its queued input is the mutex-blocked input, released
// before pack1FrameDelivery.finish drains it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const world = extractHostFunctions(source, [
  'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
  'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
  'dispatchTitleKey', 'dispatchTitleTouch', 'handleTitleIntent', 'requestTitlePaint',
  'paintTitleMenuOverlay', 'desiredTrackKey', 'titleTrackKeyForView',
  'syncTitleDestinationMusic', 'frameLoop', 'nextTickAnchor',
]).source;
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

function fixture() {
  let now = 103410, live = true;
  const log = [], errors = [];
  const menu = createNativeTitleMenu({ createdAt: 102805, now: () => now, hasCheckpoint: false, endings: [], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  const c = vm.createContext({ GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: menu,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, titleMount: null, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 103410, lastPlaytimeTick: 103410, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null, titlePaintBusy: false, titlePaintWanted: false,
    lastPanelSig: null, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: (token) => live && token === c.request }, gameTouchClock: () => now,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, font: { drawGlyph() {} },
      present() {} },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (error) => errors.push(error),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    drawTitle: async () => { log.push(['title-paint', now]); },
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  c.prepareAndPaintMenu = async () => { await gate; log.push(['paint', now, c.titleMenu.state.view]); return 'painted'; };
  return {
    c, menu, log, errors,
    release: () => release(),
    async frame(value) { now = value; c.frameLoop(value); await settle(); assert.deepEqual(errors, []); },
  };
}

test('S07-V01: input after title dismissal is dropped until the first main-menu frame is presented', async () => {
  const f = fixture();
  f.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'loader4 owns input until Process');
  assert.equal(f.menu.state.view, 'title');
  await f.frame(103465);
  assert.equal(f.menu.state.view, 'main', 'Loader4 Process installed MenuFrame');
  assert.equal(f.menu.state.mainSelected, 0);
  assert.equal(f.c.titlePaintBusy, true, 'main paint is still resolving s/RMM');
  assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'no main frame presented yet');
  // The native NullKey/NullPoint window: second key, arrow and tap are dropped.
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
  f.c.dispatchTitleKey('down');
  f.c.dispatchTitleTouch(120, 115);
  f.c.dispatchTitleKey('ok');
  f.c.dispatchTitleKey('down');
  f.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(f.menu.state.view, 'main', 'dropped input must not start a game or open Options');
  assert.equal(f.menu.state.mainSelected, 0, 'dropped input must not move the main selection');
  assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'still no main frame presented');
  // First main-menu frame presented: ownership releases and input works.
  f.release();
  await settle();
  assert.deepEqual(f.log.filter((x) => x[0] === 'paint').map((x) => x.slice(1)), [[103465, 'main']]);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), false);
  assert.equal(f.c.pendingNativeTitleDismiss, null);
  f.c.dispatchTitleKey('down');
  assert.equal(f.menu.state.mainSelected, 1, 'post-present input moves the main selection');
  assert.equal(f.menu.state.view, 'main');
});

function fixtureBusy(kind = 'enter') {
  let now = 103410, live = true;
  const log = [], errors = [];
  const menu = createNativeTitleMenu({ createdAt: 102805, now: () => now, hasCheckpoint: false, endings: [], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  const frame = createBusyFrame({ ready: () => true });
  const c = vm.createContext({ GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: menu,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, titleMount: null, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 103410, lastPlaytimeTick: 103410, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null, titlePaintBusy: false, titlePaintWanted: false,
    lastPanelSig: null, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: (token) => live && token === c.request }, gameTouchClock: () => now,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, font: { drawGlyph() {} },
      present() {} },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    // OpenOptions (MenuFrame_select row 1 -> OptionMenu_init 0x51f98) is
    // host-owned (openSecondary in src/app.js); the seam records it so the
    // ArrowDown+Enter drain proves Options opened without the full menu stack.
    openSecondary: (kind) => { c.secondary = { kind }; log.push(['open-secondary', kind]); return true; },
    requestAnimationFrame() {}, notify() {}, reportError: (error) => errors.push(error),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    drawTitle: async () => { log.push(['title-paint', now]); return 'painted'; },
    pack1FrameDelivery: frame,
    pack1Gesture: null,
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  // Wire the production busy frame: frameLoop.nativeTimer makes started true,
  // and pack1FrameDelivery is the delivery the frame drains in finish().
  c.frameLoop.nativeTimer = { period: 50, deadline: null, busy: false, epoch: 0 };
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  c.prepareAndPaintMenu = async () => { await gate; log.push(['paint', now, c.titleMenu.state.view]); return 'painted'; };
  // installBusyFrameInput is the production queuing seam for browser inputs
  // during a busy frame; here we queue via the frame directly to emulate it.
  // The real browser path queues via installBusyFrameInput's capture listener
  // (src/ui/busy-frame.js:253,369) while paintTitleMenuOverlay awaits s/RMM.
  const queueInput = (run) => {
    frame.input('key', run);
  };
  return {
    c, menu, log, errors, frame, queueInput,
    release: () => release(),
    async frameLoop(value) { now = value; c.frameLoop(value); await settle(); assert.deepEqual(errors, []); },
  };
}

for (const kind of ['enter', 'arrow-enter', 'tap']) {
  test(`S07-V01: queued ${kind} during delayed s/RMM reaches MenuFrame after frame 0 (busy frame drain)`, async () => {
    const f = fixtureBusy(kind);
    f.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'loader4 owns input after dismiss');
    assert.equal(f.menu.state.view, 'title');
    // Input processed before the loader4 frame starts is dropped by
    // MainFrame_NullKey/NullPoint (native: onHandleEvent 0x56964 ->
    // MainFrame_KeyPressed 0x4d924 dispatches through the installed
    // element, which is still the null owner until LoadFrame_Finalize
    // 0x4d5fc installs MenuFrame_Render/MenuFrame_KeyPressed).
    f.c.dispatchTitleKey('down');
    f.c.dispatchTitleTouch(120, 115);
    f.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(f.menu.state.view, 'title', 'pre-frame input must not act');
    assert.equal(f.menu.state.mainSelected, 0);
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
    await f.frameLoop(103465);
    // Loader4 Process installed MenuFrame synchronously; main paint is gated.
    assert.equal(f.menu.state.view, 'main', 'Loader4 Process installed MenuFrame');
    assert.equal(f.c.titlePaintBusy, true, 'main paint is still resolving s/RMM');
    assert.equal(f.frame.busy, true, 'busyFrame holds the frame while s/RMM is gated');
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
    assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'no main frame presented yet');
    // Queue the second input while the busy frame is held. This is the
    // native mutex-blocked input: Java_co_kr_eamobile_CletEntry_nativeLoop
    // 0x6533c (pthread_mutex_lock 0x65354) holds midas_mutex across the
    // loader4 timerCB, so the key waits and then reaches
    // MenuFrame_KeyPressed 0x51fdc / MenuFrame_checkTouchPoint 0x51eb0
    // after frame 0 is flushed. The port's titlePaint release runs
    // before pack1FrameDelivery.finish drains this queue.
    if (kind === 'enter') {
      f.queueInput(() => f.c.dispatchTitleKey('ok'));
    } else if (kind === 'arrow-enter') {
      f.queueInput(() => { f.c.dispatchTitleKey('down'); f.c.dispatchTitleKey('ok'); });
    } else {
      f.queueInput(() => f.c.dispatchTitleTouch(120, 115));
    }
    await settle();
    // Still gated: 0 main frames presented, inputs not yet drained.
    assert.equal(f.menu.state.view, 'main');
    assert.equal(f.menu.state.mainSelected, 0);
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'pending still owns input while busy');
    f.release();
    await settle();
    // After the gate opens, frame 0 presents and the dismissal releases
    // before the queued input drains inside finish().
    await settle();
    // Drain is synchronous inside finishFrame; give another settle for
    // the completeAfterPaint tail chain to finish.
    for (let i = 0; i < 40; i++) await Promise.resolve();
    assert.deepEqual(f.log.filter((x) => x[0] === 'paint').map((x) => x.slice(1)), [[103465, 'main']], 'exactly one main frame presented');
    assert.equal(f.c.nativeTitleDismissOwnsInput(), false, 'ownership released after present');
    assert.equal(f.c.pendingNativeTitleDismiss, null);
    assert.equal(f.frame.busy, false);
    if (kind === 'enter') {
      // MenuFrame_select row 0 -> NewGame (MenuFrame_KeyPressed 0x35).
      assert.equal(f.menu.state.view, 'new', 'queued Enter must open New Game after frame 0');
      assert.equal(f.menu.state.mainSelected, 0);
      assert.equal(f.c.secondary, null);
      f.c.dispatchTitleKey('down');
      assert.equal(f.menu.state.newSelected, 1, 'post-present input moves the New Game selection');
      assert.equal(f.menu.state.view, 'new');
    } else if (kind === 'arrow-enter') {
      // MenuFrame_KeyPressed navigation then select row 1 -> OptionMenu_init
      // 0x51f98 (host openSecondary seam records it).
      assert.equal(f.menu.state.view, 'main', 'ArrowDown+Enter keeps the main view');
      assert.equal(f.menu.state.mainSelected, 1, 'queued ArrowDown must move the main selection');
      assert.deepEqual(f.c.secondary, { kind: 'options' }, 'queued Enter must open Options');
      assert.deepEqual(f.log.filter((x) => x[0] === 'open-secondary'), [['open-secondary', 'options']]);
    } else {
      // MenuFrame_checkTouchPoint row 0 tap confirms New Game.
      assert.equal(f.menu.state.view, 'new', 'queued tap on row 0 must open New Game after frame 0');
      assert.equal(f.menu.state.mainSelected, 0);
      assert.equal(f.c.secondary, null);
      f.c.dispatchTitleKey('down');
      assert.equal(f.menu.state.newSelected, 1, 'post-present input moves the New Game selection');
      assert.equal(f.menu.state.view, 'new');
    }
  });
}

function makeRenderer({ rejectRmm = false } = {}) {
  const cache = new Map();
  const fetches = [];
  const rmmSrcs = new Set(groupChildren(manifest, 's/RMM').map((i) => i.src));
  return {
    cache, fetches,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      if (rejectRmm && rmmSrcs.has(url)) return Promise.reject(new Error(`fetch failed: ${url}`));
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
}

test('S07-V01: the deferred s/RMM batch covers every main sprite child with the resolveTitleArt cache keys', async () => {
  const renderer = makeRenderer();
  const context = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer });
  const extracted = extractHostFunctions(source, ['preflightStartupMainSprites']).source;
  vm.runInContext(extracted, context);
  const started = context.preflightStartupMainSprites();
  assert.equal(started, true, 's/RMM batch must start for pack 1');
  const children = groupChildren(manifest, 's/RMM');
  assert.equal(children.length, 31, 'shipped manifest has 31 s/RMM children');
  assert.equal(renderer.fetches.length, children.length, 'every s/RMM child is attempted');
  for (const item of children) {
    assert.ok(renderer.fetches.some((f) => f.url === item.src && f.options.discardGamma === true),
      `child ${item.src} must be fetched with the discardGamma key`);
    assert.ok(renderer.cache.has(`${item.src}::native-png-gamma`), `cache must hold the gamma key for ${item.src}`);
  }
  // The first Title -> Main consumer (resolveTitleArt with discardGamma) hits.
  const before = renderer.fetches.length;
  await renderer.loadImage(children[0].src, children[0].format, { discardGamma: true });
  assert.equal(renderer.fetches.length, before, 'first main paint must hit the cache with no fetch');
});

test('S07-V01: packs 2-6 stay inert and a rejected sprite never raises a boot error', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer();
    const context = vm.createContext({ GAME_PACK: { id: pack }, manifest, groupChildren, renderer });
    vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, context);
    assert.equal(context.preflightStartupMainSprites(), null, `pack ${pack} s/RMM batch must be inert`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
  const noRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren });
  vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, noRenderer);
  assert.equal(noRenderer.preflightStartupMainSprites(), null, 'missing renderer must be inert, not throw');
  const renderer = makeRenderer({ rejectRmm: true });
  const context = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer });
  vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, context);
  assert.equal(context.preflightStartupMainSprites(), true, 'batch starts even when every sprite fetch rejects');
  assert.equal(renderer.fetches.length, groupChildren(manifest, 's/RMM').length);
  await new Promise((resolve) => setTimeout(resolve, 30));
});

test('S07-V01: boot wires the s/RMM batch after the title art preflight, never in the splash/title fetch', () => {
  assert.ok(source.indexOf('function preflightStartupMainSprites') >= 0, 's/RMM batch must be defined');
  const titleThen = source.indexOf('preflightStartupTitleArt(token).then(');
  assert.ok(titleThen >= 0, 'boot must chain the title art preflight');
  const titleCatch = source.indexOf('}).catch(', titleThen);
  assert.ok(titleCatch > titleThen, 'title chain must have a catch');
  const chained = source.slice(titleThen, titleCatch);
  assert.ok(chained.includes('preflightStartupMainSprites()'), 's/RMM batch must start inside the title .then');
  const calls = source.split('preflightStartupMainSprites()').length - 1;
  assert.equal(calls, 2, 'preflightStartupMainSprites must be defined once and called once (in the title .then)');
});

test('S07-V01: APK pins the loader4 install + same-tick MenuFrame Initialize (0x5e1e8/0x4d548/0x4d4ec/0x4d768/0x521fc/0x52234)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at) => {
    const w = word(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // TitleFrame_KeyPressed 0x5e1e8: mov r0,#4 then bl LoadFrame_setLoadWhat.
  assert.equal(word(0x5e224), 0xe3a00004, 'TitleFrame_KeyPressed mov r0,#4');
  assert.equal(bTo(0x5e228), 0x4d548, 'TitleFrame_KeyPressed bl LoadFrame_setLoadWhat');
  // LoadFrame_setLoadWhat 0x4d548 tail-branches to LoadFrame_SetElementFunc.
  assert.equal(word(0x4d568), 0xeaffffdf, 'LoadFrame_setLoadWhat b LoadFrame_SetElementFunc(0x4d4ec)');
  // LoadFrame_Process 0x4d6d4 case 4: bl MenuFrame_Initialize, bl NewGameSub_LoadInit.
  assert.equal(bTo(0x4d768), 0x521fc, 'loader4 must call MenuFrame_Initialize');
  assert.equal(bTo(0x4d76c), 0x59e1c, 'loader4 must call NewGameSub_LoadInit');
  // MenuFrame_Initialize 0x521fc decodes s/RMM via SS_LoadSprite 0x5dacc.
  assert.equal(bTo(0x52234), 0x5dacc, 'MenuFrame_Initialize must decode s/RMM synchronously');
  assert.equal(groupChildren(manifest, 's/RMM').length, 31, 'shipped manifest has 31 s/RMM children');
});
