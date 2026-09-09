import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeNetworkMenu, describeControls, selectedControlId, mountNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { networkMenuPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { appSource, hostContext } from './helpers/s07-host.js';
import { menuDocument, button } from './helpers/s07-dom.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const plan = c => networkMenuPlan(c.paintState, sprites, { networkText: getNetworkText, rtcm: getRtcm });
function connecting(options) {
  const c = createNativeNetworkMenu(options);
  c.pressKey('ok');
  assert.equal(c.state.netState, 1);
  const yes = c.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  assert.equal(yes.intent, null);
  return c;
}

const visibilityAt = appSource.indexOf("document.addEventListener('visibilitychange'");
const lifecycle = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(node => node.type === 'IfStatement' && node.start < visibilityAt && node.end > visibilityAt);

function rankingLifecycle(packId = 1, frame = null) {
  const controller = createNativeNetworkMenu({ packId, deferTouch: true });
  controller.pressKey('ok'); controller.pressKey('ok');
  controller.commitPaint(plan(controller));
  const doc = menuDocument(), listeners = new Map(), events = [];
  doc.addEventListener = (name, fn) => listeners.set(name, fn);
  const layer = doc.createElement('div');
  const overlay = { controller, mount: mountNativeNetworkMenu(doc, layer, controller), painted: true, token: 7 };
  const c = vm.createContext({ document: doc, GAME_PACK: { id: packId }, rankingOverlay: overlay,
    screen: 'title', mg: null, paused: false, pack1FrameDelivery: frame,
    pack1HostBoundary: { flush() { events.push(['flush', controller.state.netState]); } },
    pauseTimerForAppHide() { events.push(['pause', controller.state.netState]); }, resumeTimerAfterAppShow() {},
    audioOwner: { snapshot: () => ({}), pauseBgm() {} }, lastPanelSig: 'connecting' });
  vm.runInContext(appSource.slice(lifecycle.start, lifecycle.end), c);
  return { c, controller, overlay, events,
    visibility(hidden) { doc.hidden = hidden; listeners.get('visibilitychange')(); } };
}

// NetMenu_OnMsgOpen 0x5874c..0x58784 installs Hide=0x587c0 and Show=0x58250.
// Connecting=1 at 0x574d4; Hide 0x587d0..0x587dc -> Network_Error 0x57698
// closes and selects retry2; ChangeNetState 0x58280/84 clears progress/sel.
test('ROP1-B09: APK-installed Hide selects retry, Show retains it, and YES reconnects', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const traces = JSON.parse(execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 'own-native-ranking-hide.py'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.equal(traces.length, 4);
  for (const row of traces) {
    assert.deepEqual(row.installed, { Hide: 0x587c0, Show: 0x58250 });
    assert.deepEqual(row.states.slice(0, 3), [
      { page: 3, sel: 0, progress: 2, connecting: 1 },
      { page: 2, sel: 0, progress: 0, connecting: 0 },
      { page: 2, sel: 0, progress: 0, connecting: 0 },
    ]);
    assert.deepEqual(row.states[3], row.touch?.[0] === 150
      ? { page: 2, sel: 1, progress: 0, connecting: 0 }
      : { page: 3, sel: 0, progress: row.touch ? 2 : 0, connecting: 1 });
    assert.deepEqual(row.retained, row.touch ?? [0xffffffff, 0xffffffff]);
    const hide = row.visits.indexOf('MainFrame_HideNotify');
    assert.deepEqual(row.visits.slice(hide, hide + 7), ['MainFrame_HideNotify', 'NetMenu_HideNotify',
      'Network_Error', 'Network_Close', 'NetMenu_ChangeNetState', 'MainFrame_ShowNotify', 'NetMenu_ShowNotify']);
  }
});

test('ROP1-B09: delivered host Hide refreshes retry controls and invalidates the connecting paint', () => {
  const h = rankingLifecycle(), c = h.controller;
  const before = plan(c), pages = [c.state.netState];
  assert.equal(c.state.progressCount, 2);
  h.visibility(true); pages.push(c.state.netState);
  assert.equal(c.isCurrentPlan(before), false);
  assert.equal(c.state.sel, 0);
  assert.equal(h.overlay.painted, false);
  assert.equal(h.c.lastPanelSig, null);
  assert.deepEqual(h.events, [['flush', 3], ['pause', 2]], 'retain touch delivery before NetMenu Hide');
  assert.ok(button(h.overlay.mount.element, 'network-opt-0'));
  assert.ok(button(h.overlay.mount.element, 'network-opt-1'));
  h.visibility(false); pages.push(c.state.netState);
  assert.deepEqual(pages, [3, 2, 2]);
  assert.equal(plan(c).ops.find(op => op.textId === 'net:2').text, getNetworkText(2));
  c.commitPaint(plan(c));
  assert.equal(c.state.netState, 2, 'Show and an idle Render leave retry visible');
  c.pressKey('ok');
  assert.equal(c.state.netState, 3);
  assert.equal(c.state.progressCount, 0);
  assert.equal(plan(c).ops.filter(op => op.op === 'fill-rect')[4].w, 2);
  h.overlay.mount.unmount();
});

test('ROP1-B09: Hide only changes a pack1 connecting owner and is idempotent', () => {
  for (const inGame of [false, true]) {
    const c = createNativeNetworkMenu({ inGame });
    for (const page of [0, 1]) {
      const before = c.state;
      assert.equal(before.netState, page);
      assert.deepEqual(c.hideNotify(), { next: before, changed: false, intent: null });
      c.pressKey('ok');
    }
    const result = c.hideNotify();
    assert.equal(result.changed, true);
    assert.equal(result.next.netState, 2);
    assert.equal(result.next.sel, 0);
    assert.deepEqual(c.hideNotify(), { next: c.state, changed: false, intent: null });
  }
  const loading = createNativeNetworkMenu({ readLocalRank: () => null });
  const before = loading.state;
  assert.deepEqual(loading.hideNotify(), { next: before, changed: false, intent: null });
});

// MainFrame_setTouchPoint 0x4df20 retains a point across NetMenu Hide/Show;
// NetMenu_Render 0x5881c/0x589d8 consumes it on the new retry page, before drawing.
for (const [x, page, sel] of [[90, 3, 0], [150, 2, 1]]) {
  test(`ROP1-B09: queued retained touch x${x} survives delivered Hide and acts on retry`, () => {
    const frame = createBusyFrame(), h = rankingLifecycle(1, frame), c = h.controller;
    const owner = frame.begin();
    frame.input('touch', () => { h.events.push(['touch', c.state.netState]); c.touch(x, 227); });
    h.visibility(true); h.visibility(false);
    assert.equal(c.state.netState, 3, 'Hide waits for the in-flight guest frame');
    frame.finish(owner);
    assert.deepEqual(h.events, [['touch', 3], ['flush', 3], ['pause', 2]]);
    assert.equal(c.state.netState, 2, 'a retained point is not consumed by Hide or Show');
    const p = plan(c);
    assert.equal(p.netState, page);
    assert.equal(p.sel, sel);
    c.commitPaint(p);
    assert.equal(c.state.netState, page);
    assert.equal(c.state.sel, sel);
    if (page === 3) assert.equal(c.state.progressCount, 2);
    assert.equal(c.consumePaintIntent(), null);
    h.overlay.mount.unmount();
  });
}

test('ROP1-B09: packs 2–6 keep their existing Hide/Show retry owner', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = rankingLifecycle(packId), before = h.controller.state;
    h.visibility(true); h.visibility(false);
    assert.equal(h.controller.state, before);
    assert.equal(h.overlay.painted, true);
    h.overlay.mount.unmount();
  }
});

