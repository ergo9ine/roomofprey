// Approved ROP1-B230 (S05-V01): the APK's first room Process runs the one-shot
// Cursor_CheckObject after KeyProcess. Cursor_pressOkKey 0x2fe80 sets motion 1
// and latches +0x4d. The stranded latch has two shapes:
//  - room entry (Cursor_InitCursorValue 0x30d80 leaves saved type +0x34 = -1):
//    a hit on ANY open sentinel door, door 0 included, runs Cursor_ChangeFootCursor
//    0x2fd04 -> setGCurMotion(2, 0, 1) at 0x2fd40..0x2fd58, so motion drops to 0
//    while +0x4d stays 1;
//  - an owner return with an existing foot cursor: a skipped door index >= 1 runs
//    setBeforeCursor 0x3013c -> setGCurMotion(saved type 0, saved motion 0 at
//    0x3019c..0x301a0, or 2/3 at 0x301cc..0x301d4) and clears the saved pair;
//    the later hit's Cursor_ChangeFootCursor then finds saved type -1 and sets
//    motion 0 again.
//    (Owner return on door 0 keeps motion 1: the first door hits, so
//    setBeforeCursor never runs and ChangeFootCursor exits on the saved type.)
// Cursor_drawCursor 0x30a98 only completes motion 1, so the original never runs
// Cursor_doingOkKey: no event, later OKs and map taps ignored until a direction
// key (Cursor_MoveAndCheck 0x31650 clears +0x4d). The port finishes the
// confirmation and dispatches the door event instead (approved correction).
// This test pins that port behaviour on shipped entry rooms where the cursor
// stands on door 0 (maps 36, 40) and on door 1 (maps 34, 35, 38, 41), the
// ordinary two-frames-later control, and the left-column residue (map 34,
// x = 133): the motion-1 entry box still misses door 1, so the port ends the
// confirmation on paint 4 with no event, exactly where the APK strands the latch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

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
const sprites = new Map(spritesJson.sprites.map(sprite => [sprite.name, sprite]));
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const noop = () => {};

