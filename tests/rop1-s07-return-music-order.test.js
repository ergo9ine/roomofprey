import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { parse } from 'acorn';
import { appSource, hostContext, hostFunctions, settle } from './helpers/s07-host.js';
import { menuDocument, pointer } from './helpers/s07-dom.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createNativeNetworkMenu, mountNativeNetworkMenu, keyForEvent } from '../src/ui/native-network-menu.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import {
  createHelpMenu, createMenuOwner, advanceOwner, restampState, helpKey, helpTouch, helpRenderCached, mountHelpMenu,
} from '../src/ui/native-secondary-menu.js';

// Execute the src/app.js owners, not a separate model of their audio order.
function host(kind, packId = 1) {
  const titleMenu = createNativeTitleMenu();
  titleMenu.skipTitleGate(); titleMenu.pressKey('ok');
  const events = [], pictures = [], ownersAtPresent = [], players = [];
  const doc = menuDocument(), layer = doc.createElement('div');
  const c = hostContext([
    'paintTitleMenuOverlay', 'paintRankingOverlay', 'routeRankingKey',
    'secondaryKey', 'secondaryKeyCode', 'secondaryTouchAt', 'secondaryRenderPoint',
    'commitSecondaryRenderPoint', 'runSecondaryEffect', 'secondaryCloseReason', 'resolveSecondaryReturn',
    'closeSecondary', 'secondaryCancel',
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'ensureTrack', 'titleTrackKeyForView', 'syncTitleDestinationMusic',
  ], {
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu,
    secondary: null, rankingOverlay: null, exitOverlay: null, titleMount: null, secondaryMount: null,
    secondaryMountSig: null, lastTitleSuspended: false,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    gate: { isCurrent: token => token === 7 }, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, rankingKeyForEvent: keyForEvent,
    createHelpMenu, advanceOwner, restampState, helpKey, helpTouch, helpRenderCached,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }), isOptionsAudioHeld: () => false,
    renderer: { font: { drawGlyph() {} }, present() {
      events.push('present'); ownersAtPresent.push({ secondary: c.secondary, ranking: c.rankingOverlay });
    } },
    sprites: new Map(), resolveTitleArt: async () => ({}),
    buildTitleMenuPlan: state => ({ ...state, ops: [] }),
    prepareAndPaintMenu: async (_renderer, _assets, plan) => { pictures.push(plan.view); return 'painted'; },
    nogameNotebookOps: () => [], paintMenuPlan() {},
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint(); pictures.push('help');
      return { status: 'painted', point };
    },
    networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
    prepareAndPaintNetwork: async (_renderer, _assets, plan) => { pictures.push(`ranking:${plan.netState}`); return 'painted'; },
    ensureSecondaryLayer: () => layer,
    syncChrome() {}, requestTitlePaint() {}, requestMenuPaint() {}, focusTitleSelection() {}, refreshTitleMount() {},
    pushTerminalReceipt() {}, createTerminalReceipt: value => value,
    notify(error) { throw Error(error); }, reportError(error) { throw error; }, handleTitleIntent() {},
  });
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, paused: true, currentTime: 0,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  let retiring;
  if (kind === 'help') {
    const owner = createMenuOwner('help');
    c.secondary = retiring = { kind, phase: 'nogame', owner, detail: null, renderPoint: null,
      returnTo: { type: 'title-main' }, leaf: restampState(createHelpMenu({ phase: 'nogame', renderCached: packId === 1 }), owner) };
    c.secondaryMount = mountHelpMenu(doc, layer, retiring.leaf, {
      nativePointerPress: packId === 1, onTouch: (x, y) => c.secondaryTouchAt(x, y), onClose: () => c.secondaryCancel(),
    }, owner);
  } else {
    const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
    controller.pressKey('ok'); controller.pressKey('right');
    const mount = mountNativeNetworkMenu(doc, layer, controller);
    c.rankingOverlay = retiring = { controller, mount, token: 7, layer };
  }
  return { c, events, pictures, ownersAtPresent, players, layer, retiring,
    paint: () => kind === 'ranking' && c.rankingOverlay ? c.paintRankingOverlay(7) : c.paintTitleMenuOverlay(7) };
}

const visibilityAt = appSource.indexOf("document.addEventListener('visibilitychange'");
const lifecycle = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(node => node.type === 'IfStatement' && node.start < visibilityAt && node.end > visibilityAt);

