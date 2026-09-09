// Approved ROP1-B154 (S05-01): Cursor_moveCenter 0x30cfc stores
// x = Map_getDPX + getCameraX + (Map_getShowW>>1) at 0x30d44 and
// y = Map_getDPY + getCameraY + (Map_getShowH>>1) at 0x30d68, then
// `pop {r4-r8,lr}; b 0x30510` (0x30d6c/0x30d70): the only follow-up is
// Cursor_CheckObject. That function reads canMoveEdge at 0x30544 and returns
// at 0x3054c before any door/sprite/zone scan while it is set, so the edge
// byte, the foot cursor (ChangeFootCursor 0x2fd04) and the stored event
// survive a scripted recentre. Cursor_CheckMapEdge 0x3089c has only two
// callers (Cursor_moveY+0x44 0x30e80, Cursor_moveX+0x44 0x3115c).
// The APK then lets an OK at the room centre fire EventMgr_onMsgMoveEdge
// (Cursor_doingOkKey 0x309e8 -> 0x30a64) instead of examining the spot.
// The port's moveCenter re-checks the edge and clears the stale state; this
// is the approved improvement (pack 1 only), so the test passes at the base.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { eligibleRoomEdge, tryRoomEdge } from '../src/game/player-actions.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function frame(session) {
  session.tick();
  if (session.wait === 'title') session.didRender();
}

// Map 1's shipped entry script parks on dialogues, a keyword popup and the
// op48 title banner; consume it through the public wait APIs to reach idle.
function settleOpening(session) {
  let guard = 0;
  while (session.wait !== null && guard < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else frame(session);
    guard += 1;
  }
  assert.equal(session.wait, null, `entry script settled (${guard} frames)`);
}

function settleWait(session) {
  let guard = 0;
  while (session.wait !== null && guard < 400) { frame(session); guard += 1; }
  assert.equal(session.wait, null, `scripted wait ended (${guard} frames)`);
}

test('S05-01 (ROP1-B154) a scripted camera recentre clears the stale edge/foot state', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(1);
  settleOpening(session);
  // Native cursor movement to the bottom edge band: Cursor_moveX/Y run
  // CheckMapEdge 0x3089c on every step and set canMoveEdge +0x44 = 2.
  for (let i = 0; i < 30; i += 1) { session.movePlayer(0, 1); frame(session); }
  for (let i = 0; i < 60; i += 1) { session.movePlayer(1, 0); frame(session); }
  assert.deepEqual(session.snapshot().cursor, { x: 239, y: 196, type: 0, visible: true });
  assert.deepEqual(session.camera, { x: 9, y: 0 });
  const input = session.nativeCursorInput;
  assert.deepEqual(input.contact, { mode: 'foot', edge: 2, doorIndex: null, hit: null });
  assert.equal(input.visualMode, 'foot');
  assert.equal(eligibleRoomEdge(session.snapshot()), 2, 'the bottom edge slot 1 is enabled (event 2)');

  // Map 1 event 11 -> function 25 `02 74 00 3d 00 25 ff 3f`: a smooth pan to
  // (116,61) (camera clamped to 0,0 on the 249x206 image) and dialogue 63.
  assert.equal(session.dispatchEvent(255, 11), true);
  assert.equal(session.wait, 'camera');
  let guard = 0;
  while (session.wait === 'camera' && guard < 400) { frame(session); guard += 1; }
  assert.equal(session.wait, 'dialogue', `the pan completed (${guard} frames)`);
  // Cursor_moveCenter(1): pack 1 centres at camera + show/2 (Approved
  // ROP1-B15 omits the APK's DPY 52, so y is 103, not 155).
  const recentred = session.snapshot().cursor;
  assert.equal(recentred.x, 120);
  assert.equal(recentred.y, 103);
  assert.equal(session.dialogue?.textId, 63);
  // The approved improvement: CheckMapEdge ran again for the recentred
  // position, so canMoveEdge and the foot cursor are gone.
  assert.deepEqual(input.contact, { mode: 'examine', edge: 0, doorIndex: null, hit: null });
  assert.equal(input.visualMode, 'examine');
  assert.equal(eligibleRoomEdge(session.snapshot()), 0);

  // The next OK examines the recentred spot instead of firing the bottom edge
  // event (Cursor_doingOkKey 0x309e8 -> EventMgr_onMsgMoveEdge 0x3949c).
  session.advanceDialogue();
  settleWait(session);
  assert.deepEqual(tryRoomEdge(session, session.snapshot()), { edge: null, dispatched: false });
});