// NetMenu_KeyPressed 0x59484..0x594a8 -> Network_Rank_Use 0x57648;
// Network_Connect 0x5750c..0x57510 selects page 3. NetMenu_Render
// 0x58bf4..0x58e18 draws t/_T_N[5], then eight 3px-high bar strips.
// Approved ROP1-B118 (S23-01, round 10): the 100 ms connect callback surfaces MC_netConnect's -1 to Network_Error -> page 2.
test('ROP1-B09: Yes paints native connecting text and exact progress strips per accepted Render', () => {
  let now = 1000;
  const c = connecting({ now: () => now });
  const clockless = connecting();
  const viaTouch = createNativeNetworkMenu({ deferTouch: true });
  viaTouch.pressKey('ok'); viaTouch.touch(90, 238);
  const touchedPlan = plan(viaTouch);
  assert.equal(touchedPlan.netState, 3);
  assert.deepEqual(touchedPlan.ops, plan(c).ops, 'touch Yes paints the same first connecting frame before publishing it');
  viaTouch.commitPaint(touchedPlan);
  assert.equal(viaTouch.state.progressCount, 2);
  const firstClockless = plan(clockless);
  clockless.commitPaint(firstClockless);
  assert.equal(clockless.state.netState, 3);
  assert.equal(clockless.state.progressCount, 2);
  clockless.commitPaint(firstClockless);
  assert.equal(clockless.state.netState, 3, 'a stale plan cannot advance connect failure');
  clockless.commitPaint(plan(clockless));
  assert.equal(clockless.state.netState, 2, 'Approved ROP1-B118 (S23-01): second 50 ms connecting Render reaches retry page 2');
  assert.equal(clockless.state.sel, 0);
  viaTouch.commitPaint(plan(viaTouch));
  assert.equal(viaTouch.state.netState, 2, 'Approved ROP1-B118 (S23-01): touch-entered connecting also reaches retry page 2');
  for (let frame = 1; frame <= 153; frame++) {
    const p = plan(c);
    const count = (frame * 2) % 102;
    // Approved ROP1-B344 (S23-V01): pack 1 serves spaced '접속 중' instead of shipped '접속중'.
    assert.deepEqual(p.ops.filter(op => op.op === 'text').map(({ text, x, y, width, color }) =>
      ({ text, x, y, width, color })), [{ text: '접속 중', x: 120, y: 180, width: 124, color: '#4a4c47' }]);
    assert.deepEqual(p.ops.filter(op => op.op === 'fill-rect').map(({ x, y, w, h, color }) => [x, y, w, h, color]), [
      [64, 203, 1, 3, 'rgb(211,182,72)'], [65, 203, 1, 3, 'rgb(207,105,91)'],
      [66, 203, 1, 3, 'rgb(204,83,68)'], [67, 203, 100, 3, 'rgb(134,134,134)'],
      [67, 203, count, 3, 'rgb(191,49,36)'], [167, 203, 1, 3, 'rgb(150,148,143)'],
      [168, 203, 1, 3, 'rgb(176,184,186)'], [169, 203, 1, 3, 'rgb(204,204,207)'],
    ]);
    assert.deepEqual(plan(c), p, 'preparing/retrying a plan cannot advance the native Render counter');
    c.commitPaint(p);
    assert.equal(c.state.progressCount, count);
    c.commitPaint(p);
    assert.equal(c.state.progressCount, count, 'a stale plan cannot advance twice');
    assert.equal(c.state.netState, 3, 'before the 100 ms connect callback deadline expires, connecting stays on page 3');
  }
  now = 1091;
  assert.equal(c.stepConnect().next.netState, 2, 'Approved ROP1-B118 (S23-01): 100 ms connect callback selects retry page 2');
});

