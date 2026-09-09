/** RoP2 render-pack room/HUD additions: the chapter-timer readout
 *  (GameFrame_drawTimer @0x45108, spec timer.md) and the pack-2 map viewport
 *  (Map_initVar @0x5c334, spec input.md) — plus the guarantee that the
 *  SHARED src/render/viewport.js keeps RoP1 behaviour byte-identical. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP2_TIMER_HUD,
  roP2TimerReadout,
  planTimerHud,
  paintRoP2TimerHud,
  isRoP2IdleRoomOwner,
  ROP2_VIEWPORT,
  rop2MapView,
  rop2WorldToScreen,
  rop2ScreenToWorld,
} from '../src/render/rop2/room.js';
import {
  VIEWPORT,
  viewportGeometry,
  worldToScreen,
  screenToWorld,
  cameraForCenter,
} from '../src/render/viewport.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/* ------------------------------------------------------------- timer HUD */

test('i/IMG_TIMER strip: 99x13, 11 cells of 9x13, ":" is cell 10 (numeric manifest + 0x4518c magic-div)', () => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_TIMER');
  const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
  assert.deepEqual([img.width, img.height], [99, 13]);
  assert.equal(img.width % 11, 0);
  assert.equal(img.width / 11, ROP2_TIMER_HUD.frameWidth);
  assert.equal(ROP2_TIMER_HUD.record, 'i/IMG_TIMER'); // TimerOn 0x431c0 GM_LoadImage, literal 0x86090 (resolved from the binary)
  assert.equal(ROP2_TIMER_HUD.colonCell, 10); // srcX 10*fw @0x453e8-0x45420
});

test('readout is MM:SS:CC — the /3600000 hours term is discarded (0x45198-0x451ac), minutes 0..59', () => {
  // 10-minute chapter timer (scene 24 op28 = 10 min) at 4250 ms burned:
  const digits = roP2TimerReadout(600000 - 4250);
  assert.deepEqual(
    [digits.minutes, digits.minutesTens, digits.minutesOnes, digits.seconds, digits.secondsTens, digits.secondsOnes, digits.centis, digits.centisTens, digits.centisOnes],
    [9, 0, 9, 55, 5, 5, 75, 7, 5],
  );
  // exactly full: 09:59 -> minutes floor at 59 max, hours never shown
  const full = roP2TimerReadout(600000);
  assert.deepEqual([full.minutes, full.seconds, full.centis], [10, 0, 0]);
  // >= 1 h: native divides hours out and shows only the <60-min tail (quirk pinned)
  assert.equal(roP2TimerReadout(3600000 + 15000).minutes, 0, '65 min reads as 00:15');
  assert.equal(roP2TimerReadout(3600000 + 15000).seconds, 15);
  // remain <= 0 draws 00:00:00 for the one expiry frame (forced-zero 0x45254 path)
  const zero = roP2TimerReadout(-5);
  assert.deepEqual([zero.minutes, zero.seconds, zero.centis], [0, 0, 0]);
  assert.throws(() => roP2TimerReadout(Number.NaN), RangeError);
});

test('timer HUD plan: 8 cells at x 90,98,106,110,118,126,130,138, y = showY-19 (0x45174/0x45188/0x4523c + the 8 GM_DrawEffectClip sites)', () => {
  const digits = roP2TimerReadout(595750); // 09:55:75
  const ops = planTimerHud({ readout: digits, showY: 50 });
  assert.equal(ops.length, 8);
  assert.deepEqual(ops.map((o) => o.x), [90, 98, 106, 110, 118, 126, 130, 138]);
  assert.ok(ops.every((o) => o.y === 50 - 19), 'y = showY - 0x13 (0x4523c)');
  assert.ok(ops.every((o) => o.y === 31));
  assert.deepEqual(ops.map((o) => o.srcX), [0 * 9, 9 * 9, 10 * 9, 5 * 9, 5 * 9, 10 * 9, 7 * 9, 5 * 9]);
  // MOVE (room-paint sweep): byte-domain alpha fields are *255 per
  // alpha-domains.js (value still the mov lr,#0xff byte).
  assert.ok(ops.every((o) => o.w === 9 && o.h === 13 && o.alpha255 === 255 && o.record === 'i/IMG_TIMER'));
  assert.deepEqual(ROP2_TIMER_HUD.layout.map(String), ['MM/10', 'MM%10', ':', 'SS/10', 'SS%10', ':', 'CS/10', 'CS%10']);
});

