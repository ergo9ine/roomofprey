import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import { appSource, hostContext } from './helpers/s07-host.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

let timerCallback;
function findCallback(node) {
  if (!node || typeof node !== 'object' || timerCallback) return;
  if (node.type === 'Property' && node.key.name === 'onTimerPause'
    && appSource.slice(node.start, node.end).includes('mg.miniPaused')) {
    timerCallback = appSource.slice(node.value.start, node.value.end); return;
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(findCallback);
    else if (value && typeof value === 'object') findCallback(value);
  }
}
findCallback(parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }));
assert.ok(timerCallback, 'actual mounted minigame timer callback');

function fixture(id, intro = false) {
  let clock = 1000;
  const timerPaintOwner = { consumed: false, failed: false };
  const c = hostContext(['pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs',
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, appHidden: false, paused: false,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: 'minigame' }) },
    lastSnap: { wait: 'minigame' }, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, isRoomIdle: () => false,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingAppTimerResume: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000, gameTickMs: 55,
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, epoch: 0 } }),
    Date: { now: () => clock }, performance: { now: () => clock },
    timerPaintOwner, lastPanelSig: null, syncChrome() {},
    mg: { id, miniPaused: true, timerPaintOwner },
  });
  const session = new MiniGameSession({ id });
  if (!intro) session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1, autoStart: false, now: () => clock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onTimerPause: vm.runInContext(`(${timerCallback})`, c),
  });
  c.mg.controller = controller;
  return { c, controller, at(value) { clock = value; } };
}

// MiniGame_HideNotify 0x53b50 and ShowNotify 0x53b08 omit TimerPause in the APK.
// Approved ROP1-B84 pauses gas through the real controller and mounted host callback.
for (let id = 0; id <= 6; id++) test(`ROP1-B84: mini${id} hide/show preserves the armed gas remainder`, () => {
  const h = fixture(id), c = h.c;
  try {
    h.at(2000); c.onAppHidden(() => h.controller.setActive(false, { appNotification: true }));
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 59000);
    h.at(12000); assert.equal(c.timerRemainingMs(), 59000);
    c.onAppVisible(() => h.controller.setActive(true, { appNotification: true }));
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 71000);
    assert.equal(c.retainedNativePlaytimePaused, false, 'gas identity change cannot strand playtime pause');
    h.at(13000); assert.equal(c.timerRemainingMs(), 58000);
  } finally { h.controller.destroy(); }
});

test('ROP1-B84: hidden instruction popup remains paused on Show', () => {
  const h = fixture(1, true), c = h.c;
  try {
    c.onAppHidden(() => h.controller.setActive(false, { appNotification: true }));
    h.at(12000); c.onAppVisible(() => h.controller.setActive(true, { appNotification: true }));
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 60000);
  } finally { h.controller.destroy(); }
});