// NetMenu_KeyPressed page-3 table entry 0x593cc returns at 0x59408:
// all keys are native-locked. ROP1-B09 approves only ordinary Back return.
test('ROP1-B09: only Back and the existing cancel control can leave connecting', () => {
  const ordinary = createNativeNetworkMenu(); ordinary.pressKey('ok');
  const expected = ordinary.pressKey('back').intent;
  for (const key of ['ok', 'left', 'right', -5, 5, -3, -4, -1, -2]) {
    const c = connecting(); const before = c.state;
    assert.deepEqual(c.pressKey(key), { next: before, changed: false, intent: null });
  }
  for (const back of ['back', -16]) assert.deepEqual(connecting().pressKey(back).intent, expected);
  const c = connecting();
  assert.equal(selectedControlId(c.state), 'cancel');
  assert.deepEqual(describeControls(c.state).map(control => control.id), ['cancel']);
  for (const [x, y] of [[90, 238], [150, 238], [120, 180]]) assert.equal(c.touch(x, y).intent, null);
  assert.deepEqual(c.touch(210, 380).intent, expected);
  const deferred = connecting({ deferTouch: true });
  deferred.touch(210, 380);
  assert.equal(deferred.returnMainPending, true, 'ordinary touch-return BGM path runs before flush');
  deferred.commitPaint(plan(deferred));
  assert.deepEqual(deferred.consumePaintIntent(), expected);
  assert.equal(deferred.consumePaintIntent(), null);
  const mountedController = connecting();
  const doc = menuDocument(), layer = doc.createElement('div');
  const mounted = mountNativeNetworkMenu(doc, layer, mountedController);
  for (const id of ['network-opt-0', 'network-opt-1']) {
    const before = mountedController.state;
    assert.equal(mounted.activateControl(id), null, 'retired Yes/No controls obey the connecting input lock');
    assert.equal(mountedController.state, before);
  }
  assert.throws(() => mounted.activateControl('unknown-control'), RangeError);
  mounted.unmount();
});

