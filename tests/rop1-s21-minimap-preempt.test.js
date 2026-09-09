// S21-01: a minimap pre-empted by a hotspot event must not keep the B132
// play-time pause through the whole event.
//
// Native ground truth (scratch/apk/assets/guest/libroomofprey1.arm32):
// - GameFrame_KeyProcess '*' slot 0x3d8b4 -> 0x3da00..0x3da14 calls only
//   GameFrame_TimerPause(1) 0x3d0cc and MiniMap_OnMsgMiniMap 0x56504. It
//   never calls GameFrame_PlaytimePause 0x3d6d8 (the six static call sites are
//   0x3d758 ShowNotify, 0x3d774 HideNotify, 0x3d900 notebook, 0x3da24
//   quick save, 0x3dddc GameFrame_Process, 0x573e8 Network_AfterHappyEnd).
// - MiniMap_Render 0x56598 -> GMenuFrame_drawMap 0x3afe0 -> drawMap 0x4f71c
//   -> Cursor_drawCursor 0x30a98; its last OK-motion frame tail-calls
//   Cursor_doingOkKey 0x309e4 at 0x30c08.
// - Cursor_doingOkKey 0x30a20 EventMgr_OnEventMsgOkKey 0x394e8 ->
//   EventMgr_OnMsgEvent 0x377f0 installs EventMgr; 0x30a44 only
//   GameFrame_TimerPause(1). GameFrame+0x30 stays 0, so play time runs
//   through the pre-empting event until the room's GameFrame_Process 0x3dddc
//   pauses again for whatever comes next.
//
// Approved ROP1-B132 keeps the minimap dwell itself out of play time in the
// port; this file pins that only the dwell is excluded: when the dispatched
// OK hands the frame to the event, the pause ends at that moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMinimapPreemptHost } from './helpers/s21-minimap-preempt-host.js';

const FRAME_MS = 55;

async function settleCamera(h, max = 10) {
  for (let i = 0; i < max && h.session.snapshot().cursorCameraTarget; i += 1) {
    await h.frame();
  }
  assert.equal(h.session.snapshot().cursorCameraTarget, null, 'cursor camera settled');
}

async function okayThenStar(h) {
  h.standOn(13, 25); // shipped map 5 zone 3 (6,18,15x14, event 3)
  await settleCamera(h);
  assert.deepEqual(h.session.nativeCursorInput?.contact?.hit,
    { kind: 'zone', index: 0, eventId: 3 });
  h.pressOk();
  await h.frame();
  // Process starts the examine motion and the same frame's room Render
  // (drawMap -> Cursor_drawCursor 0x30a98) advances it to frame 1.
  const confirmation = h.session.nativeCursorInput?.confirmation;
  assert.ok(confirmation, 'examine confirmation started in GameFrame_Process');
  assert.equal(confirmation.frame, 1);
  assert.equal(h.pressStar(), false, "'*' is queued for the next Process, not opened here");
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  await h.frame(); // Process admits '*' -> MiniMap_OnMsgMiniMap + B132 pause
}

function snapshotClock(c) {
  return { playtimeMs: c.playtimeMs, paused: c.retainedNativePlaytimePaused };
}