test('timer HUD guards: invisible/off timer draws NOTHING (0x45140 G+0x44 null / 0x4515c limit==0)', () => {
  const digits = roP2TimerReadout(60000);
  assert.deepEqual(planTimerHud({ readout: digits, showY: 50, visible: false }), []);
});

test('ME-1: the room-timer HUD gate opens ONLY on the idle GameFrame owner (no wait, empty queue)', () => {
  // GameFrame_drawTimer @0x45108 has exactly 2 direct callers (native xref):
  // GameFrame_Render+0x30 @0x45880 (arg 0) and the MiniGame PLAY tail
  // @0x687a8 (arg 1, its own feed — not this gate). EventMgr_Render
  // @0x3fb08..@0x3fe14 contains no drawTimer call, so dialogue/select/
  // popup/script frames paint no chapter digits. Same idle test as the
  // drawUI/situation gating (boot.js renderRoom idleOwner).
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [] }), true, 'idle room: paints');
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: undefined }), true, 'missing queue reads empty');
  for (const wait of ['dialogue', 'select', 'popup', 'screenFx', 'delay', 'title', 'minigame', 'gameover', 'credits', 'yield']) {
    assert.equal(isRoP2IdleRoomOwner({ wait, funcQueue: [] }), false, `${wait} frames: no chapter digits`);
  }
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [{ id: 18 }] }), false, 'busy queue: the event still owns the frame');
  assert.equal(isRoP2IdleRoomOwner(null), false, 'no session: fail closed');
  assert.equal(isRoP2IdleRoomOwner(undefined), false, 'no session: fail closed');
});

test('ME-1: paintRoP2RoomTimerHud is gated on the idle owner; the idle room still paints 8 cells', () => {
  // Production caller: src/app.js startRoP2 paintRoP2RoomTimerHud (the
  // GameFrame_Render @0x45880 drawTimer(0) mirror). Both overlay passes (the
  // rAF paintRoP2Overlays and rop2RepaintNow's tail) funnel through it, so
  // the gate inside covers every event frame at once.
  // S11-05 lets the confirming GameFrame render keep its drawTimer tail even
  // though the dispatch already installed the next EventMgr wait; the normal
  // owner gate is unchanged when the override is not set.
  // S15-01-RF2: QuikSave_Render @0x465e4 keeps its own GameFrame_Render
  // @0x46674 on the trigger frame — drawTimer(0) @0x45880 paints the digits
  // before the alarm/expiry dispatch @0x457b0/@0x457f4 installs the NEXT
  // frame's EventMgr owner, so the held trigger frame must paint them too.
  assert.match(APP_SRC, /function paintRoP2RoomTimerHud\(gameFrameOwnerOverride = false\) \{[\s\S]{0,2500}?if \(!gameFrameOwnerOverride && !quikSaveFrameHold && !isRoP2IdleRoomOwner\(session\)\) return;/,
    'the room HUD returns unless the GameFrame owns the frame (S11-05 override / S15-01-RF2 held QuikSave frame)');
  assert.match(APP_SRC, /quikSaveFrameHold = typeof rop2WorldSavePopupFrame !== 'undefined'[\s\S]{0,80}rop2WorldSavePopupFrame === true/,
    'the held QuikSave trigger frame is what opens the drawTimer gate');
  assert.ok(APP_SRC.includes('timer2.loaded'), 'the G+0x44 loaded guard stays (@0x45140)');
  assert.ok(APP_SRC.includes('limitMs > 0'), 'the limit!=0 guard stays (@0x4514c)');
  // The gate opens on idle AND the planner still yields the 8 digit cells.
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [] }), true);
  const ops = planTimerHud({ readout: roP2TimerReadout(595750), showY: 50 });
  assert.equal(ops.length, 8, 'idle room with an armed timer: 8 cells');
});