async function rankingResumeHost(page, packId = 1) {
  const h = host('ranking', packId), { c } = h;
  h.retiring.mount.unmount();
  const doc = menuDocument(), listeners = new Map();
  let clock = 1000;
  // FixedRenderGeometry.touchX/Y DEX0x3c4f8/0x3c548: the production
  // ranking DOWN now reads the canvas adapter, even in extracted hosts.
  const canvas = doc.createElement('canvas');
  canvas.rop1DisplayPoint = event => rop1DisplayPoint(event,
    rop1DisplayGeometry(480, 800), canvas.getBoundingClientRect());
  doc.addEventListener = (name, fn) => listeners.set(name, fn);
  Object.assign(c, {
    document: doc, canvas, rankingOverlay: null, nativeRankReadPending: false,
    Date: class extends Date { static now() { return clock; } },
    createNativeNetworkMenu, mountNativeNetworkMenu, ensureRankingLayer: () => h.layer,
    closeExitOverlay() {}, localStorage: {}, loadRank: () => null,
    mg: null, paused: false, pack1HostBoundary: { flush() {} },
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    requestAnimationFrame() {}, processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {}, appHidden: false, gameFrame: 12,
    TITLE_CADENCE_MS: 50, lastTick: 950,
    // ROP1-B66 (S18-02): the pack-1 pump reads this clock, so it must advance
    // with the test's frame clock instead of staying at the initial sample.
    gameTouchClock: () => clock,
  });
  vm.runInContext(hostFunctions(['openRankingOverlay', 'frameLoop', 'nextTickAnchor', 'desiredTrackKey', 'unlockAudio', 'eventLogicalPoint']), c);
  vm.runInContext(appSource.slice(lifecycle.start, lifecycle.end), c);
  assert.equal(c.openRankingOverlay(), true);
  h.retiring = c.rankingOverlay;
  h.retiring.controller.pressKey('ok');
  if (page === 2) {
    h.retiring.controller.pressKey('ok');
    if (packId === 1) {
      // NetMenu_HideNotify 0x587d0..0x587dc -> Network_Error 0x57698
      // reaches live retry2 from connecting3; ShowNotify 0x58250 retains it.
      doc.hidden = true; listeners.get('visibilitychange')();
      doc.hidden = false; listeners.get('visibilitychange')();
      // Settle that first retry Render before exercising a second Hide/Show.
      c.frameLoop(1000); await settle(); c.lastTick = 950;
    }
  }
  assert.equal(h.retiring.controller.state.netState, page);
  h.retiring.controller.pressKey('right');
  h.retiring.mount.refresh();
  // Other packs paint on entry; this fixture starts at the settled page.
  h.events.length = 0; h.pictures.length = 0; h.ownersAtPresent.length = 0;
  return { ...h,
    visibility(hidden) { doc.hidden = hidden; listeners.get('visibilitychange')(); },
    async tick() { clock += 50; c.frameLoop(clock); await settle(); },
  };
}

// HelpMenu_Render 0x4a018 -> KeyPressed 0x4a1b0 and NetMenu_Render
// 0x589d8 -> KeyPressed 0x594c8 install MenuFrame 0x51ee4. Its
// load8/play1 at 0x51f24..30 occur before the entered body's flush
// (timerCB 0x568c4); CheckPlayBGM remains after flush at 0x568c8.
test('S07-R2-01: APK keys and touches play before the corresponding timer flush', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-return-music.py'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true });
  const traces = JSON.parse(output);
  assert.equal(traces.length, 6);
  for (const { owner, route, events } of traces) {
    const picture = route.startsWith('key') ? ['draw', 'main'] : ['draw', owner, owner === 'help' ? 4 : 5];
    assert.deepEqual(events, [['load', 8], ['play', 1], picture, ['flush'], ['audio-service']], `${owner}/${route}`);
  }
});

// Real MainFrame_HideNotify 0x4e294/ShowNotify 0x4e234 retain the network
// callbacks and touch latch. MenuFrame_SetElementFunc 0x51f24..0x51f30
// still loads/plays before timerCB's flush 0x568c4, while the ordinary
// CheckPlayBGM service stays after it at 0x568c8, including an idle resume.
test('S07-R2-01: APK Hide/Show preserves explicit menu-install music order on both ranking pages', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-return-music.py', '--resume'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true });
  const traces = JSON.parse(output);
  assert.equal(traces.length, 10);
  for (const { route, page, resume, events } of traces) {
    assert.equal(resume, true);
    const picture = route.startsWith('key') ? ['draw', 'main'] : ['draw', 'ranking', 5];
    const install = route === 'idle' ? [] : [['load', 8], ['play', 1]];
    assert.deepEqual(events, [...install, picture, ['flush'], ['audio-service']], `page${page}/${route}`);
  }
});