// Ordinary ranking CLR: 0x594c8 -> MenuFrame_SetElementFunc 0x51ee4;
// clip 8 is loaded on return. Browser Back already dispatches the same CLR.
test('ROP1-B09: Escape and browser Back reuse ranking main-menu return and title clip restart', () => {
  for (const browserBack of [false, true]) {
    const tracks = [], events = [], frames = [];
    const overlay = { controller: connecting(), token: 7, mount: { unmount() {} }, layer: { hidden: false } };
    const c = hostContext(['routeRankingKey', 'dispatchBackGestureClr', 'installBackGestureClr'], {
      GAME_PACK: { id: 1 }, rankingOverlay: overlay, gate: { isCurrent: () => true }, screen: 'title',
      rankingKeyForEvent: e => e.key === 'Escape' ? 'back' : null,
      ensureTrack: (...args) => tracks.push(args), syncChrome() {}, requestTitlePaint() {}, focusTitleSelection() {},
      nativeTitleReturnOwnsInput: () => false, gameFrame: 1, pack1InputLive: () => false,
      requestAnimationFrame: cb => frames.push(cb), backGestureInstalled: false, backGestureScreen: null,
      window: { history: { pushState() {} }, addEventListener: (name, fn) => events.push([name, fn]),
        KeyboardEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } } },
      document: { dispatchEvent: e => { if (e.type === 'keydown') c.routeRankingKey(e); } },
    });
    if (browserBack) { c.installBackGestureClr(); events.find(([name]) => name === 'popstate')[1](); frames.shift()(); }
    else c.routeRankingKey({ key: 'Escape' });
    assert.equal(c.rankingOverlay, null);
    assert.equal(overlay.layer.hidden, true);
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0][0], 'bgm:8');
    assert.equal(tracks[0][1], 7);
    assert.equal(tracks[0][2].nativeClipLoad, true);
  }
});

test('ROP1-B09: packs 2–6 retain immediate offline retry and their controls', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const c = createNativeNetworkMenu({ packId }); c.pressKey('ok');
    const result = c.pressKey('ok');
    assert.equal(result.next.netState, 2);
    assert.equal(result.intent.type, 'offline-result');
    assert.equal(c.pressKey('ok').intent.from, 2);
    assert.deepEqual(describeControls(c.state).map(control => control.id), ['network-opt-0', 'network-opt-1', 'cancel']);
  }
});

// NetMenu_Render 0x58808..0x58818/0x58bf4 shares the native in-game base
// for pages3/5. Approved ROP1-B236 (S23-01) gives the once-per-process local
// read its shipped t/_T_N[8] label at the fixed (120,180) with no bar;
// connecting3 keeps its native base.
test('ROP1-OWN-UNREL: page5 keeps its fixed local-read coordinates while page3 retains its native base', () => {
  for (const inGame of [false, true]) {
    const loading = createNativeNetworkMenu({ inGame, readLocalRank: () => null });
    const local = plan(loading);
    assert.equal(local.netState, 5);
    assert.deepEqual(local.ops.filter(op => op.op === 'text').map(({ textId, x, y }) => [textId, x, y]),
      [['net:8', 120, 180]]);
    assert.deepEqual(local.ops.filter(op => op.op === 'fill-rect'), []);
    const network = plan(connecting({ inGame }));
    assert.equal(network.ops.find(op => op.textId === 'net:5').y, inGame ? 146 : 180);
    assert.deepEqual(network.ops.filter(op => op.op === 'fill-rect').map(op => op.y), Array(8).fill(inGame ? 169 : 203));
  }
});