test('S21-01: play time runs through a hotspot event that pre-empts the minimap', async () => {
  const star = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, session, controller } = star;
  await okayThenStar(star);
  assert.equal(controller.isOpen(), true, 'minimap open during the examine motion');
  assert.equal(c.retainedNativePlaytimePaused, true, 'B132 pause installed at open');
  const starStart = c.playtimeMs;

  const rows = [];
  let closed = false;
  for (let i = 0; i < 40; i += 1) {
    const before = snapshotClock(c);
    await star.frame();
    const wait = session.snapshot().wait;
    rows.push({ i, dp: c.playtimeMs - before.playtimeMs, paused: c.retainedNativePlaytimePaused,
      open: controller.isOpen(), wait });
    if (!controller.isOpen()) closed = true;
  }
  assert.equal(closed, true, 'minimap closed when the OK dispatch handed the frame to EventMgr');

  // MiniMap_Render 0x56598 finishes the examine motion and Cursor_doingOkKey
  // 0x309e4 starts the event inside the minimap's own Render.
  const closeIndex = rows.findIndex(row => !row.open);
  assert.ok(closeIndex > 0, 'minimap was open for at least one Render');
  assert.notEqual(rows[closeIndex].wait, null, 'the dispatched event owns the frame at the close');
  assert.equal(rows[closeIndex].paused, false,
    'B132 pause ends at the forced close; the APK never paused play time here');
  assert.equal(c.retainedNativePlaytimePaused, false);

  // Every frame after the close is event time and is charged: the APK keeps
  // GameFrame+0x30 at 0 through the whole event.
  const eventFrames = rows.slice(closeIndex + 1).filter(row => row.wait !== null);
  assert.ok(eventFrames.length >= 25, `event spans the observation window (${eventFrames.length})`);
  for (const row of eventFrames) {
    assert.equal(row.paused, false, `event frame ${row.i} must not pause play time`);
    assert.equal(row.dp, FRAME_MS, `event frame ${row.i} must charge one room frame`);
  }

  // Control: the same OK without '*' charges the event frames too; the only
  // difference is the minimap dwell the approved B132 excludes.
  const control = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  control.standOn(13, 25);
  await settleCamera(control);
  control.pressOk();
  await control.frame();
  assert.equal(control.session.nativeCursorInput.confirmation.frame, 1);
  assert.equal(control.c.retainedNativePlaytimePaused, false);
  const controlStart = control.c.playtimeMs;
  const controlRows = [];
  for (let i = 0; i < 40; i += 1) {
    const before = control.c.playtimeMs;
    await control.frame();
    controlRows.push({ dp: control.c.playtimeMs - before, wait: control.session.snapshot().wait,
      paused: control.c.retainedNativePlaytimePaused });
  }
  const controlTotal = control.c.playtimeMs - controlStart;
  const starTotal = c.playtimeMs - starStart;
  const dwellFrames = rows.filter(row => row.dp === 0).length;
  assert.equal(controlRows.filter(row => row.paused).length, 0, 'control never pauses play time');
  assert.ok(controlRows.filter(row => row.wait !== null).length >= 25, 'control event spans the window');
  assert.equal(controlTotal - starTotal, dwellFrames * FRAME_MS,
    'only the minimap dwell is missing from the pre-empted run');
  assert.ok(dwellFrames >= 1 && dwellFrames <= 4, `dwell is a few Render frames (${dwellFrames})`);
});

test('S21-01: an ordinary minimap close still excludes only its own dwell', async () => {
  const h = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, controller } = h;
  for (let i = 0; i < 3; i += 1) await h.frame();
  const start = c.playtimeMs;
  assert.equal(h.pressStar(), false);
  await h.frame();
  assert.equal(controller.isOpen(), true);
  assert.equal(c.retainedNativePlaytimePaused, true);
  const atOpen = c.playtimeMs;
  let dwell = 0;
  for (let i = 0; i < 4; i += 1) {
    const before = c.playtimeMs;
    await h.frame();
    if (c.playtimeMs === before) dwell += 1;
  }
  assert.equal(c.playtimeMs, atOpen, 'minimap dwell is not play time');
  assert.equal(controller.close(), true, 'MiniMap_KeyPressed 0x566d4 ordinary close');
  // Close hands the frame back to GameFrame; its next Process resumes the
  // play-time clock (0x3dddc), the same path the S21-01 fix uses.
  const afterClose = c.playtimeMs;
  for (let i = 0; i < 6; i += 1) await h.frame();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.playtimeMs - afterClose, 5 * FRAME_MS, 'room frames after the Process are charged');
  assert.ok(dwell >= 3);
  assert.ok(c.playtimeMs - start > 0);
});

