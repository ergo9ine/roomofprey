// Approved ROP1-B108 (S21-01, round 9): Hide/Show in an EventMgr frame pauses
// a running gas timer and resumes it only when this Hide paused it.
//
// Native ground truth (libroomofprey1.arm32):
// - EventMgr_setParam1 (0x38734, jump table 0x387ac -> 0x38860) dispatches
//   opcode 22 to GameFrame_TimerOn (0x3d144 at 0x3887c) with minutes * 0xea60.
// - GameFrame_TimerOn (0x3d144) stores limit [T+8], samples MC_knlCurrentTime
//   into [T+0x10] (0x3d15c), and calls GameFrame_TimerPause(0) (0x3d168),
//   leaving the countdown running through subsequent EventMgr dialogue frames.
// - EventMgr_OnMsgEvent (0x377f0 -> MainFrame_ElementAt 0x4da70 at 0x37840)
//   installs Hide = MainFrame_HideNotifySM (0x4e230) and Show =
//   MainFrame_ShowNotifySM (0x4e228), omitting GameFrame_TimerPause(1)
//   (called only in GameFrame_HideNotify 0x3d768 -> 0x3d780), so hidden wall
//   time elapsed in GameFrame_drawTimer (0x3d240, unpaused branch 0x3d650..
//   0x3d6a0, expiry tail 0x3d620).
// - Approved ROP1-B108 pauses a running EventMgr gas timer on Hide (after
//   PlaytimePause 0x3d774) and resumes it on Show (after PlaytimePause 0x3d758
//   and before MyTimer_setTimer 0x4e264) only when this Hide paused it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { hostContext } from './helpers/s07-host.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function advanceUntilIdleOrTimer(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 300) {
    if (session.effects.some(e => e.type === 'timer')) return 'timer';
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function tickUntilDialogue(session) {
  let guard = 0;
  while (session.wait !== 'dialogue' && (session.wait !== null || session.funcQueue.length > 0) && guard++ < 50) {
    session.tick();
    if (session.wait !== 'loader' && session.wait !== 'dialogue') session.didRender();
  }
  return session.wait;
}

function makeShippedMap17Host({ packId = 1 } = {}) {
  let now = 1000;
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17);
  advanceUntilIdleOrTimer(session);
  session.drainEffects();

  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'onAppHidden', 'onAppVisible', 'processEffects', 'finishNativeRoomTimerPaint',
  ], {
    GAME_PACK: { id: packId },
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    lastTick: 1000,
    gameTickMs: 55,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, deadline: 1055, busy: false, epoch: 0 } }),
    gate: { isCurrent: t => t === c.request },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap?.wait === null,
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    ensureTrack() {},
    trackKeyFor() { return null; },
    syncChrome() {},
  });

  return {
    c,
    session,
    at(ms) { now = ms; },
  };
}

test('Approved ROP1-B108/ROP1-B267 (S21-01/S18-02): shipped map 17 opcode-22 dialogue Hide/Show keeps the B267 paused gas', () => {
  const h = makeShippedMap17Host();
  const { c, session } = h;

  // Ordinary shipped map 17 play: inspect 5, inspect 5, inspect 2 reaches
  // chunk 14 opcode 22 (10-minute gas timer) followed by dialogue 43/44.
  for (const eventId of [5, 5]) {
    session.inspect(eventId);
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
  }
  session.inspect(2);
  assert.equal(advanceUntilIdleOrTimer(session), 'timer');
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.dialogue?.textId, 43);

  c.lastSnap = session.snapshot();
  c.processEffects(session.drainEffects(), c.request, session);
  // Approved ROP1-B267: armed paused while the instruction dialogue owns the frame.
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(c.timerRemainingMs(), 600000);

  // 2 s visible reading in dialogue 43, then background the app for 10 full minutes.
  // The B267 pause predates Hide, so Hide/Show leave the paused clock untouched.
  h.at(3000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.bankedElapsedMs, 0);
  assert.equal(c.timerRemainingMs(), 600000);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 2000);

  // 600 s hidden: the paused clock does not elapse.
  h.at(603000);
  assert.equal(c.timerRemainingMs(), 600000, 'hidden time does not elapse on the EventMgr gas clock');

  c.onAppVisible();
  assert.equal(c.timerRun.running, false, 'Show does not unpause a clock paused before Hide');
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 603000);

  // Finish dialogues 43 and 44 (1 s visible) and paint the returned room.
  h.at(604000);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);

  const rem = c.timerRemainingMs();
  assert.equal(rem, 600000);
  const receipt = {
    session,
    request: c.request,
    timer: c.timerRun,
    mapId: 17,
    remainingMs: rem,
    expiryRemainingMs: rem,
    consumed: false,
  };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), false, 'first returned room paint does not expire');
  assert.equal(getSwitchEvent(session.game, 110), 0);
});

test('Approved ROP1-B108 (S21-01): already-paused hotspot dialogue gas stays paused across EventMgr Hide/Show', () => {
  const h = makeShippedMap17Host();
  const { c, session } = h;

  c.startTimer(5, c.request);
  h.at(4000);
  // Cursor_doingOkKey 0x30a44 pauses gas before dispatching a room inspection dialogue.
  c.pauseTimer({ preserveKeys: true });
  const pausedIdentity = c.timerRun;
  assert.equal(pausedIdentity.running, false);
  assert.equal(c.timerRemainingMs(), 297000);

  session.inspect(5);
  assert.equal(tickUntilDialogue(session), 'dialogue');
  c.lastSnap = session.snapshot();

  h.at(6000);
  c.onAppHidden();
  assert.equal(c.timerRun, pausedIdentity, 'Hide leaves an already-paused EventMgr gas timer untouched');
  assert.equal(c.timerRun.running, false);

  h.at(26000);
  c.onAppVisible();
  assert.equal(c.timerRun, pausedIdentity, 'Show does not unpause a gas timer that was already paused before Hide');
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRemainingMs(), 297000);
});

