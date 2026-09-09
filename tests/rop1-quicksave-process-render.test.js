// Controlled host regression, not APK execution, physical storage, or pixel parity.
// Execute actual app functions, including the whole renderGame and pointer route.
// The renderer/storage boundaries are explicit spies; no production algorithm is copied.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { viewportGeometry } from '../src/render/viewport.js';
import * as quick from '../src/ui/native-quicksave.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keyup = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keyup');
assert.equal(keyup.length, 1, 'exactly one actual top-level gameplay keyup listener');
const keyupCallback = keyup[0].expression.arguments[1];
const keydown = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.equal(keydown.length, 1, 'exactly one actual top-level gameplay keydown listener');
const keydownCallback = keydown[0].expression.arguments[1];
const noop = () => {};

function room() {
  const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [map(105), map(106)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } });
  session.loadMap(105); session.drainEffects(); return session;
}

function fixture() {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 240, 206);
  const session = room(), logs = { paints: [], roomPaints: [], writes: [], notices: [], errors: [],
    renders: [], ticks: [], didRenders: [], worldPoints: [], portraits: [], placed: [], cursors: [] };
  let now = 1000, frameCallback, busy = false, paintTask = Promise.resolve();
  const control = { failPrepare: false, failPaint: false, failWrite: false, beforePrepareReturn: null };
  const target = { private: true };
  const statusEl = { textContent: '' };
  Object.assign(c, quick, { session, maps: session.mapsById, GAME_PACK: { id: 1 }, request: 1,
    NativeCursorInput, isRoomIdle, resolveSceneLayout, describeCursor, viewportGeometry,
    screen: 'game', paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    lastSnap: session.snapshot(), lastMapId: 105, miniLoaderOwner: null, pendingActions: [],
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null,
    menuRepaintWanted: null, menuTickCount: 0, MENU_CADENCE_MS: 50, nativeCursorOwner: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120, lastQuickRetry: 0,
    gameTickMs: 55, gameFrame: 7, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 0, playtimeMs: 300,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000 }, timerExpired: false,
    Date: { now: () => now }, fingerprint: 'fixture', QUICK_SLOT: 'quick', localStorage: {},
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    isUnconfirmedChoiceSnapshot, shortMenuLeafFor,
    // The real keydown listener acks a focused item-menu notice before
    // keyActionFor. This harness never opens the native menu (isOpen is
    // stubbed false in every test), so both production helpers short-circuit
    // to false here; the stubs assert that precondition and match it.
    ackFocusedItemNoticeEnter: () => {
      assert.equal(c.nativeMenu.isOpen(), false, 'quicksave harness never opens the item menu');
      return false;
    },
    ackFocusedCombineInstructionEnter: () => {
      assert.equal(c.nativeMenu.isOpen(), false, 'quicksave harness never opens the item menu');
      return false;
    },
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    frameErrorOwnsGameplay: () => false, canSaveAt: () => ({ ok: true }), isOrdinaryPopupAckEvent, isNativeActivatableTarget,
    isPhoneKeyEvent,
    gate: { isCurrent: token => token === c.request },
    paintOwner: { busy: () => busy, begin: () => { if (busy) return false; busy = true; return true; },
      isOwner: token => busy && token === c.request, finish: token => { if (token === c.request) busy = false; } },
    requestAnimationFrame: callback => { frameCallback = callback; return 1; },
    canvas: { setAttribute: noop, focus: noop }, syncChrome: noop, hideFrameError: noop,
    statusEl,
    notify: text => { logs.notices.push(text); statusEl.textContent = text; }, showFrameError: text => logs.errors.push(text),
    reportError: error => { throw error; }, pauseWithBoundary: error => { throw error; },
    nativeCursorPaintReceipt: () => null,
    finishNativeCursorPaint: receipt => logs.cursors.push(receipt),
    portraits: { step: () => logs.portraits.push(now) },
    placedSprites: { commit: (resourceId, rendered) => logs.placed.push({ resourceId, rendered }) },
    buildSceneState: () => ({ face: null, placedAdvances: [] }),
    syncChoiceOwner: () => null, paintSessionAcquisitionOverlay: async () => {}, INSPECT: false,
    noteGameTouchForGhostClick: noop, backGestureInstalled: false, unlockAudio: noop,
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    describeCommonNoticeDraw: plan => plan, menuUiText: (_id, fallback) => fallback,
    paintCommonNotice: (paintTarget, notice) => {
      assert.equal(paintTarget, target);
      if (control.failPaint) throw new Error('controlled notice paint failure');
      logs.paints.push({ clock: now, text: notice.text, phase: c.quickSaveState?.phase, frame: c.gameFrame });
    },
    saveGame: (_storage, slot, savingSession, options) => {
      logs.writes.push({ clock: now, slot, savingSession, options, frame: c.gameFrame });
      if (control.failWrite) throw new Error('controlled storage failure');
      return { saved: true };
    },
    renderer: { font: {}, invalidate: noop, present: noop,
      async render() { logs.roomPaints.push({ clock: now, frame: c.gameFrame }); return { status: 'painted' }; },
      async prepareScene() {
        if (control.failPrepare) throw new Error('controlled preparation failure');
        if (control.beforePrepareReturn) control.beforePrepareReturn();
        return { status: 'ready' };
      },
      commitPreparedScene(_prepared, { choice }) { choice(target); return { status: 'painted' }; },
    },
  });
  const names = ['requestQuickSave', 'processQuickSaveOpen', 'processQuickSaveRender',
    'quickSaveIsCurrent', 'pendingQuickSaveIsCurrent', 'failQuickSave', 'quickSaveOwnsInput', 'quickSavePhase',
    'requestQuickSavePaint', 'ackQuickSave', 'stampQuickSavePaint',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs', 'tickTimer',
    'nextTickAnchor', 'frameLoop', 'gameTouchClock', 'quickSaveRetryDue', 'currentNativeCursorOwner', 'syncNativeCursorMovementMode', 'releaseNativeRoomKey', 'saveToSlot', 'keyContextAllows',
    'openReferenceShortcut', 'openNativeMenu',
    'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'consumeNativeWorldPoint', 'renderGame', 'routeCanvasPointer'];
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, names).source, c);
  const actualConsumeNativeWorldPoint = c.consumeNativeWorldPoint;
  c.consumeNativeWorldPoint = () => {
    logs.worldPoints.push(now);
    return actualConsumeNativeWorldPoint();
  };
  const actualRenderGame = c.renderGame;
  c.auditKeyup = vm.runInContext(`(${source.slice(keyupCallback.start, keyupCallback.end)})`, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(keydownCallback.start, keydownCallback.end)})`, c);
  c.renderGame = (token, receipt, scheduled) => {
    logs.renders.push({ clock: now, scheduled, frame: c.gameFrame });
    paintTask = actualRenderGame(token, receipt, scheduled); return paintTask;
  };
  const originalTick = session.tick.bind(session);
  session.tick = () => { logs.ticks.push(now); return originalTick(); };
  const originalDidRender = session.didRender.bind(session);
  session.didRender = () => { logs.didRenders.push(now); return originalDidRender(); };
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, logs, control, statusEl,
    setTime: value => { now = value; },
    async frame(value) { now = value; assert.equal(typeof frameCallback, 'function'); const callback = frameCallback; frameCallback = null; callback(value); await paintTask; },
    async paint(scheduled = false) { await c.renderGame(c.request, null, scheduled); },
    async request(options) { await c.requestQuickSave(options); },
    touch(point = { x: 120, y: 200 }) {
      const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
      c.routeCanvasPointer(point, event); return event;
    },
    key(value = '0', code = 'Digit0') {
      const event = { key: value, code, target: { tagName: 'BODY' }, repeat: false, cancelable: true,
        defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event); return event;
    },
  };
}

test('Pack1 request reserves input; next Process pauses and first Render only presents SAVING', async () => {
  const h = fixture(), timer = h.c.timerRun;
  await h.request();
  assert.ok(h.c.pendingNativeQuickSave);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 0);
  assert.equal(h.logs.writes.length, 0);
  await h.frame(1045);
  assert.equal(h.c.quickSaveState, null);
  await h.frame(1055);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.quickSaveState.playtimeMs, 355);
  assert.equal(h.logs.writes.length, 0, 'first scheduled Render cannot write');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중']);
  assert.equal(h.c.quickSavePaint.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
});

test('next scheduled Render writes once; DONE dwell advances MainFrame but holds clocks', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  const firstFrame = h.c.gameFrame, playtime = h.c.playtimeMs;
  await h.paint();
  assert.equal(h.logs.writes.length, 0, 'incidental render must not run ProcessSave');
  await h.frame(1100); assert.equal(h.logs.writes.length, 0);
  await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.logs.writes[0].savingSession, h.session);
  assert.equal(h.logs.writes[0].options.timerRemainingMs, 599945);
  assert.equal(h.logs.writes[0].options.playtimeMs, 355);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.gameFrame, firstFrame + 1);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중', '저장 완료']);
  await h.frame(1165); await h.frame(1220);
  assert.equal(h.c.gameFrame, firstFrame + 3);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, playtime);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE acknowledgement consumes once, preserving the surface and stopped clock until next Process', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  const paints = h.logs.paints.length, renders = h.logs.renders.length;
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.ackQuickSave(), false);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.paints.length, paints);
  assert.equal(h.logs.renders.length, renders, 'ack cannot request an immediate room Render');
  await h.frame(1155); assert.equal(h.c.timerRun.running, false);
  await h.frame(1165);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1165 + 599945);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE acknowledgement reinstalls the selected game period', async () => {
  // QuikSave_KeyPressed 0x5b73c..0x5b748 (state1) -> GameFrame_SetElementFunc
  // 0x3dbbc..0x3dbcc -> MyTimer_setFrameRateDefault 0x56740 loads the
  // selected fps from _mTimer+0x10; MyTimer_setFrameRate 0x566e8 stores the
  // interval. A hide/show left the 20fps surface rate (50ms) active, so the
  // acknowledged popup must restore the ordinary game period like the other
  // GameFrame_SetElementFunc installers.
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55, 'the room runs the default 55ms');
  h.c.frameLoop.nativeTimer.period = 50;
  const deadline = h.c.frameLoop.nativeTimer.deadline;
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, deadline,
    'the reserved callback is not rescheduled by installing GameFrame');
});

test('Pack1 actual DONE touch reserves until QuikSave Render; clocks resume only on the following Process', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  const owner = h.c.quickSaveState, timer = h.c.timerRun, frame = h.c.gameFrame;
  const renders = h.logs.renders.length, paints = h.logs.paints.length;
  assert.deepEqual(h.logs.ticks, [1055], 'the save-opening Process completed one ordinary VM tick');
  h.setTime(1120); h.touch(); h.touch({ x: 1, y: 1 });
  assert.equal(h.c.quickSaveState, owner, 'pointer callback cannot transfer the owner');
  assert.equal(owner.pendingTouch, true, 'repeated touches reserve one acknowledgement');
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(timer.running, false);
  assert.equal(h.logs.renders.length, renders, 'raw touch cannot launch a room render');
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.paints.length, paints);
  await h.paint();
  assert.equal(h.c.quickSaveState, owner, 'incidental render cannot consume the reservation');
  await h.frame(1155);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(h.c.gameFrame, frame);

  // QuikSave_Render calls GameFrame_Render, not EventMgr_Render: the old
  // raw point is consumed, placed/cursor paint commits survive, while VM
  // didRender and portrait stepping must not run on the touch-closing frame.
  h.session.nativeCursorInput = new NativeCursorInput();
  h.session.nativeCursorInput.queuePoint({ x: 40, y: 80 });
  h.c.buildSceneState = () => ({ map: {}, face: { id: 1 }, placedAdvances: [{ resourceId: 17, rendered: 4 }] });
  const cursorReceipt = { marker: 'controlled successful cursor paint' };
  h.c.nativeCursorPaintReceipt = () => h.logs.cursors.length === 0 ? cursorReceipt : null;
  // The renderer spy now consumes the one-shot cursor at the real synchronous
  // map boundary, before returning its successful whole-frame receipt.
  const renderRoom = h.c.renderer.render;
  h.c.renderer.render = async scene => {
    scene.map?.nativeCursorPaint?.();
    return renderRoom(scene);
  };
  const renderOwners = [], actualProcessRender = h.c.processQuickSaveRender;
  h.c.processQuickSaveRender = token => {
    renderOwners.push({ owner: h.c.quickSaveState, running: h.c.timerRun.running,
      ticks: h.logs.ticks.length, frame: h.c.gameFrame });
    return actualProcessRender(token);
  };
  await h.frame(1165);
  assert.equal(renderOwners.length, 1);
  assert.equal(renderOwners[0].owner, owner, 'the next Process still belongs to QuikSave');
  assert.deepEqual({ ...renderOwners[0], owner: null }, { owner: null, running: false, ticks: 1, frame: frame + 1 });
  assert.equal(owner.pendingTouch, false);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, 355);
  assert.equal(h.c.pendingRoomTimerResume.session, h.session);
  assert.equal(h.c.pendingRoomTimerResume.timer, timer);
  assert.equal(h.c.pendingRoomTimerResume.playtime, true);
  assert.equal(h.c.menuRepaintWanted, null, 'that successful room paint consumes the return receipt');
  assert.deepEqual(h.logs.roomPaints, [{ clock: 1165, frame: frame + 1 }]);
  assert.equal(h.c.paintOwner.busy(), false);
  assert.equal(h.session.nativeCursorInput.point, null);
  assert.deepEqual(h.logs.worldPoints, []);
  assert.deepEqual(h.logs.ticks, [1055], 'touch-closing Process/Render adds no VM tick');
  assert.deepEqual(h.logs.didRenders, []);
  assert.equal(h.c.gameFrame % 3, 1, 'exercise a portrait-step eligible counter');
  assert.deepEqual(h.logs.portraits, []);
  assert.deepEqual(h.logs.placed, [{ resourceId: 17, rendered: 4 }]);
  assert.deepEqual(h.logs.cursors, [cursorReceipt]);
  assert.equal(h.logs.paints.length, paints, 'the closing render paints no DONE notice');
  assert.equal(h.logs.writes.length, 1);
  await h.frame(1219);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.playtimeMs, 355);
  await h.frame(1220);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1220 + 599945);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, 355, 'resume Process establishes the anchor without dwell accrual');
  assert.deepEqual(h.logs.ticks, [1055, 1220]);
  assert.deepEqual(h.logs.didRenders, [1220]);
  await h.frame(1275);
  assert.equal(h.c.timerRemainingMs(), 599890);
  assert.equal(h.c.playtimeMs, 410);
  assert.equal(h.logs.writes.length, 1, 'touch acknowledgement cannot repeat storage');
});

test('Pack1 SAVING and unprojectable touches never become a later DONE acknowledgement', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.touch();
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  await h.frame(1110);
  h.touch(null); h.touch({ x: NaN, y: 200 });
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  await h.frame(1165);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 failed DONE presentation rejects touch and cannot replay it after recovery', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.notEqual(h.c.quickSavePaint.phase, quick.QUICKSAVE_PHASE_DONE);
  h.touch();
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  h.control.failPaint = false; await h.frame(1165); await h.frame(1220);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.logs.roomPaints.length, 0);
  h.touch(); await h.frame(1275);
  assert.equal(h.c.quickSaveState, null, 'a new post-presentation touch is required');
  assert.equal(h.logs.roomPaints.length, 1);
  assert.equal(h.logs.writes.length, 1);
});

for (const [name, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['session', h => { h.c.session = room(); }],
  ['generation', h => { h.c.quickSaveGen += 1; }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); }],
]) test(`Pack1 queued touch cannot acknowledge after ${name} replacement`, async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.touch(); const owner = h.c.quickSaveState;
  assert.equal(owner.pendingTouch, true);
  replace(h); await h.paint(true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(owner.pendingTouch, true, 'stale Render cannot consume a different owner');
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.menuRepaintWanted, null);
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 busy compositor retains the touch reservation for a real owned Render', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.touch(); const owner = h.c.quickSaveState;
  assert.equal(h.c.paintOwner.begin(h.c.request), true);
  await h.paint(true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(owner.pendingTouch, true);
  assert.equal(h.c.pendingRoomTimerResume, null);
  h.c.paintOwner.finish(h.c.request); await h.frame(1165);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.logs.roomPaints.length, 1);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 keyboard ACK supersedes a queued touch without postponing the next Process resume', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.setTime(1120); h.touch();
  h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null, 'keyboard callback retains its immediate owner transition');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.roomPaints.length, 0);
  await h.frame(1165);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1165 + 599945);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.deepEqual(h.logs.didRenders, [1165], 'this is a GameFrame Render, not the obsolete QuikSave owner');
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 zero-gas ACK holds playtime through the next Process and accrues only afterward', async () => {
  const h = fixture();
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.logs.writes[0].options.timerRemainingMs, 0);
  assert.equal(h.c.playtimeMs, 355);
  h.setTime(1120); h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingRoomTimerResume.playtime, true);
  await h.frame(1155);
  assert.equal(h.c.playtimeMs, 355, 'ACK-to-Process dwell is not playtime without a gas timer');
  await h.frame(1165);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.lastPlaytimeTick, 1165);
  assert.equal(h.c.playtimeMs, 355, 'the resume Process only establishes the playtime anchor');
  await h.frame(1220);
  assert.equal(h.c.playtimeMs, 410, 'the following tick accrues its normal 55 ms');
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE key ACK then a new 0 before Process resumes clocks before the next save pause', async () => {
  const h = fixture(); h.key(); await h.frame(1055); await h.frame(1110);
  const firstWrite = h.logs.writes[0], stoppedTimer = h.c.timerRun;
  assert.equal(h.logs.writes.length, 1);
  h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingRoomTimerResume.timer, stoppedTimer);
  h.setTime(1120); h.key();
  assert.equal(h.c.pendingNativeQuickSave.timer, stoppedTimer);
  assert.equal(h.c.pendingNativeQuickSave.keyboard, true);
  const order = [], resume = h.c.resumeTimer, pause = h.c.pauseTimer;
  h.c.resumeTimer = () => {
    order.push(['resume-before', h.c.timerRun.running]);
    resume();
    order.push(['resume-after', h.c.timerRun.running]);
  };
  h.c.pauseTimer = () => {
    order.push(['pause-before', h.c.timerRun.running, h.c.lastPlaytimeTick, h.c.playtimeMs]);
    pause();
  };
  await h.frame(1165);
  assert.deepEqual(order, [['resume-before', false], ['resume-after', true], ['pause-before', true, 1165, 355]]);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.quickSaveState.timer, h.c.timerRun);
  assert.notEqual(h.c.timerRun, stoppedTimer, 'same-Process admission follows the replacement timer');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), firstWrite.options.timerRemainingMs);
  assert.equal(h.c.quickSaveState.playtimeMs, firstWrite.options.playtimeMs);
  assert.equal(h.c.playtimeMs, 355, 'the 55 ms after DONE ACK must not be added');
  assert.equal(h.logs.writes.length, 1, 'the second SAVING presentation cannot write yet');
  await h.frame(1220); await h.frame(1275);
  assert.equal(h.logs.writes.length, 2, 'exactly one new write, without a DONE-dwell retry');
  assert.equal(h.logs.writes[1].options.timerRemainingMs, firstWrite.options.timerRemainingMs);
  assert.equal(h.logs.writes[1].options.playtimeMs, firstWrite.options.playtimeMs);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중', '저장 완료', '저장 중', '저장 완료', '저장 완료']);
});

test('duplicate reserved input never replaces the owner or adds a save', async () => {
  const h = fixture(); await h.request(); const owner = h.c.pendingNativeQuickSave;
  await h.request(); assert.equal(h.c.pendingNativeQuickSave, owner);
  await h.frame(1055); await h.request(); await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
});

test('actual keydown reserves without pause; a later phone key replaces it before Process', async () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps raw 48; Digit7 replaces it, and Digit0 keyup does not clear raw 55.
  const h = fixture(); h.key();
  assert.equal(h.c.pendingNativeQuickSave.keyboard, true);
  h.key('7', 'Digit7');
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 0);
  h.c.auditKeyup({ key: '0', code: 'Digit0' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  h.c.auditKeyup({ key: '7', code: 'Digit7' });
  // Approved ROP1-B90 (S05-12): the key-up lands before any Process saw the
  // press, so the notebook key and its reservation stay for the next Process.
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.writes.length, 0);
});

test('Pack1 actual Digit0 drops during cursor-camera glide; idle camera still opens', async () => {
  const gliding = fixture();
  const snapshot = gliding.session.snapshot.bind(gliding.session);
  gliding.session.snapshot = () => ({ ...snapshot(), cursorCameraTarget: { x: 120, y: 80 } });
  gliding.key('0', 'Digit0');
  assert.equal(gliding.c.pendingNativeQuickSave.keyboard, true);
  await gliding.frame(1055);
  await gliding.frame(1110);
  assert.equal(gliding.c.quickSaveState, null);
  assert.equal(gliding.c.timerRun.running, true);
  assert.equal(gliding.logs.writes.length, 0);

  const idle = fixture();
  idle.key('0', 'Digit0');
  await idle.frame(1055);
  assert.equal(idle.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(idle.c.timerRun.running, false);
  await idle.frame(1110);
  assert.equal(idle.logs.writes.length, 1);
});

// GameFrame_KeyReleased 0x3d038..0x3d048 clears the stored raw48 even
// when GameFrame_Render synthesized it from a touch rather than a key-down.
test('actual keyup keeps a stored semantic click save key the Process has not seen', async () => {
  // Approved ROP1-B90 (S05-12): GameFrame_KeyReleased 0x3d048 used to drop the
  // press here; the port latches it and the next Process still opens the save.
  const h = fixture(); await h.request(); const owner = h.c.pendingNativeQuickSave;
  assert.equal(owner.keyboard, false);
  h.c.auditKeyup({ key: '0', code: 'Digit0' });
  assert.equal(h.c.pendingNativeQuickSave, owner);
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
  await h.frame(1055);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.writes.length, 0);
});

// QuikSave_KeyPressed 0x5b724 only tests _saveStep == 1 and then calls
// GameFrame_SetElementFunc 0x3dbbc + keyPressPopupMsg(-5) at 0x5b748:
// the delivered key value is ignored, so completed state1 acknowledges on
// ANY key. MainActivity.toWipiKey (dex 0x3d634) forwards KEYCODE_ENTER as
// -5 and the Android host has no DOM focus concept, so a focused web
// chrome button (the 퀵세이브 button just clicked) must not swallow it.
function focusedButtonKey(h, key, code) {
  const button = { tagName: 'BUTTON', isConnected: true, disabled: false };
  if (h.c.document && typeof h.c.document === 'object') h.c.document.activeElement = button;
  const event = { key, code, target: button, activeElement: button, repeat: false,
    cancelable: true, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; } };
  h.c.auditKeydown(event);
  return event;
}

test('S08-V02 completed QuikSave acknowledges Enter/Space on a focused chrome button', async () => {
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
    const event = focusedButtonKey(h, key, code);
    assert.equal(event.defaultPrevented, true, `${key} is consumed by the owner, not the button`);
    assert.equal(h.c.quickSaveState, null, `${key} acknowledges the DONE popup`);
    await h.frame(1165);
    assert.equal(h.c.timerRun.running, true, 'the ordinary owner resumes after Process');
  }
});

test('S08-V02 saving QuikSave consumes Enter/Space on a focused chrome button', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  const event = focusedButtonKey(h, 'Enter', 'Enter');
  assert.equal(event.defaultPrevented, true, 'saving state still consumes the key');
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE,
    'saving frame stays up; the key cannot activate the chrome button');
  assert.equal(h.logs.writes.length, 0);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['session', h => { h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot(); }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); h.c.lastSnap = h.session.snapshot(); }],
]) test(`a pending save cannot pause or store a replacement ${name}`, async () => {
  const h = fixture(); await h.request(); replace(h);
  await h.frame(1055);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.writes.length, 0);
});

test('failed SAVING private paint cannot produce a receipt, write, or acknowledgement', async () => {
  const h = fixture(); h.control.failPaint = true;
  await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.quickSavePaint.seq, 0);
  assert.equal(h.c.ackQuickSave(), false);
  h.control.failPaint = false; await h.frame(1165);
  assert.equal(h.logs.writes.length, 0, 'recovered SAVING frame precedes storage');
  await h.frame(1220); assert.equal(h.logs.writes.length, 1);
});

test('failed DONE paint retains its single write and cannot acknowledge until actual recovery paint', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.ackQuickSave(), false);
  await h.frame(1165); assert.equal(h.logs.writes.length, 1);
  h.control.failPaint = false; await h.frame(1220);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.logs.writes.length, 1);
});

test('session replacement during SAVING preflight never emits a receipt or permits a write', async () => {
  const h = fixture(); await h.request();
  h.control.beforePrepareReturn = () => { h.c.session = room(); };
  await h.frame(1055);
  assert.equal(h.logs.paints.length, 0);
  assert.equal(h.c.quickSavePaint.seq, 0);
  h.control.beforePrepareReturn = null;
  await h.frame(1110);
  assert.equal(h.logs.writes.length, 0);
});

test('storage failure retires only the failed save and never synthesizes DONE', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failWrite = true; await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.ackQuickSave(), false);
  // S24-04: the panel shows the fixed Korean sentence (exception to console only).
  assert.ok(h.logs.errors.some(x => x.includes('저장을 실패했습니다.')));
  assert.ok(!h.logs.errors.some(x => /controlled storage failure/.test(x)));
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  // Negative oracle (S08-02 review): the whole paint sequence is only the
  // SAVING notice, so a stale completion popup after a failed write fails.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중']);
});

test('other-pack legacy acknowledgement still resumes and requests its immediate repaint', () => {
  const h = fixture(); h.c.session.gamePack = { id: 2 }; h.c.GAME_PACK = { id: 2 };
  h.c.timerRun = { ...h.c.timerRun, running: false };
  // Deliberately seeded post-write receipt: this test covers only legacy ACK,
  // not the storage/presentation chain (the Pack1 tests above execute that chain).
  h.c.quickSaveGen = 4;
  h.c.quickSaveState = { gen: 4, phase: quick.QUICKSAVE_PHASE_DONE, session: h.session, token: 1 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 1);
});

test('S06-01 pack1 acknowledge clears #status with the quick-save frame (QuikSave_Render 0x5b934 -> QuitMenu_ProcessSave 0x5b8d4)', async () => {
  // Native rule: QuikSave_Render 0x5b934 calls QuitMenu_ProcessSave 0x5b8d4,
  // which at 0x5b910..0x5b91c installs setPopupMsg(0, 0x1e, 0x50) (RTGM30
  // '저장완료') and at 0x5b924 sets state 1; QuikSave_KeyPressed 0x5b724
  // retires that popup. The pack-1 #status mirror carries exactly that
  // popup text while it is up, so on acknowledge it clears with the frame.
  // This drives the real request/process/ack production path.
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
  assert.equal(h.statusEl.textContent, '저장 완료', 'DONE popup mirrors to #status');
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '', 'acknowledge retires the popup, #status clears with the frame');
});

test('S06-01 pack1 #status follows the presented popup (saving, held DONE, recovered DONE)', async () => {
  // Native rule: QuikSave_OnMsgOpen 0x5b774 installs RTGM29 '저장중' at 0x5b794..0x5b7a0
  // and QuitMenu_ProcessSave 0x5b8d4 switches to RTGM30 '저장완료' at 0x5b90c..0x5b924
  // before drawPopupMsg 0x5b954. #status must equal the last successfully presented
  // popup, not a pre-composition announcement.
  const h = fixture(); await h.request(); await h.frame(1055);
  // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
  assert.equal(h.logs.paints.at(-1)?.text, '저장 중');
  assert.equal(h.statusEl.textContent, '저장 중', 'SAVING presented mirrors to #status');
  assert.equal(h.logs.writes.length, 0);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.logs.paints.at(-1)?.text, '저장 중', 'failed DONE retains the SAVING frame');
  assert.equal(h.statusEl.textContent, '저장 중', 'held DONE cannot announce 저장 완료');
  assert.equal(h.c.ackQuickSave(), false);
  assert.equal(h.statusEl.textContent, '저장 중');
  h.control.failPaint = false; await h.frame(1165);
  assert.equal(h.logs.paints.at(-1)?.text, '저장 완료');
  assert.equal(h.statusEl.textContent, '저장 완료', 'recovered DONE mirrors to #status');
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '', 'acknowledge clears with the frame');
});

test('S06-01 packs 2-6 keep #status text on quick-save acknowledge', () => {
  // Same acknowledge production path with a legacy (non-nativePack1) owner:
  // the port's '저장완료 (slot)' text stays in #status.
  const h = fixture(); h.c.session.gamePack = { id: 2 }; h.c.GAME_PACK = { id: 2 };
  h.c.timerRun = { ...h.c.timerRun, running: false };
  h.c.quickSaveGen = 4;
  h.c.quickSaveState = { gen: 4, phase: quick.QUICKSAVE_PHASE_DONE, session: h.session, token: 1 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  h.statusEl.textContent = '저장완료 (quick)';
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '저장완료 (quick)', 'packs 2-6 keep their texts');
});