test('ME-3: the expiry one-shot paints one 00:00:00 frame through both production feeds', () => {
  // The expiring poll's entry-sampled remain (<= 0) bypasses the
  // loaded/limit AND idle gates exactly once (native draws BEFORE the
  // @0x457c0 tail in the same call): the room feed
  // (paintRoP2RoomTimerHud) and the minigame PLAY feed
  // (paintRoP2MiniFrame miniRoomTimer) each consume it; rop2PaintFrame
  // paints mini XOR overlays, so exactly one live canvas wins it.
  assert.match(APP_SRC, /function paintRoP2RoomTimerHud\([^)]*\) \{[\s\S]{0,2500}?takeTimerExpiryPaint/,
    'the room HUD consumes the one-shot before the loaded/limit/idle guards');
  assert.match(APP_SRC, /function paintRoP2MiniFrame\(\) \{[\s\S]{0,2500}?takeTimerExpiryPaint/,
    'the minigame PLAY feed consumes the one-shot for drawTimer(1)');
  for (const remain of [0, -100]) {
    const ops = planTimerHud({ readout: roP2TimerReadout(remain), showY: 50 });
    assert.equal(ops.length, 8, `remain ${remain}: 8 zero cells planned`);
    assert.deepEqual(ops.map((o) => o.srcX), [0, 0, 90, 0, 0, 90, 0, 0], '00:00:00 cells');
  }
});

/* -------------------------------------------------------- pack-2 viewport */

test('RoP2 DP rect is (0,50,240,300) — Map_initVar, NOT RoP1 (0,52,240,296) (0x5c34c/0x5c35c/0x5c36c/0x5c374/0x5c38c)', () => {
  assert.deepEqual({ ...ROP2_VIEWPORT }, { x: 0, y: 50, w: 240, h: 300 });
  assert.notDeepEqual({ ...ROP2_VIEWPORT }, { ...VIEWPORT }); // the correction input.md demands (2 px higher, 4 px taller)
});

test('Map_initVar derivation: 300x400 and 200x200 reference vectors (0x5c39c-0x5c494)', () => {
  const tall = rop2MapView(300, 400);
  assert.deepEqual(
    { showX: tall.showX, showW: tall.showW, camX: tall.camX, scrollX: tall.scrollX, maxCamX: tall.maxCamX, showY: tall.showY, showH: tall.showH, camY: tall.camY, scrollY: tall.scrollY, maxCamY: tall.maxCamY },
    { showX: 0, showW: 240, camX: 30, scrollX: 1, maxCamX: 60, showY: 50, showH: 300, camY: 50, scrollY: 1, maxCamY: 100 },
  );
  const small = rop2MapView(200, 200);
  assert.deepEqual(
    { showX: small.showX, showW: small.showW, camX: small.camX, scrollX: small.scrollX, showY: small.showY, showH: small.showH, camY: small.camY, scrollY: small.scrollY },
    { showX: 20, showW: 200, camX: 0, scrollX: 0, showY: 100, showH: 200, camY: 0, scrollY: 0 },
  );
  // camera clamps into [0,maxCam]
  assert.equal(rop2MapView(300, 400, { camX: 999 }).camX, 60);
  assert.equal(rop2MapView(300, 400, { camX: -5 }).camX, 0);
});

test('one transform shared by renderer + hit test: screen = world + show - cam, round-trips inside the show rect (Cursor_drawCursor 0x30f58)', () => {
  const view = rop2MapView(300, 400, { camX: 12, camY: 40 });
  assert.deepEqual(rop2WorldToScreen(100, 200, view), { x: 100 + (0 - 12), y: 200 + (50 - 40) });
  const p = { x: 155, y: 260 };
  assert.deepEqual(rop2ScreenToWorld(...Object.values(rop2WorldToScreen(p.x, p.y, view)), view), p);
});

/* ------------------------------------ RoP1 byte-identical (shared file!) */

test('RoP1 exports in src/render/viewport.js are UNCHANGED golden vectors (additive-only proof)', () => {
  assert.deepEqual({ ...VIEWPORT }, { x: 0, y: 52, w: 240, h: 296 }); // loadResource 0x507a4..0x507d8
  const large = viewportGeometry(300, 400);
  assert.deepEqual(large, {
    mapW: 300, mapH: 400, camX: 30, camY: 52, originX: -30, originY: 0, displayedW: 240, displayedH: 296,
  });
  const small = viewportGeometry(200, 200);
  assert.deepEqual(small, {
    mapW: 200, mapH: 200, camX: 0, camY: 0, originX: 20, originY: 100, displayedW: 200, displayedH: 200,
  });
  assert.deepEqual(worldToScreen(100, 100, large), { x: 70, y: 100 });
  assert.deepEqual(screenToWorld(70, 100, large), { x: 100, y: 100 });
  assert.deepEqual(cameraForCenter(100, 100, 200, 200), { x: 0, y: 0 });
  assert.deepEqual(cameraForCenter(150, 200, 300, 400), { x: 30, y: 52 });
  // the RoP1 path must not have learned about the pack-2 rect:
  assert.equal(ROP2_VIEWPORT.y, 50);
  assert.notEqual(VIEWPORT.y, ROP2_VIEWPORT.y);
});

test('S18-V02: an overdue draw keeps the signed seconds digit and plots srcX -9 (native garbled frame)', () => {
  // GameFrame_drawTimer 0x451b0/0x451e8/0x45218 divide SIGNED (helper
  // 0x82f50); only the millisecond remainder is clamped at 0x45254. With
  // -1000 ms the seconds quotient is -1 and the seconds-ones cell is -1,
  // so the last countdown frame selects sheet column -9.
  const d = roP2TimerReadout(-1000);
  assert.equal(d.minutes, 0);
  assert.equal(d.seconds, -1, 'signed seconds quotient (idiv, not a <=0 blanket clamp)');
  assert.equal(d.secondsTens, 0);
  assert.equal(d.secondsOnes, -1, 'signed remainder keeps the -1 digit');
  assert.equal(d.centis, 0, 'the millisecond remainder alone is clamped to 0');
  assert.deepEqual([roP2TimerReadout(-999).seconds, roP2TimerReadout(-999).secondsOnes], [0, 0],
    'down to -999 still reads seconds 0 (all zeros)');
  assert.equal(roP2TimerReadout(-2000).seconds, -2, 'each further second keeps its signed quotient');

  const ops = planTimerHud({ readout: d, showY: 50 });
  assert.equal(ops.length, 8);
  assert.equal(ops[4].srcX, -9, 'seconds-ones cell is sheet column -9 (not repaired to 0)');
  assert.deepEqual(ops.slice(0, 4).map((o) => o.srcX), [0, 0, 90, 0]);
});

test('S18-R4-03 / S18-V02: the HUD painter reproduces the negative source column row-wrap into previous strip row', () => {
  // GM_DrawImageMirrorClip565 @0x51c58..0x5231c: packed 4-bit row addressing reads
  // previous row's end (stride 50 bytes = 100 nibbles). For srcX = -9, rows 1..12 read
  // columns 91..98 of previous rows (strip rows 0..11), painting deterministic 0xd000 colon pixels.
  const calls = [];
  const ctx = { drawImage: (...args) => calls.push(args) };
  const strip = { width: 99, height: 13 };
  const ops = planTimerHud({ readout: roP2TimerReadout(-1000), showY: 50 });
  const audit = paintRoP2TimerHud(ctx, ops, strip);
  assert.equal(audit.painted, 8, '8 cells painted including wrapped overdue cell');
  assert.ok(calls.every(([, sx]) => sx >= 0), 'no negative source x is passed to drawImage');
  const wrappedCall = calls.find(([, sx]) => sx === 91);
  assert.ok(wrappedCall, 'draws wrapped colon pixels from strip srcX 91');
  assert.deepEqual(wrappedCall.slice(1), [91, 0, 8, 12, 118, 32, 8, 12], 'wrapped colon draw parameters');
});