// S21-03: MiniMap_Render's drawMap -> Cursor_drawCursor tail-calls
// Cursor_doingOkKey 0x309e4. EventMgr_checkAndDoEvent 0x3943c -> EventMgr_tick
// 0x39380 returns 0 for a function with no blocking opcode; EventMgr_tickEvent
// 0x39510 then runs EventMgr_endEvent(1) + GameFrame_SetElementFunc 0x3dbbc
// (0x39640..0x39660) inside the same Render. The room callbacks replace the
// minimap after that one frame even though the room is idle again.
test('S21-03: minimap closes when the dispatched event ends at once', async () => {
  // Shipped map 5 zone 3 (6,18,15x14) selects the empty function 8 after
  // condition bit 37 is set (map 5 function 10, item 18 use).
  const h = makeMinimapPreemptHost({ mapId: 5, eventBit: 37, frameLoop: true });
  const { c, session, controller } = h;
  c.timerRun = { running: false, endsAt: 0, remainingMs: 60000, minutes: 1 };
  h.standOn(13, 25);
  await settleCamera(h);
  assert.deepEqual(session.nativeCursorInput?.contact?.hit,
    { kind: 'zone', index: 0, eventId: 3 });
  h.pressOk();
  await h.frame();
  assert.equal(session.nativeCursorInput.confirmation.frame, 1);
  h.pressStar();
  await h.frame();
  assert.equal(controller.isOpen(), true, 'minimap open during the examine motion');
  assert.equal(c.retainedNativePlaytimePaused, true);

  let closedAt = -1;
  for (let i = 0; i < 8; i += 1) {
    await h.frame();
    if (!controller.isOpen()) { closedAt = i; break; }
  }
  assert.ok(closedAt >= 0, 'minimap gone after the OK motion finishes inside its own Render');
  assert.equal(session.snapshot().wait, null, 'the empty function ended in its first tick');
  assert.equal(session.nativeCursorInput.confirmation, null, 'the OK dispatch ran');
  // GameFrame_SetElementFunc 0x4df7c (initTouchPoint) rechecks the room point
  // on the next Process; the port models it with nativeCursorNeedsCheck.
  assert.equal(session.nativeCursorNeedsCheck, true, 'GameFrame_SetElementFunc touch point reset');
  // The B132 pause ends with the minimap (S21-01 rule) and the next room
  // Process resumes both clocks (GameFrame_Process 0x3dde4..0x3dde8).
  assert.equal(c.retainedNativePlaytimePaused, false);
  const before = c.playtimeMs;
  await h.frame();
  assert.equal(c.timerRun.running, true, 'gas timer resumes from the next room tick');
  assert.equal(c.playtimeMs - before, FRAME_MS, 'play time resumes from the next room tick');
  for (let i = 0; i < 4; i += 1) {
    const frameBefore = c.playtimeMs;
    await h.frame();
    assert.equal(c.playtimeMs - frameBefore, FRAME_MS);
  }
});

test('S21-03: an OK that finds no event keeps the minimap open', async () => {
  const h = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, session, controller } = h;
  h.standOn(105, 30); // map 5 open floor, no zone, no door
  await settleCamera(h);
  assert.equal(session.nativeCursorInput?.contact?.hit, null);
  h.pressOk();
  await h.frame();
  assert.equal(session.nativeCursorInput.confirmation.frame, 1);
  h.pressStar();
  await h.frame();
  assert.equal(controller.isOpen(), true);
  const atOpen = c.playtimeMs;
  for (let i = 0; i < 6; i += 1) {
    await h.frame();
    assert.equal(controller.isOpen(), true, 'no dispatch -> MiniMap callbacks stay installed');
    assert.equal(c.retainedNativePlaytimePaused, true);
  }
  assert.equal(session.nativeCursorInput.confirmation, null, 'the OK motion still completed');
  assert.equal(c.playtimeMs, atOpen, 'minimap dwell stays excluded while it is open');
});