for (const page of [1, 2]) for (const route of ['body-back', 'mounted-back', 'retained-cancel', 'retained-no']) {
  test(`S07-R2-01: resumed ranking page${page} ${route} plays once before its first flush`, async () => {
    const h = await rankingResumeHost(page);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop', 'ranking entry freed clip8');
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'the stopped owner still records a settled intent');
    if (route.startsWith('retained')) {
      h.retiring.mount.element.fire('pointerdown', pointer(...(route === 'retained-no' ? [150, 227] : [213, 383])));
    }
    h.visibility(true); h.visibility(false);
    assert.ok(h.c.audioOwner.snapshot().nativeRenderIntent, 'the real lifecycle installed the render hold');
    assert.deepEqual(h.events, [], 'Show alone cannot issue a new play request');
    if (route === 'body-back') h.c.routeRankingKey({ key: 'Escape' });
    if (route === 'mounted-back') h.retiring.mount.element.fire('keydown', { key: 'Escape' });
    await h.tick();
    assert.deepEqual(h.events, ['play', 'present']);
    const touch = route.startsWith('retained');
    assert.deepEqual(h.pictures, [touch ? `ranking:${page}` : 'main']);
    assert.equal(h.ownersAtPresent[0].ranking, touch ? h.retiring : null,
      'a retained touch keeps the retiring picture owner through present');
    assert.equal(h.c.rankingOverlay, null);
    assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
    await h.paint(); await settle();
    assert.equal(h.events.filter(event => event === 'play').length, 1, 'no duplicate post-flush restart');
  });
}

for (const page of [1, 2]) test(`S07-R2-01: page${page} fresh post-Show pointer keeps its existing pre-flush play`, async () => {
  const h = await rankingResumeHost(page);
  h.visibility(true); h.visibility(false);
  h.retiring.mount.element.fire('pointerdown', pointer(213, 383));
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined, 'the fresh gesture unlocks the stopped owner');
  await h.tick();
  assert.deepEqual(h.events, ['play', 'present']);
  assert.equal(h.ownersAtPresent[0].ranking, h.retiring);
  assert.equal(h.c.rankingOverlay, null);
});

for (const page of [1, 2]) test(`S07-R2-01: page${page} resume without menu installation retains post-flush recovery`, async () => {
  const h = await rankingResumeHost(page), finish = h.c.audioOwner.finishBgmRender;
  h.c.audioOwner.finishBgmRender = intent => { h.events.push('audio-service'); return finish(intent); };
  h.visibility(true); h.visibility(false);
  await h.tick();
  assert.deepEqual(h.events, ['present', 'audio-service']);
  assert.deepEqual(h.pictures, [`ranking:${page}`]);
  assert.equal(h.retiring.controller.state.netState, page);
  assert.equal(h.c.rankingOverlay, h.retiring);
  assert.equal(h.players.length, 0);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
});

for (const kind of ['help', 'ranking']) for (const route of ['key', 'canvas-point', 'mounted-press']) {
  test(`S07-R2-01: ${kind} ${route} plays once before present and publishes the owner afterwards`, async () => {
    const h = host(kind);
    if (kind === 'help') { h.c.ensureTrack('bgm:8', 7); await settle(); h.players[0].currentTime = 12; }
    h.events.length = 0;
    if (route === 'key') {
      if (kind === 'help') h.c.secondaryKey('cancel');
      else h.c.routeRankingKey({ key: 'Escape' });
      await settle(); // input completes before the next admitted timer callback
    } else {
      if (route === 'canvas-point') {
        if (kind === 'help') h.c.secondaryTouchAt(213, 383);
        else h.retiring.controller.touch(213, 383);
      } else h.layer.children[0].fire('pointerdown', pointer(213, 383));
      assert.equal(h.events.length, 0, 'a latched point alone cannot start music');
    }
    assert.equal(await h.paint(), 'painted'); await settle();
    // Approved ROP1-B94 (S16-01): Help's already-playing BG08 is not reloaded
    // by MenuFrame_SetElementFunc 0x51f24. Ranking still installs a stopped clip.
    if (kind === 'help') {
      assert.deepEqual(h.events, ['present']);
      assert.equal(h.players.length, 1);
      assert.equal(h.players[0].currentTime, 12);
      assert.equal(h.players[0].src, 'bgm8.ogg');
    } else {
      assert.deepEqual(h.events, ['play', 'present']);
    }
    assert.deepEqual(h.pictures, [route === 'key' ? 'main' : kind === 'help' ? 'help' : 'ranking:1']);
    if (route !== 'key') {
      assert.equal(h.ownersAtPresent[0][kind === 'help' ? 'secondary' : 'ranking'], h.retiring);
    }
    assert.equal(h.c.secondary, null); assert.equal(h.c.rankingOverlay, null);
    await h.paint(); await settle();
    assert.equal(h.events.filter(event => event === 'play').length, kind === 'help' ? 0 : 1,
      'no duplicate post-present restart');
  });
}

