// Approved ROP1-B232 (S05-V04): a camera pan armed by a scripted cursor glide.
//
// Native (libroomofprey1.arm32):
// - Cursor_moveX 0x31168..0x311a4 (right) / 0x311f8..0x31238 (left) arms
//   setSmoothCameraPixel 0x4ea68 when the glide crosses the 40px dead zone;
//   Cursor_procCursor 0x3149c calls Cursor_moveX for every glide step.
// - EventMgr_tickMovie 0x37e8c..0x37e98 services an opcode 6/7 wait with only
//   Cursor_isCursorMoving / Cursor_procCursor (procCamera 0x37e80 is gated by
//   Map_isEffOn 0x4ee30, false here), so the armed pan cannot run during the
//   event. EventMgr_endEvent 0x3800c / EventMgr_initTemp 0x37f64 never reset
//   it, so the APK scrolls the room by itself after the cutscene and
//   GameFrame_KeyProcess 0x3d7ac refuses keys while `_iCameraState == 1`.
// The port reproduces the APK today; Approved ROP1-B232 drops the reservation
// when the cursor is back inside the dead zone at the end of the glide, while
// keeping the follow toward a hotspot the cursor still stands outside of.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const spritesJson = read('../public/assets/sprites.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const context = { mapsJson, spritesJson, imageDimensions };

function drain(session, { stopAtIdle = false, observe = null } = {}) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 1200) {
    if (observe) observe(session.snapshot());
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else session.tick();
    if (session.wait !== 'loader') session.didRender();
    if (stopAtIdle && isRoomIdle(session.snapshot())) return true;
  }
  return isRoomIdle(session.snapshot());
}

test('ROP1-B232 S05-V04: map 24 second-cycle arrival does not scroll the room or deaden the first idle keys', () => {
  const session = new GameSession({ ...context, clearCount: 1 });
  session.loadMap(24);
  const targets = [];
  const reached = drain(session, {
    observe: snap => {
      if (snap.cursorCameraTarget && targets.at(-1) !== snap.cursorCameraTarget.x) {
        targets.push(snap.cursorCameraTarget.x);
      }
    },
  });
  assert.equal(reached, true, 'the map 24 entry cutscene returns to the room');
  // The shipped entry function 6 glides really arm the pan during the cutscene.
  assert.ok(targets.includes(20), 'the scripted glides arm the 20px pan');
  const idle = session.snapshot();
  assert.deepEqual(idle.camera, { x: 10, y: 0 }, 'the camera stays where the script left it');
  assert.equal(idle.cursor.x, 113);
  assert.equal(idle.cursor.y, 105);
  assert.equal(session.cursorCameraTarget, null, 'the pan does not outlive the glide into the idle room');
  const before = { x: idle.cursor.x, y: idle.cursor.y };
  const move = session.movePlayer(0, -1, { nativeKeyStep: 5 });
  assert.notDeepEqual(move.snapshot.cursor, before, 'the first idle frame accepts a direction key');
  // The next idle ticks keep the camera still.
  for (let i = 0; i < 4; i += 1) { session.tick(); session.didRender(); }
  assert.equal(session.snapshot().camera.x, 10);
});

test('ROP1-B232 S05-V04 control: the first-cycle map 24 cutscene (function 7) still ends at camera 10 with live keys', () => {
  const session = new GameSession({ ...context, clearCount: 0 });
  session.loadMap(24);
  const reached = drain(session);
  assert.equal(reached, true);
  const idle = session.snapshot();
  assert.equal(idle.camera.x, 10);
  assert.equal(session.cursorCameraTarget, null);
  const before = { x: idle.cursor.x, y: idle.cursor.y };
  const move = session.movePlayer(0, -1, { nativeKeyStep: 5 });
  assert.notDeepEqual(move.snapshot.cursor, before);
});

test('ROP1-B232 S05-V04 keeps the useful follow: map 27 event 12 still pans after the event', () => {
  const session = new GameSession({ ...context, clearCount: 0 });
  session.loadMap(27);
  assert.equal(drain(session), true);
  assert.equal(session.inspect(12), true, 'shipped map 27 event 12 dispatches');
  assert.equal(drain(session, { stopAtIdle: true }), true);
  const atReturn = session.snapshot();
  assert.equal(atReturn.cursor.x, 251);
  assert.equal(atReturn.cursor.y, 138);
  assert.equal(atReturn.camera.x, 30);
  assert.deepEqual(session.cursorCameraTarget, { x: 61, y: 0 },
    'the cursor still stands outside the 200px right dead zone, so the follow survives');
  assert.ok(atReturn.cursor.x - atReturn.camera.x > 200);
  let pan = atReturn.camera.x;
  for (let i = 0; i < 8; i += 1) {
    session.tick();
    session.didRender();
    pan = session.snapshot().camera.x;
  }
  assert.ok(pan > 30, 'the room follows the hotspot after the event');
});
