// S02-01 (Approved ROP1-B116 travel fix, round 32): a held gas expiry drains
// on its origin map, before an opcode-25 map load, never on the destination.
//
// Native ground truth (libroomofprey1.arm32, re-derived for this fix):
// - GameFrame_drawTimer (0x3d240) tail 0x3d60c..0x3d64c: on elapsed >= limit it
//   calls setSwitchEvent(110, 1) @0x3d620, GameFrame_TimerOff @0x3d62c, then
//   tail-calls EventMgr_checkAndDoEvent(-1, 11) @0x3d63c..0x3d64c against the
//   currently mounted map table.
// - EventMgr_checkAndDoEvent (0x3943c) stores the trigger byte and calls
//   EventMgr_checkEvent (0x392a8), which rejects at 0x392e4..0x392f4 while
//   _curScrToken.end != 0 (the loss Approved ROP1-B116 corrects).
// - EventMgr_tickEvent (0x39510) at 0x39610..0x39634 retires a drained event
//   with a pending map straight into endEvent(0) + LoadFrame_setLoadWhat(7) in
//   the same tick, so the "blocking event ends" boundary is still on the
//   origin map, before the loader. The port resolves the held expiry there
//   (src/game/vm.js postDrain before the pendingMapId branch, and again before
//   an event-map loader is consumed) instead of letting it cross to the
//   destination's entry scene and event 11.
//
// Shipped data driving the production path below (public/assets/maps.json):
// - Map 20 door 0 (70,168) event 2 -> condition 2 -> F5 (op45 + op25 to 21);
//   condition 11 -> F27 (gas death, op54(0) ending 0 + op18(0)).
// - Map 21 door 0 event 2 -> condition 2 -> F5 (op25 to 20); condition 11 ->
//   F27 (dream start: op55(127,1) + op25 to 110), then Map 110 F0 and Map 21
//   condition 0 -> F0 (op54(8) ending 8 + op18(0)).
// - Map 21 entry (condition 0, bit 93 set) must never run before the held
//   Map 20 expiry resolves.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent, getSwitchEvent, getSwitchKeyword } from '../src/game/state.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((i) => i.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function newSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
}

function driveToStopped(session, { stopOn = new Set(['gameover', 'minigame', 'credits']), maxSteps = 60000 } = {}) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) return steps;
    if (stopOn.has(snap.wait)) return steps;
    if (steps++ > maxSteps) throw new Error('step budget');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function mapEnterEffects(session, mapId) {
  return session.effects.filter((e) => e.type === 'mapEnter' && e.mapId === mapId);
}

function mapLoadEffects(session) {
  return session.effects.filter((e) => e.type === 'mapLoad' || e.type === 'frameBoundary');
}

test('S02-01 main: Map 20 door confirm on the zero frame plays Map 20 F27 (ending 0), never enters Map 21', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  assert.equal(s.mapId, 20);
  assert.equal(getSwitchEvent(s.game, 93), 0, 'Map 21 entry marker starts clear');
  // Gas clock armed state (host countdown) plus solved-puzzle bodies bit.
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true, 'door 0 event 2 starts its cover-out');
  assert.equal(s.wait, 'mapEffect');
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false, 'immediate dispatch fails while busy');
  assert.equal(s.pendingTimerExpiry, true);
  assert.equal(getSwitchEvent(s.game, 110), 1);

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20, 'death runs on the origin map');
  assert.equal(s.pendingTimerExpiry, false);
  assert.equal(mapEnterEffects(s, 21).length, 0, 'destination entry scene never runs');
  assert.equal(mapLoadEffects(s).length, 0, 'the opcode-25 load is dropped, not reserved');
  assert.equal(getSwitchEvent(s.game, 93), 0, 'Map 21 F3/F4 entry bit never set');
  assert.equal(getSwitchKeyword(s.game, 43), 0);
  assert.equal(getSwitchKeyword(s.game, 44), 0);
  assert.equal(getSwitchEvent(s.game, 127), 0, 'destination dream never starts');
  assert.equal(s.hasEnding(0), true, 'origin F27 unlocks ending 0');
  assert.equal(s.hasEnding(8), false, 'destination ending 8 is not unlocked');
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
});

test('S02-01 reverse: Map 21 F5 confirm on the zero frame plays Map 21 F27 (dream), never enters Map 20', () => {
  const s = newSession();
  s.enterMap(21);
  driveToStopped(s);
  assert.equal(s.mapId, 21);
  s.game.timer = { minutes: 1, running: true };
  assert.equal(s.inspect(2), true, 'door event 2 starts F5 (op25 to Map 20)');
  assert.equal(s.snapshot().funcId, 5);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(mapEnterEffects(s, 20).length, 0, 'destination Map 20 never enters');
  assert.equal(getSwitchEvent(s.game, 127), 1, 'origin dream starts (bit 127)');
  assert.equal(getSwitchEvent(s.game, 128), 1, 'dream return bit set');
  assert.equal(s.hasEnding(0), false, 'destination death never runs');
  assert.equal(s.hasEnding(8), true, 'origin dream completes to ending 8');
});

test('S02-01 control: idle expiry on Map 20 is unchanged (immediate F27, ending 0)', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: false }), true, 'idle dispatch succeeds at once');
  assert.equal(s.pendingTimerExpiry, false);
  assert.equal(s.snapshot().funcId, 27, 'Map 20 F27 queued immediately');

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20);
  assert.equal(s.hasEnding(0), true);
  assert.equal(s.hasEnding(8), false);
  assert.equal(mapEnterEffects(s, 21).length, 0);
});

test('S02-01 loader wait: expiry armed while the op25 loader waits still resolves on the origin', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true);
  // Drain the blocking event to the reserved loader without firing expiry.
  let guard = 0;
  while (s.wait !== 'loader' && guard++ < 1000) {
    const snap = s.snapshot();
    if (snap.wait === 'dialogue') s.advanceDialogue();
    else if (snap.wait === 'popup') s.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { s.didRender(); s.tick(); }
    else s.tick();
  }
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader?.kind, 7);
  assert.deepEqual(s.pendingLoader?.targetMapId, 21);
  // The clock reaches zero between reservation and consumption.
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  driveToStopped(s);

  assert.equal(mapEnterEffects(s, 21).length, 0, 'loader consumption resolves on the origin');
  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20);
  assert.equal(s.hasEnding(0), true);
  assert.equal(s.hasEnding(8), false);
});

test('S02-01 serialize: the origin map survives a round-trip and still resolves on Map 20', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  const payload = s.serialize();
  assert.equal(payload.pendingTimerExpiry, true);
  assert.equal(payload.pendingTimerExpiryMapId, 20);
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)),
    { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.pendingTimerExpiry, true);
  assert.equal(restored.pendingTimerExpiryMapId, 20);
  assert.deepEqual(restored.serialize(), payload, 'round-trip is stable');

  driveToStopped(restored);

  assert.equal(mapEnterEffects(restored, 21).length, 0);
  assert.equal(restored.wait, 'gameover');
  assert.equal(restored.mapId, 20);
  assert.equal(restored.hasEnding(0), true);
  assert.equal(restored.hasEnding(8), false);
});