test('Approved ROP1-B108 (S21-01): terminal owners keep their gas clock policy and non-pack1 keeps pauseTimer/resumeTimer', () => {
  for (const terminalWait of ['gameover', 'credits']) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    c.startTimer(5, c.request);
    session.wait = terminalWait;
    c.lastSnap = session.snapshot();

    h.at(5000);
    c.onAppHidden();
    assert.equal(c.timerRun.running, true, `${terminalWait} Hide leaves gas untouched`);
    h.at(15000);
    c.onAppVisible();
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 301000, `${terminalWait} anchor is unchanged`);
  }

  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeShippedMap17Host({ packId });
    const { c, session } = h;
    c.startTimer(5, c.request);
    session.inspect(5);
    assert.equal(tickUntilDialogue(session), 'dialogue');
    h.at(5000);
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, false, `pack ${packId} uses shared pauseTimer()`);
    h.at(15000);
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `pack ${packId} uses shared resumeTimer()`);
    assert.equal(c.timerRun.endsAt, 15000 + 296000);
  }
});

test('S21-01: LoadFrame MainFrame_Null Hide/Show keeps an inherited running gas timer running and expires at next room paint', () => {
  // LoadFrame_SetElementFunc (0x4d4ec -> MainFrame_ElementAt 0x4da70 at 0x4d528)
  // loads GOT slot 0x148 = MainFrame_Null (0x4d974) for both Show ([sp+4] at
  // 0x4d520) and Hide ([sp] at 0x4d524). LoadFrame must not be classified as
  // EventMgr under Approved ROP1-B108: limit 300000 anchored at 1000, Hide at
  // 3000 and Show at 303000 stays running while hidden and expires at the next
  // GameFrame_drawTimer (0x3d240) room paint.
  const h = makeShippedMap17Host();
  const { c, session } = h;

  session.game.timer = { minutes: 5, running: true };
  c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);
  const initialTimer = c.timerRun;
  assert.equal(initialTimer.running, true);
  assert.equal(initialTimer.remainingMs, 300000);
  assert.equal(initialTimer.endsAt, 301000);

  session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
  session.wait = 'loader';
  c.lastSnap = session.snapshot();

  h.at(3000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, true, 'LoadFrame Null Hide keeps gas timer running');
  assert.equal(c.timerRun, initialTimer);
  assert.equal(c.pendingAppTimerResume?.pausedGas, false);

  h.at(303000);
  c.onAppVisible();
  assert.equal(c.timerRun.running, true, 'LoadFrame Null Show preserves running gas timer');
  assert.equal(c.timerRun, initialTimer);
  assert.equal(c.timerRun.endsAt, 301000);
  assert.equal(c.timerRemainingMs(), 0);
  assert.equal(c.timerRemainingMs(true), -2000);

  // Complete LoadFrame into the room and deliver the first room paint.
  session.tick();
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);

  const receipt = {
    session,
    request: c.request,
    timer: c.timerRun,
    mapId: 17,
    remainingMs: c.timerRemainingMs(),
    expiryRemainingMs: c.timerRemainingMs(true),
    consumed: false,
  };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true, 'next room paint expires overdue LoadFrame gas timer');
  assert.equal(getSwitchEvent(session.game, 110), 1);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 0);
});

test('S21-01: LoadFrame gas boundary (299999 survives, 300000 expires) and isolated loader/pendingLoader guards', () => {
  for (const [showAt, shouldExpire] of [[300999, false], [301000, true]]) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    session.game.timer = { minutes: 5, running: true };
    c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);
    session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
    session.wait = 'loader';
    c.lastSnap = session.snapshot();

    h.at(3000);
    c.onAppHidden();
    assert.equal(c.timerRun.running, true);
    h.at(showAt);
    c.onAppVisible();
    assert.equal(c.timerRun.running, true);

    session.tick();
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
    c.lastSnap = session.snapshot();

    const receipt = {
      session,
      request: c.request,
      timer: c.timerRun,
      mapId: 17,
      remainingMs: c.timerRemainingMs(),
      expiryRemainingMs: c.timerRemainingMs(true),
      consumed: false,
    };
    assert.equal(c.finishNativeRoomTimerPaint(receipt), shouldExpire, `showAt=${showAt}`);
    assert.equal(getSwitchEvent(session.game, 110), shouldExpire ? 1 : 0, `switch 110 at showAt=${showAt}`);
  }

  // Isolated pendingLoader without wait='loader' and wait='loader' without pendingLoader also stay native Null.
  for (const mode of ['pendingLoader-only', 'wait-loader-only']) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    c.startTimer(5, c.request);
    if (mode === 'pendingLoader-only') {
      session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
      session.wait = 'dialogue';
    } else {
      session.snapshot = () => ({ wait: 'loader', pendingLoader: null, mapId: 17 });
    }
    h.at(3000);
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, true, `${mode}: Hide keeps gas running`);
    h.at(303000);
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `${mode}: Show keeps original gas anchor`);
    assert.equal(c.timerRun.endsAt, 301000, `${mode}: endsAt preserved`);
  }
});