function makeHost(mapId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(mapId);
  const input = session.nativeCursorInput ?? new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  let clock = 1000;
  const c = vm.createContext({
    session, screen: 'game', request: 7, token: 7,
    NativeCursorInput, isRoomIdle, resolveSceneLayout, describeCursor,
    maps: session.mapsById, sprites, imageDimensions,
    gate: { isCurrent: token => token === c.request },
    paintOwner: { busy: () => false, isOwner: () => true },
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0 }), closeSilent: noop },
    minimapController: { isOpen: () => false },
    paused: false, halt: null, mg: null, secondary: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingQuickSaveIsCurrent: () => false, pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null, pendingCharSelPoint: null,
    resetOverviewPresentation: noop, syncChrome: noop, unlockAudio: noop,
    requestMenuPaint: noop, notify: noop, serviceNativeMapBgm: noop,
    consumeNativeChoicePoint: noop, processEffects: noop,
    syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null,
    syncChoiceOwner: () => null, consumeEntryEffects: noop, closeNativeMenuSilent: noop,
    dialogueKeyOf: () => null, portraits: { reset: noop },
    pauseTimer: noop, resumeTimer: noop,
    shouldPauseTimerOnConfirm: () => false,
    tapUsesItem: () => false, armedUseSlot: null, useCursorArmed: false,
    useTransferredItemOn: noop, tryRoomEdge: noop, moveEdge: noop, inspectAt: noop,
    lastSnap: null, lastMapId: mapId, lastDialogueKey: null, lastPanelSig: null,
    gameFrame: 0, gameTouchClock: () => clock,
    nativeCursorOwner: null, choiceOwner: null,
    GAME_PACK: { id: 1 },
    frameLoop: null,
  });
  vm.runInContext(extractHostFunctions(appSource, ['currentNativeCursorOwner',
    'syncNativeCursorMovementMode', 'processNativeCursorInput', 'nativeCursorPaintReceipt',
    'finishNativeCursorPaint']).source, c);
  const calls = [];
  const originalInspect = session.inspect.bind(session);
  session.inspect = eventId => {
    const result = originalInspect(eventId);
    calls.push({ frame: host.frameNow, eventId, wait: session.wait, mapId: session.mapId,
      queued: session.funcQueue.length });
    return result;
  };
  const host = {
    c, session, input, calls, frameNow: 0,
    preroll() {
      for (let i = 0; i < 300; i++) {
        session.tick();
        session.didRender();
        if (isRoomIdle(session.snapshot()) && session.nativeCursorNeedsCheck) return i + 1;
      }
      throw new Error(`map ${mapId}: no room frame`);
    },
    frame(key = null) {
      host.frameNow += 1;
      if (key) c.currentNativeCursorOwner(true).input.queueKey(key);
      c.processNativeCursorInput();
      session.tick();
      const snap = session.snapshot();
      const plan = describeCursor(snap, {
        layout: resolveSceneLayout(session.mapsById.get(snap.mapId), snap), spriteDefs: sprites,
      });
      const sceneState = { map: { cursor: plan, covered: snap.covered === true,
        mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
      const receipt = c.nativeCursorPaintReceipt(sceneState, true);
      const dispatched = receipt ? c.finishNativeCursorPaint(receipt, 7) : false;
      session.didRender();
      return { plan: plan.mode, dispatched, wait: session.wait, mapId: session.mapId,
        confirmation: input.confirmation === null ? null : { ...input.confirmation },
        contact: input.contact ? { mode: input.contact.mode,
          hit: input.contact.hit ? { ...input.contact.hit } : null } : null };
    },
  };
  return host;
}

const ok = { kind: 'ok', nativeKey: -5 };

for (const mapId of [34, 35, 38, 41]) {
  test(`S05-V01 shipped map ${mapId}: first room-frame OK on door 1 completes the confirmation and starts its door event`, () => {
    const host = makeHost(mapId);
    host.preroll();
    // Room frame 1: the key is processed BEFORE the one-shot CheckObject in
    // the same Process (GameFrame_Process 0x3dd84 -> 0x3ddb4).
    const first = host.frame(ok);
    assert.equal(first.plan, 'foot');
    assert.deepEqual(first.contact?.hit, { kind: 'door', index: 1, eventId: 3 },
      'the one-shot check leaves the cursor on the shipped door 1');
    assert.ok(first.confirmation, 'the port keeps the OK confirmation alive instead of stranding it');
    let dispatchedAt = null, dispatchedFrame = null;
    for (let frame = 2; frame <= 10 && dispatchedAt === null; frame += 1) {
      const row = host.frame();
      if (row.dispatched) { dispatchedAt = frame; dispatchedFrame = row; }
    }
    assert.equal(dispatchedAt, 8, '8 foot paints after the first room frame dispatch the OK');
    assert.deepEqual(host.calls.map(call => call.eventId), [3]);
    assert.equal(dispatchedFrame.wait, 'fade', 'the shipped door event starts its fade/loader transition');
  });
}

for (const [mapId, eventId] of [[36, 3], [40, 2]]) {
  test(`S05-V01 door-0 entry room ${mapId}: first room-frame OK on door 0 completes the confirmation and starts its door event`, () => {
    const host = makeHost(mapId);
    host.preroll();
    // Room frame 1: KeyProcess presses OK, then the one-shot CheckObject hits
    // door 0. Cursor_ChangeFootCursor 0x2fd40..0x2fd58 resets motion to 0 and
    // leaves +0x4d set in the APK; the port completes the confirmation.
    const first = host.frame(ok);
    assert.equal(first.plan, 'foot');
    assert.deepEqual(first.contact?.hit, { kind: 'door', index: 0, eventId },
      'the one-shot check leaves the cursor on door 0 at room entry');
    assert.ok(first.confirmation, 'the port keeps the OK confirmation alive instead of stranding it');
    let dispatchedAt = null, dispatchedFrame = null;
    for (let frame = 2; frame <= 10 && dispatchedAt === null; frame += 1) {
      const row = host.frame();
      if (row.dispatched) { dispatchedAt = frame; dispatchedFrame = row; }
    }
    assert.equal(dispatchedAt, 8, '8 foot paints after the first room frame dispatch the OK');
    assert.deepEqual(host.calls.map(call => call.eventId), [eventId]);
    assert.equal(dispatchedFrame.wait, 'fade', 'the shipped door event starts its fade/loader transition');
  });
}

test('S05-V01 residue: the motion-1 entry box at x = 133 misses door 1 and ends with no event', () => {
  const host = makeHost(34);
  host.preroll();
  host.frame(); // room frame 0 consumes the first one-shot check without a key.
  // Map tap to the first x where the foot idle box (x 129..142, door 1 reaches
  // 129) still touches the door but the motion-1 OK box (x 130..142) misses it.
  // touchMoveTo is the GameFrame_checkTouchPoint 0x3c844 map-tap ingress.
  const moved = host.session.touchMoveTo(133, 155);
  assert.equal(moved.moved, true);
  assert.equal(host.session.game.cursor.x, 133);
  assert.deepEqual(host.session.nativeCursorInput.contact?.hit,
    { kind: 'door', index: 1, eventId: 3 }, 'the idle foot box still overlaps door 1');
  // GameFrame_SetElementFunc 0x3dbd4 re-arms the one-shot check when the room
  // owner returns; this is the same session flag that path sets.
  host.session.nativeCursorNeedsCheck = true;
  const first = host.frame(ok);
  assert.equal(first.plan, 'examine', 'the motion-1 entry rect misses door 1 and restores the examine mode');
  assert.deepEqual(first.contact, { mode: 'examine', hit: null });
  assert.ok(first.confirmation, 'the OK confirmation is still running');
  let completedAt = null;
  for (let frame = 2; frame <= 8; frame += 1) {
    const row = host.frame();
    if (row.confirmation === null && completedAt === null) completedAt = frame;
  }
  assert.equal(completedAt, 4, 'the examine bank finishes the confirmation on paint 4');
  assert.deepEqual(host.calls, [], 'the dropped contact dispatches no door event');
});

test('S05-V01 control: the one-shot check on room frame 0 leaves the ordinary OK path untouched', () => {
  const host = makeHost(34);
  host.preroll();
  host.frame(); // room frame 0: one-shot check without a key.
  const row = host.frame(ok); // room frame 1: ordinary OK four frames before completion.
  assert.equal(row.plan, 'foot');
  let dispatched = null;
  for (let frame = 2; frame <= 12 && dispatched === null; frame += 1) {
    const next = host.frame();
    if (next.dispatched) dispatched = { frame, eventId: host.calls.at(-1)?.eventId };
  }
  assert.deepEqual(dispatched, { frame: 8, eventId: 3 });
});
