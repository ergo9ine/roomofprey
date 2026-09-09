/**
 * Approved ROP1-B282 (S02-07): on open door 0 the cursor shows the walk
 * cursor whenever no item cursor is active, and key 1 toggles between the
 * armed item cursor and the walk cursor.
 *
 * Native evidence: Cursor_changeCursor (0x2fd94) cycles the type directly
 * (str r1,[r4,#0x28] at 0x2fe1c) and no direct type write clears the saved
 * pre-foot type (+0x34), so the APK keeps a hand cursor on the open door
 * until the cursor moves (Cursor_CheckObject 0x3082c refuses the walk
 * cursor while +0x34 != -1). The port instead shows the walk cursor when
 * the item cursor is not active (also after an owner return), toggles with
 * key 1, and dispatches OK with cursor type 1 when the item cursor is
 * shown (its item arm, or the room wrong-item line under the doors
 * direction A).
 *
 * The toggle above is for an open door, not for a map edge. At an edge the
 * cursor type is 2: Cursor_CheckMapEdge stores +0x44 (str [r3,#0x44]) and
 * Cursor_CheckObject returns at once (0x30544 ldrb r4,[r3,#0x44]; 0x30548
 * cmp r4,#0; 0x3054c bne 0x30730), so the stored door hit is stale and
 * Cursor_changeCursor returns for type 2 (0x2fdb8 ldr r2,[r4,#0x28];
 * 0x2fdbc cmp r2,#2; 0x2fdc0 beq 0x2fe0c). Key 1 at such an edge therefore
 * changes nothing, even when the stale hit is an open door; on leaving the
 * edge the saved cursor (item or hand) comes back via setBeforeCursor
 * 0x3013c.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { insertItem, getSwitchEvent } from '../src/game/state.js';
import { pickUseSlot, resetUseActor, resolveSceneLayout, movePlayerCursor } from '../src/game/player-actions.js';
import { getCursorDryMotCount, setCursorDryMotCount } from '../src/minigames/steam.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function doorSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(35);
  drain(session);
  assert.equal(session.game.doors[0].state, 1, 'door 0 is open on entry');
  insertItem(session.game, 42);
  const slot = session.game.itemSlots.indexOf(42);
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  pickUseSlot(session, slot);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows after use');
  assert.equal(session.game.cursorType, 1, 'the item cursor type is armed');
  return { session, slot };
}

test('Approved ROP1-B282 (S02-07): key 1 on the open door gives the walk cursor', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  assert.equal(session.game.cursorType, 0, 'the type toggles to 0');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows');
  assert.equal(session.nativeCursorInput?.visualMode, 'foot', 'the walk visual shows');
});

test('Approved ROP1-B282 (S02-07): the walk cursor survives an owner return and toggles back', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor survives the return');
  assert.equal(session.game.cursorType, 0, 'still no item cursor');

  resetUseActor(session, session.snapshot());
  assert.equal(session.game.cursorType, 1, 'key 1 re-arms the item type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows again');
});

test('Approved ROP1-B282 (S02-07): OK dispatches per the shown cursor', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  resetUseActor(session, session.snapshot());
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor is shown');
  assert.ok(session.inspect(2), 'the door queues its event');
  assert.deepEqual(session.funcQueue.map((entry) => entry.id), [90], 'the item cursor plays the wrong-item line');
  drain(session);
  assert.equal(session.mapId, 35, 'no map change with the item cursor');

  resetUseActor(session, session.snapshot());
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor is shown');
  assert.ok(session.inspect(2), 'the door queues its event');
  assert.deepEqual(session.funcQueue.map((entry) => entry.id), [1], 'the walk cursor plays the walk function');
});

// Host-path pins for the same rule above: they extract and run the real
// resetActorAction from src/app.js through makeS05Host/loadFunctions (as
// tests/rop1-s05-cursor-reset-motion.test.js does), so the two
// !onPassableDoor guards and the shown-cursor toggle are executed.
// Native rule: Cursor_changeCursor 0x2fdb8..0x2fdc0 returns for the foot
// type 2, and Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c saves type 1 under
// the walk cursor; key 1 on the door therefore must decide from the shown
// cursor (foot + item -> item type 1, item -> foot type 0) and with no
// item selected must not re-enter the walk cursor (0x2fd1c..0x2fd28
// refuses a nested foot entry; _iPlayMotCnt and the motion are kept).
function hostSession(mapId, items = []) {
  const map = mapsJson.maps.find((m) => m.id === mapId);
  const h = makeS05Host({ pack: 1, map, imageDimensions });
  const { c, session } = h;
  drain(session);
  for (const it of items) insertItem(session.game, it);
  Object.assign(c, { catalogs: {}, resetUseActor, runAction: (_n, action) => action(), inspectItem: () => ({ name: 'item' }) });
  loadFunctions(c, ['resetActorAction']);
  session.refreshNativeCursorContact(session.game.cursor, true);
  return { c, session };
}

function moveTo(session, x, y) {
  session.game.cursor = { ...session.game.cursor, x, y };
  session.refreshNativeCursorContact(session.game.cursor, true);
}

function okQueue(session) {
  const hit = session.nativeCursorInput?.contact?.hit;
  assert.ok(hit && hit.eventId >= 0, 'a hit is present for OK');
  session.inspect(hit.eventId);
  return session.funcQueue.map((entry) => entry.id);
}

test('Approved ROP1-B282 (S02-07) host: rest, menu use, key 1, owner return, key 1, OK f90', () => {
  const { c, session } = hostSession(35, [42]);
  const d = session.game.doors[0];
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows after use');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 0, 'key 1 gives the walk type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows');
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor survives the owner return');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 re-arms the item type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows again');
  assert.deepEqual(okQueue(session), [90], 'the item cursor plays the wrong-item line');
  drain(session);
  assert.equal(session.mapId, 35, 'no map change with the item cursor');
});

test('Approved ROP1-B282 (S02-07) host: armed away, moved onto the open door, key 1 stays armed', () => {
  const { c, session } = hostSession(7, [42]);
  const snapshot = session.snapshot();
  const layout = resolveSceneLayout(session.mapsById.get(7), snapshot);
  const zone = layout.zones.find((z) => z && z.enabled !== false && z.eventId === 9);
  assert.ok(zone, 'map 7 has a zone with event 9');
  const open = session.game.doors.findIndex((d) => (d.state ?? 0) !== 0);
  const d = session.game.doors[open];
  moveTo(session, zone.x + 2, zone.y + 2);
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows on the zone');
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'moving onto the open door shows the walk cursor');
  assert.equal(session.nativeCursorInput?.beforeFootMode, 'item', 'the item type is saved under the walk cursor');
  assert.equal(session.game.cursorType, 1, 'the item type stays armed under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 does not store 0 under the walk cursor');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'key 1 shows the item cursor at once');
  moveTo(session, zone.x + 2, zone.y + 2);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor survives leaving the door');
  assert.deepEqual(okQueue(session), [18], 'OK plays the item arm, not the bare hand');
});

test('Approved ROP1-B282 (S02-07) host: no item, key 1 on the walk cursor is a no-op', () => {
  const { c, session } = hostSession(35, []);
  setCursorDryMotCount(0);
  const d = session.game.doors[0];
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows on the open door');
  for (let k = 0; k < 5; k++) setCursorDryMotCount(getCursorDryMotCount() + 1);
  session.nativeDirectionKeys.fastMotionSet = true;
  session.nativeCursorInput.setMovement(2, 1, 'foot');
  const beforeMovement = { ...session.nativeCursorInput.movement, frame: session.nativeCursorInput.movement.frame };
  c.resetActorAction(true);
  assert.equal(getCursorDryMotCount(), 5, 'the _iPlayMotCnt model is kept');
  assert.equal(session.nativeCursorInput?.movement?.mode, 'foot', 'the running foot motion is kept');
  assert.equal(session.nativeCursorInput?.movement?.motion, 2, 'the running motion index is kept');
  assert.deepEqual(session.nativeCursorInput?.movement?.frame, beforeMovement.frame, 'the running frame is kept');
  assert.equal(session.nativeDirectionKeys.fastMotionSet, true, 'fastMotionSet is kept');
  assert.equal(session.game.cursorType, 0, 'the type stays 0');
  setCursorDryMotCount(0);
});

// Map-edge guard for the toggle above (review on the B282 commit): at a map
// edge the cursor type is the walk type 2, so key 1 is a no-op in the APK
// even when the stored hit is stale and still names an open door. Map 32's
// fresh-entry state has the right edge enabled (edgeMap [-1,-1,-1,3]) and
// open sentinel door 1 (rect x 219..275) overlapping that band, which is
// reachable with the native 5 px key steps below.
function walk(session, dx, dy, step, until, max = 200) {
  for (let i = 0; i < max; i++) {
    if (until(session)) return i;
    movePlayerCursor(session, session.snapshot(), dx, dy, { nativeKeyStep: step });
    session.progressCursorCamera();
  }
  throw new Error(`walk did not reach target: dx=${dx} dy=${dy}`);
}

function edgeSession32(armed) {
  const { c, session } = hostSession(32, [42]);
  moveTo(session, 120, 20);
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  if (!armed) c.resetActorAction(true);
  walk(session, 0, 1, 5, (s) => s.game.cursor.y >= 120);
  const n = walk(session, 1, 0, 5, (s) => s.nativeCursorInput.contact?.hit?.kind === 'door');
  assert.ok(n >= 0, 'walks onto the open door');
  assert.equal(session.nativeCursorInput.contact.doorIndex, 1, 'standing on door 1');
  const m = walk(session, 1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0);
  assert.ok(m >= 0, 'walks into the right edge band');
  assert.equal(session.nativeCursorInput.contact.edge, 4, 'right edge band');
  assert.equal(session.nativeCursorInput.contact.hit?.kind, 'door', 'the stale hit still names the door');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the walk cursor shows at the edge');
  return { c, session };
}

test('Approved ROP1-B282 (S02-07) host: key 1 at an edge with a stale open-door hit is a no-op (armed item)', () => {
  const { c, session } = edgeSession32(true);
  assert.equal(session.game.cursorType, 1, 'the item type stays armed at the edge');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'item', 'the item type is saved under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 changes nothing at the edge');
  assert.equal(session.nativeCursorInput.visualMode, 'foot', 'the walk cursor stays shown');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the contact mode stays foot');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'item', 'the saved cursor is kept');
  walk(session, 0, -1, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0 && s.game.cursor.y <= 40);
  walk(session, -1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) === 0 && s.nativeCursorInput.contact?.hit == null);
  assert.equal(session.nativeCursorInput.contact.mode, 'item', 'the item cursor returns after leaving the edge');
  assert.equal(session.game.cursorType, 1, 'the item type is still armed');
});

test('Approved ROP1-B282 (S02-07) host: key 1 at an edge with a stale open-door hit is a no-op (selected but disarmed)', () => {
  const { c, session } = edgeSession32(false);
  assert.equal(session.game.cursorType, 0, 'the item is selected but disarmed at the edge');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'examine', 'the hand cursor is saved under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 0, 'key 1 changes nothing at the edge');
  assert.equal(session.nativeCursorInput.visualMode, 'foot', 'the walk cursor stays shown');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the contact mode stays foot');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'examine', 'the saved cursor is kept');
  walk(session, 0, -1, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0 && s.game.cursor.y <= 40);
  walk(session, -1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) === 0 && s.nativeCursorInput.contact?.hit == null);
  assert.equal(session.nativeCursorInput.contact.mode, 'examine', 'the hand cursor returns after leaving the edge');
  assert.equal(session.game.cursorType, 0, 'the item stays selected but disarmed');
});