for (const route of ['key', 'touch']) test(`S07-R2-01: ranking selected NO via ${route} also services music before present`, async () => {
  const h = host('ranking');
  if (route === 'key') h.c.routeRankingKey({ key: 'Enter' });
  else h.retiring.controller.touch(150, 227);
  await h.paint(); await settle();
  assert.deepEqual(h.events, ['play', 'present']);
  assert.equal(h.c.rankingOverlay, null);
  if (route === 'touch') assert.equal(h.ownersAtPresent[0].ranking, h.retiring);
});

for (const kind of ['help', 'ranking']) for (const status of ['failed', 'stale']) {
  test(`S07-R2-01: ${kind} ${status} paint cannot service or publish a return`, async () => {
    const h = host(kind);
    if (kind === 'help') {
      h.c.secondaryTouchAt(213, 383);
      h.c.paintSecondaryOverlay = async () => ({ status, point: h.c.secondaryRenderPoint() });
    } else {
      h.retiring.controller.touch(213, 383);
      h.c.prepareAndPaintNetwork = async () => status;
    }
    assert.equal(await h.paint(), status); assert.deepEqual(h.events, []);
    assert.equal(h.c[kind === 'help' ? 'secondary' : 'rankingOverlay'], h.retiring);
  });
}

test('S07-R2-01: a replaced Help point receipt cannot restart the current owner', async () => {
  const h = host('help'); h.c.secondaryTouchAt(213, 383);
  h.c.paintSecondaryOverlay = async () => {
    const point = h.c.secondaryRenderPoint();
    h.c.secondary.renderPoint = Object.freeze({ x: 50, y: 200 });
    return { status: 'painted', point };
  };
  await h.paint(); await settle();
  assert.deepEqual(h.events, ['present']); assert.equal(h.c.secondary, h.retiring);
});

test('S07-R2-01: a changed ranking revision during preparation cannot restart music', async () => {
  const h = host('ranking'); h.retiring.controller.touch(150, 227);
  h.c.prepareAndPaintNetwork = async () => { h.retiring.controller.pressKey('left'); return 'painted'; };
  assert.equal(await h.paint(), 'stale'); assert.deepEqual(h.events, []);
  assert.equal(h.c.rankingOverlay, h.retiring);
});

test('S07-R2-01: ranking music projection respects the current page and select-then-confirm rule', () => {
  const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  const commit = () => controller.commitPaint({ ...controller.paintIdentity() });
  controller.touch(213, 383);
  assert.equal(controller.returnMainPending, false, 'page0 consumes even the cancel zone as OK');
  commit(); assert.equal(controller.state.netState, 1);
  controller.touch(150, 227);
  assert.equal(controller.returnMainPending, false, 'first NO touch only selects it');
  commit(); assert.equal(controller.state.sel, 1);
  controller.touch(150, 227);
  const before = controller.state;
  assert.equal(controller.returnMainPending, true);
  assert.equal(controller.returnMainPending, true, 'inspection cannot consume the return');
  assert.equal(controller.state, before, 'inspection cannot publish the destination');
  commit(); assert.equal(controller.consumePaintIntent().type, 'return-main');
  assert.equal(controller.returnMainPending, false);
});

test('S07-R2-01: pack2 never acquires a deferred ranking music request', () => {
  const controller = createNativeNetworkMenu({ packId: 2, deferTouch: true });
  controller.pressKey('ok'); controller.pressKey('right');
  assert.equal(controller.touch(213, 383).intent.type, 'return-main');
  assert.equal(controller.returnMainPending, false);
});

test('S07-R2-01: pack2 retains its immediate Help return', async () => {
  const h = host('help', 2); h.c.ensureTrack('bgm:8', 7); await settle(); h.events.length = 0;
  h.c.secondaryTouchAt(213, 383); await settle();
  assert.equal(h.c.secondary, null); assert.deepEqual(h.events, ['play']);
  await h.paint(); assert.deepEqual(h.events, ['play', 'present']);
});
