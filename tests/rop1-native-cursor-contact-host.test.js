// Controlled product integration, not an original APK / pixel parity claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { clearMenuTuple, cycleUseItem, isRoomIdle, movePlayerCursor, NativeCursorInput, openTransferSlot, pickUseSlot,
  resetUseActor, resolveSceneLayout, useTransferredItemOn } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { directionParts } from '../src/resources/sprites.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
function make(gamePack) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ maps: [map], sprites, imageDimensions: { 0: { w: 230, h: 206 } }, gamePack });
  session.loadMap(900);
  // Synthetic room arrangement, explicitly not an earned/native route.
  session.game.doors = [{ x: 182, y: 92, w: 42, h: 71, state: 1, imageIndex: -1, eventId: 3 }];
  session.setCursorPos(160, 150);
  session.tick(); // First GameFrame CheckObject, before our test movement.
  return session;
}
test('actual VM fast movement saves foot contact through keyup and stationary render planning', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine');
  session.movePlayer(1, 0, { nativeKeyStep: 9 });
  assert.equal(session.snapshot().cursor.x, 169);
  assert.equal(input.contact.mode, 'foot');
  assert.deepEqual(input.contact.hit, { kind: 'door', eventId: 3, index: 0 });
  input.releaseKey();
  for (let i = 0; i < 3; i++) {
    session.tick();
    const snap = session.snapshot();
    assert.equal(describeCursor(snap, { layout: resolveSceneLayout(session.mapsById.get(900), snap) }).mode, 'foot');
  }
  // An explicit owner-return CheckObject now sees the narrower foot box.
  session.nativeCursorNeedsCheck = true;
  session.tick();
  assert.equal(input.contact.mode, 'examine');
  assert.equal(input.contact.hit, null);
});
test('host reuses VM collision owner and confirmation dispatches its saved target without fresh hitTest', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine'); session.movePlayer(1, 0, { nativeKeyStep: 9 });
  input.pressOk('foot', 1);
  let dispatched = null;
  session.inspect = id => { dispatched = id; return true; };
  const c = vm.createContext({ session, request: 7, nativeCursorOwner: null, NativeCursorInput,
    gate: { isCurrent: token => token === 7 }, isRoomIdle,
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs,
    armedUseSlot: null, useCursorArmed: false, tapUsesItem: () => false,
    eligibleRoomEdge: () => { throw new Error('No fresh edge query'); },
    hitTest: () => { throw new Error('No fresh hit query'); },
    shouldPauseTimerOnConfirm: () => false, nativeMenu: { isOpen: () => false },
    consumeEntryEffects: () => {}, dialogueKeyOf: () => null, lastSnap: session.snapshot(),
    lastDialogueKey: null, syncPlacedBank: () => {}, ensureTrack: () => {}, trackKeyFor: () => null,
    lastPanelSig: null, syncChrome: () => {},
  });
  vm.runInContext(extractHostFunctions(source, ['currentNativeCursorOwner', 'finishNativeCursorPaint']).source, c);
  const owner = c.currentNativeCursorOwner(true);
  assert.equal(owner.input, input);
  const result = c.finishNativeCursorPaint({ owner, motion: { ...input.confirmation } }, 7);
  assert.equal(result, true); assert.equal(dispatched, 3);
});
test('per-axis VM movement invokes contact checks in touch Y/X order and script X/Y order', () => {
  const session = make(), seen = [];
  const original = session.refreshNativeCursorContact.bind(session);
  session.refreshNativeCursorContact = (cursor, edge) => { seen.push({ ...cursor }); return original(cursor, edge); };
  session.touchMoveTo(150, 140);
  assert.deepEqual(seen.map(p => [p.x, p.y]), [[160, 140], [150, 140]]);
  seen.length = 0;
  session.moveCursorImmediate(140, 130, 'unit');
  assert.deepEqual(seen.map(p => [p.x, p.y]), [[140, 140], [140, 130]]);
});
test('other packs retain their pre-existing cursor/input ownership', () => {
  const session = make(ROP2_PACK);
  assert.equal(session.nativeCursorInput, null);
  assert.equal(session.nativeCursorSpriteDefs, null);
  assert.equal(session.refreshNativeCursorContact(), null);
});

test('paint-side mode synchronization never restores saved pre-foot state after a direct type change', () => {
  const session = make(), input = session.nativeCursorInput;
  input.setMovement(3, 4, 'examine'); input.syncMovementMode('foot'); input.changeType('examine');
  const saved = { ...input.beforeFootMovement };
  const c = vm.createContext({ session, describeCursor, resolveSceneLayout,
    currentNativeCursorOwner: () => ({ input }) });
  vm.runInContext(extractHostFunctions(source, ['syncNativeCursorMovementMode']).source, c);
  assert.equal(c.syncNativeCursorMovementMode(), 'examine');
  assert.deepEqual(input.beforeFootMovement, saved);
  assert.equal(input.movement, null);
});

test('menu Use changes a foot cursor directly to item without restarting or restoring its motion', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7];
  input.setMovement(3, 4, 'examine'); input.syncMovementMode('foot');
  input.setMovement(2, 2, 'foot'); input.movement.frame = 2;
  const before = structuredClone({ motion: input.movement, before: input.beforeFootMovement,
    beforeMode: input.beforeFootMode, contact: input.contact, sequence: input.sequence });
  pickUseSlot(session, 0);
  assert.equal(session.game.useCursorIdx, 7, 'setUseCursorIdx receives item type, not inventory slot');
  assert.equal(input.visualMode, 'item'); assert.equal(input.contact.mode, 'item');
  assert.deepEqual(input.movement, { ...before.motion, mode: 'item' });
  assert.deepEqual(input.beforeFootMovement, before.before);
  assert.equal(input.beforeFootMode, before.beforeMode);
  assert.deepEqual(input.contact, { ...before.contact, mode: 'item' });
  assert.equal(input.sequence, before.sequence);
});

test('transfer picker selection alone does not arm native item cursor before menu confirmation', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; input.syncMovementMode('foot');
  openTransferSlot(session, 0);
  assert.equal(session.game.useData[0], 7);
  assert.equal(session.game.useCursorIdx, -1);
  assert.equal(input.visualMode, 'foot');
});

test('menu use-data clear changes current item type directly and preserves non-type contact state', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0);
  input.setMovement(3, 2, 'item'); input.movement.frame = 2;
  const before = structuredClone({ motion: input.movement, contact: input.contact, sequence: input.sequence });
  clearMenuTuple(session);
  assert.deepEqual(session.game.useData, [-1, -1, -1]);
  assert.equal(session.game.useCursorIdx, -1);
  assert.equal(input.visualMode, 'examine');
  // setUseCursorIdx 0x2ff14..0x2ff1c changes only type; Cursor_drawCursor
  // 0x30b34..0x30b80 now reads examine frame 0, leaving aliased item/foot frame 2.
  assert.deepEqual(input.movement, { ...before.motion, mode: 'examine', frame: 0 });
  assert.deepEqual(input.bankFrames, { examine: 0, foot: 2 });
  assert.deepEqual(input.contact, { ...before.contact, mode: 'examine' });
  assert.equal(input.sequence, before.sequence);
});

test('clearing an armed item under foot only rewrites saved item type, without restoring motion', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0);
  input.setMovement(3, 2, 'item'); input.syncMovementMode('foot');
  const before = structuredClone({ motion: input.beforeFootMovement, contact: input.contact, sequence: input.sequence });
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'foot'); assert.equal(input.contact.mode, 'foot');
  assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.beforeFootMovement, before.motion);
  assert.deepEqual(input.contact, before.contact); assert.equal(input.sequence, before.sequence);
  input.syncMovementMode('examine');
  // Approved ROP1-B341 (S05-02): the APK restores the saved motion-3; the port saves a motion-3 as ended motion 0.
  assert.equal(input.movement.motion, 0); assert.equal(input.movement.mode, 'examine');
});

test('pack1 OK dispatch preserves selected native type and never selects the item again', () => {
  const session = make(), input = session.nativeCursorInput;
  session.game.itemSlots = [7]; pickUseSlot(session, 0); input.syncMovementMode('foot');
  const before = structuredClone(input.contact); let dispatched = null;
  session.setCursorType = () => { throw new Error('OK must not overwrite native cursor type'); };
  session.inspect = eventId => { dispatched = eventId; return true; };
  assert.equal(useTransferredItemOn(session, 3).type, 7);
  assert.equal(dispatched, 3); assert.deepEqual(input.contact, before);
});

test('actual resetActorAction uses selected inventory slot0 when native image/type index is7', () => {
  const session = make(); session.game.itemSlots = [7]; pickUseSlot(session, 0);
  session.setCursorType(0);
  let inspectedSlot = null;
  const c = vm.createContext({ session, catalogs: {}, maps: session.mapsById,
    sprites: session.nativeCursorSpriteDefs, describeCursor, resolveSceneLayout, resetUseActor,
    runAction: (_name, action) => action(),
    inspectItem: (_session, slot) => { inspectedSlot = slot; return { name: 'fixture' }; },
    notify: () => {}, useCursorArmed: false, lastPanelSig: null, syncChrome: () => {},
  });
  vm.runInContext(extractHostFunctions(source, ['resetActorAction']).source, c);
  c.resetActorAction(true);
  assert.equal(inspectedSlot, 0); assert.equal(session.game.useCursorIdx, 7);
  assert.equal(session.game.cursorType, 1);
});

test('native item cycle preserves a selected slot, then updates the image/type index when advancing', () => {
  const session = make(); session.game.itemSlots = [7, 11]; pickUseSlot(session, 0);
  session.setCursorType(0);
  assert.deepEqual(cycleUseItem(session), { type: 7, slot: 0, preserved: true });
  assert.equal(session.game.useCursorIdx, 7);
  assert.deepEqual(cycleUseItem(session), { slot: 1, type: 11 });
  assert.equal(session.game.useCursorIdx, 11);
  assert.equal(session.nativeCursorInput.contact.mode, 'item');
});

test('initUseData without an armed item does not call the native index-clear transition', () => {
  const session = make(), input = session.nativeCursorInput;
  input.syncMovementMode('item'); input.syncMovementMode('foot');
  session.game.useCursorIdx = 7; session.game.useData = [-1, -1, -1];
  session.clearUseData();
  assert.equal(session.game.useCursorIdx, 7);
  assert.equal(input.beforeFootMode, 'item'); assert.equal(input.visualMode, 'foot');
});

function createCursorFixture(mode = 'examine', startFrame = 0, script = '', { press = true, savedExamine } = {}) {
  const spriteData = sprites.sprites ? sprites : { sprites };
  const spriteMap = new Map(spriteData.sprites.map(s => [s.name, s]));
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 900, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }, { id: 2, hex: script ? '01' : '' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: script }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: spriteData,
    imageDimensions: { 0: { w: 350, h: 206 } },
  });
  session.enterMap(900);
  session.game.itemSlots = [13];
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode(mode);
  input.contact = { mode, edge: 0, doorIndex: null, hit: null };
  if (press) {
    input.pressOk(mode, mode === 'foot' ? 8 : mode === 'item' ? 1 : 4);
    input.confirmation.frame = startFrame;
  }
  if (savedExamine !== undefined) {
    input.bankFrames.examine = savedExamine;
  }
  let dispatched = 0;
  const c = vm.createContext({
    session, NativeCursorInput, request: 7, nativeCursorOwner: null,
    maps: session.mapsById,
    sprites: spriteMap, describeCursor, directionParts,
    childItems: () => Array.from({ length: 100 }, (_, i) => ({ url: `fixture:${i}` })),
    isRoomIdle,
    gate: { isCurrent: () => true },
    eligibleRoomEdge: () => 0,
    tryRoomEdge: () => ({ edge: 0, dispatched: false }),
    tapUsesItem: () => false,
    armedUseSlot: null,
    useCursorArmed: false,
    hitTest: () => null,
    useTransferredItemOn: () => false,
    notify: () => {},
    inspectAt: () => { dispatched++; return { hit: null, dispatched: true }; },
    shouldPauseTimerOnConfirm: () => false,
    pauseTimer: () => {},
    nativeMenu: { isOpen: () => false },
    closeNativeMenuSilent: () => {},
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => '',
    lastDialogueKey: '',
    lastSnap: null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => '',
    lastPanelSig: null,
    syncChrome: () => {},
    catalogs: {},
    runAction: (name, cb) => cb(),
    resolveSceneLayout: () => ({}),
    resetUseActor,
    inspectItem: () => ({ name: '' }),
    movePlayerCursor,
    gameTouchClock: () => 1000,
  });
  vm.runInContext(extractHostFunctions(source, [
    'currentNativeCursorOwner', 'cursorForSnapshot', 'nativeCursorPaintReceipt',
    'finishNativeCursorPaint', 'resetActorAction',
    'processNativeCursorInput', 'syncNativeCursorMovementMode',
  ]).source, c);
  c.currentNativeCursorOwner(true);
  const h = {
    session, input, c,
    get dispatched() { return dispatched; },
    receipt() {
      const cursor = c.cursorForSnapshot(session.snapshot(), null);
      return { cursor, receipt: c.nativeCursorPaintReceipt({ map: { cursor, covered: false } }, true) };
    },
    paint() {
      const { cursor, receipt } = h.receipt();
      let completed = false;
      if (receipt) {
        completed = c.finishNativeCursorPaint(receipt, 7);
        if (completed) dispatched++;
      }
      return { cursor, receipt, completed };
    },
  };
  return h;
}

function paintDoubleTapHistory(paints, script = '') {
  const h = createCursorFixture('examine', 0, script, { press: false });
  const { session, input, c } = h;
  session.setCursorPos(62, 100);
  session.camera = { x: 0, y: 0 };
  session.game.edgeMap[2] = 1;
  for (const time of [1000, 1100]) {
    c.gameTouchClock = () => time;
    assert.equal(input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: time }), true);
    session.progressCursorCamera();
    c.processNativeCursorInput();
    input.releaseKey(-3, { force: true });
  }
  assert.equal(input.movement.motion, 3, 'actual double-tap Process installs motion 3');
  assert.equal(input.visualMode, 'examine');
  for (let frame = 0; frame < paints; frame++) {
    const p = h.paint();
    assert.equal(p.receipt.movement.frame, frame);
    assert.deepEqual(p.cursor.parts, directionParts(c.sprites.get('c/_SPR_C_0'), 3, frame, 3));
  }
  return h;
}

function enterEdgeAndPressOk(h) {
  h.c.gameTouchClock = () => 1400;
  h.input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: 1400 });
  h.session.progressCursorCamera();
  h.c.processNativeCursorInput();
  assert.equal(h.input.visualMode, 'foot', 'actual directional Process enters the mapped edge');
  assert.notEqual(h.input.contact.edge, 0);
  h.input.releaseKey(-3, { force: true });
  h.input.queueKey({ kind: 'ok', nativeKey: -5, startedAt: 1401 });
  h.session.progressCursorCamera();
  h.c.processNativeCursorInput();
  assert.equal(h.input.confirmation.mode, 'foot', 'actual OK Process starts foot confirmation');
}

for (const paints of [1, 2, 3]) {
  test(`S05-01-BANK: double-tap -> ${paints} motion-3 paints -> edge OK -> select-clear resumes the live examine bank`, () => {
    // Cursor_drawCursor 0x30b78..0x30b80 saves rendered+1 before the motion-3
    // branch at 0x30b90. setUseCursorIdx 0x2fef8..0x2ff1c selects that bank.
    const h = paintDoubleTapHistory(paints);
    enterEdgeAndPressOk(h);
    pickUseSlot(h.session, 0);
    clearMenuTuple(h.session);
    for (let frame = paints; frame < 4; frame++) {
      const p = h.paint();
      assert.equal(p.receipt.motion.frame, frame, 'confirmation resumes the motion-3 saved frame');
      assert.equal(p.completed, frame === 3);
    }
    assert.equal(h.input.confirmation, null);
    assert.equal(h.input.bankFrames.examine, 0);
  });
}

test('S05-01-BANK: successful motion-3 paints update the live bank, normalize before incrementing, and reset on completion', () => {
  // SS_DrawSpriteColl 0x5cf4c..0x5cf94 normalizes the saved bank; Cursor_drawCursor
  // 0x30bb8..0x30be0 completes motion 3 via setGCurMotion 0x2fcd4..0x2fcd8.
  const h = paintDoubleTapHistory(1);
  assert.equal(h.input.bankFrames.examine, 1);
  for (const rawFrame of [-1, 4, 7]) {
    h.input.bankFrames.examine = rawFrame; // Exercise the sprite normalization boundary.
    const p = h.paint();
    assert.deepEqual(p.cursor.parts, directionParts(h.c.sprites.get('c/_SPR_C_0'), 3, 0, 3));
    assert.equal(h.input.bankFrames.examine, 1);
    assert.equal(h.input.movement.frame, 1);
  }
  const stale = h.receipt().receipt;
  const before = { ...h.input.bankFrames };
  assert.equal(h.c.nativeCursorPaintReceipt({ map: { cursor: stale, covered: true } }, true), null);
  assert.equal(h.c.nativeCursorPaintReceipt({ map: { cursor: stale, covered: false } }, false), null);
  assert.deepEqual(h.input.bankFrames, before);
  for (const frame of [1, 2, 3]) {
    assert.equal(h.paint().receipt.movement.frame, frame);
    assert.equal(h.input.bankFrames.examine, frame === 3 ? 0 : frame + 1);
  }
  assert.equal(h.input.movement, null);
  assert.equal(h.input.movementPainted(stale.movement), false, 'completed animation rejects its old receipt');
});

for (const mode of ['examine', 'foot']) {
  test(`S05-01-BANK: ${mode} motion-2 paints normalize the live saved frame before each native bank write`, () => {
    // Cursor_drawCursor 0x30b78..0x30ba8 and 0x30c48..0x30c64: normalized
    // frame 0 saves 2 for examine; foot saves 1 and adds 1 every fourth paint.
    const h = createCursorFixture(mode, 0, '', { press: false });
    h.input.setMovement(2, 1, mode);
    for (let draw = 1; draw <= 4; draw++) {
      const p = h.paint();
      assert.deepEqual(p.cursor.parts, directionParts(h.c.sprites.get(mode === 'foot' ? 'c/_SPR_C_1' : 'c/_SPR_C_0'), 2, 0, 1));
      const expected = mode === 'examine' || draw === 4 ? 2 : 1;
      assert.equal(h.input.bankFrames[mode], expected);
      assert.equal(h.input.movement.frame, expected);
    }
  });
}

for (const paints of [1, 2, 3]) {
  test(`S05-01-OP9: double-tap -> ${paints} motion-3 paints -> edge OK -> actual opcode 9 resumes the saved examine frame`, () => {
    // Cursor_ChangeCursorType 0x2fe60..0x2fe70 writes only cursor+0x28.
    // Cursor_drawCursor 0x30b78..0x30b80 already saved the motion-3 frame;
    // its motion-1 branch 0x30be4..0x30c08 resumes that bank through completion.
    const h = paintDoubleTapHistory(paints, '09');
    enterEdgeAndPressOk(h);
    const before = {
      banks: { ...h.input.bankFrames }, confirmation: { ...h.input.confirmation },
      beforeFootMode: h.input.beforeFootMode,
      beforeFootMovement: { ...h.input.beforeFootMovement },
      edge: h.input.contact.edge, sequence: h.input.sequence,
    };
    const oldFoot = h.receipt().receipt;
    assert.equal(h.session.dispatchEvent(1, 2), true, 'real VM runs the opcode-9 script');
    assert.equal(h.session.snapshot().cursor.type, 0);
    assert.equal(h.input.visualMode, 'examine');
    assert.deepEqual(h.input.bankFrames, before.banks, 'opcode 9 does not reset or copy either bank');
    assert.deepEqual(h.input.confirmation, before.confirmation, 'opcode 9 preserves motion, latch and starting bank');
    assert.equal(h.input.beforeFootMode, before.beforeFootMode);
    assert.deepEqual(h.input.beforeFootMovement, before.beforeFootMovement);
    assert.equal(h.input.sequence, before.sequence);
    assert.equal(h.input.contact.edge, before.edge);
    assert.equal(h.c.finishNativeCursorPaint(oldFoot, 7), false, 'abandoned foot receipt cannot advance examine');
    assert.deepEqual(h.input.bankFrames, before.banks);
    for (let frame = paints; frame < 4; frame++) {
      const p = h.paint();
      assert.equal(p.receipt.motion.mode, 'examine');
      assert.equal(p.receipt.motion.frame, frame, 'opcode 9 resumes the motion-3 saved frame');
      assert.equal(p.completed, frame === 3);
    }
    assert.equal(h.input.confirmation, null);
    assert.equal(h.input.bankFrames.examine, 0);
    assert.equal(h.input.bankFrames.foot, before.banks.foot);
  });
}

test('S05-01-BANK: foot select-clear resumes the examine bank frame across all 8 starting frames and distinct saved examine frame', () => {
  // setUseCursorIdx 0x2fecc (0x2fef8/0x2ff0c..0x2ff1c), Cursor_drawCursor 0x30a98 (0x30b34/0x30b78..0x30be4), SS_DrawSpriteColl 0x5cf40 (0x5cf4c..0x5cf94).
  // All 8 starting foot confirmation frames: clearing item selection resumes examine bank
  for (const frame of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const h = createCursorFixture('foot', frame);
    pickUseSlot(h.session, 0);
    clearMenuTuple(h.session);
    const { receipt } = h.receipt();
    assert.equal(receipt.motion.mode, 'examine');
    assert.equal(receipt.motion.frame, 0);
    assert.equal(receipt.motion.frameCount, 4);
    // Draw 1 of examine: increments examine frame to 1; foot confirmation remains pending (1 < 4)
    assert.equal(h.input.painted(receipt.motion), false, `foot frame ${frame}: first examine paint must remain pending`);
    assert.equal(h.input.confirmation.frame, 1);
    assert.equal(h.input.bankFrames.foot, frame, `foot frame ${frame} retained in foot bank`);
  }

  // Distinct saved examine frame: examine advanced to frame 2, then foot starts, item selected, then cleared
  const h = createCursorFixture('examine', 0);
  const r1 = h.receipt().receipt;
  assert.equal(h.input.painted(r1.motion), false);
  assert.equal(h.input.confirmation.frame, 1);
  const r2 = h.receipt().receipt;
  assert.equal(h.input.painted(r2.motion), false);
  assert.equal(h.input.confirmation.frame, 2);
  assert.equal(h.input.bankFrames.examine, 2);

  // Switch to foot confirmation at frame 5
  h.input.confirmation = null;
  h.input.syncMovementMode('foot');
  h.input.pressOk('foot', 8);
  h.input.confirmation.frame = 5;
  assert.equal(h.input.bankFrames.examine, 2, 'saved examine frame 2 survives foot pressOk');
  assert.equal(h.input.bankFrames.foot, 5);

  // Pick use item then clear: must resume examine frame 2, not frame 0 or foot frame 5
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  assert.equal(h.input.visualMode, 'examine');
  assert.equal(h.input.confirmation.mode, 'examine');
  assert.equal(h.input.confirmation.frame, 2);
  assert.equal(h.input.confirmation.frameCount, 4);

  // Next examine paint draws saved frame 2, advances to 3 (does not complete)
  const r3 = h.receipt().receipt;
  assert.equal(r3.motion.frame, 2);
  assert.equal(h.input.painted(r3.motion), false);
  assert.equal(h.input.confirmation.frame, 3);

  // Next examine paint draws frame 3, advances to 4 >= 4 (completes)
  const r4 = h.receipt().receipt;
  assert.equal(r4.motion.frame, 3);
  assert.equal(h.input.painted(r4.motion), true);
  assert.equal(h.input.confirmation, null);
  assert.equal(h.input.bankFrames.foot, 5, 'former foot frame 5 preserved in foot bank');
});

test('S05-01-OP9: opcode9 direct type0 switch accepts live examine receipts and completes on draw 4', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_drawCursor 0x30a98 (0x30b34..0x30c08).
  // Opcode 9 script ('09') changes cursor type to 0 while confirmation began under foot (mode: 'foot', frameCount: 8).
  const h = createCursorFixture('foot', 0, '09');
  assert.equal(h.session.dispatchEvent(1, 2), true);
  assert.equal(h.input.visualMode, 'examine');
  assert.equal(h.input.confirmation.mode, 'foot', 'confirmation mode preserved');

  // Draws 1..3: examine bank advances 1, 2, 3 against examine cap 4; painted returns false
  for (let i = 1; i <= 3; i++) {
    const { receipt } = h.receipt();
    assert.equal(receipt.motion.mode, 'examine');
    assert.equal(receipt.motion.frame, i - 1);
    assert.equal(receipt.motion.frameCount, 4);
    assert.equal(h.input.painted(receipt.motion), false, `draw ${i} must remain pending`);
  }

  // Draw 4: examine bank reaches 4 >= 4; completes doingOkKey and clears confirmation
  const { receipt: r4 } = h.receipt();
  assert.equal(r4.motion.mode, 'examine');
  assert.equal(r4.motion.frame, 3);
  assert.equal(r4.motion.frameCount, 4);
  assert.equal(h.input.painted(r4.motion), true, 'draw 4 must complete');
  assert.equal(h.input.confirmation, null);
});

test('S05-01-BANK: ordinary examine hover leaves saved frame 2, so resumed confirmation finishes on draw 2', () => {
  // Cursor_drawCursor 0x30a98 (0x30b78..0x30ba8), SS_DrawSpriteColl 0x5cf40.
  // Motion 0 hover draw increments returned frame (0) and adds 1 more at 0x30ba4, storing 2 into examine bank.
  const h = createCursorFixture('examine', 0, '', { press: false });
  h.paint(); // idle examine draw
  assert.equal(h.input.bankFrames.examine, 2, 'hover draw leaves saved examine frame 2');
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  const p1 = h.paint();
  assert.equal(p1.receipt.motion.frame, 2);
  assert.equal(p1.completed, false);
  const p2 = h.paint();
  assert.equal(p2.receipt.motion.frame, 3);
  assert.equal(p2.completed, true);
  assert.equal(h.input.confirmation, null);
  assert.equal(h.input.bankFrames.examine, 0);
});

test('S05-01-BANK: completed icon then key 1 reset clears saved examine bank before later confirmation', () => {
  // Cursor_changeCursor 0x2fdd0 (0x2fdf8..0x2fe08) -> setGCurMotion 0x2fc88 (0x2fcd4..0x2fcd8).
  // Key 1 reset resets selected bank frame to 0 via setGCurMotion.
  const h = createCursorFixture('examine', 0, '');
  h.paint(); // draw 1: frame 0 -> bank examine 1
  h.paint(); // draw 2: frame 1 -> bank examine 2
  assert.equal(h.input.bankFrames.examine, 2);
  pickUseSlot(h.session, 0);
  assert.equal(h.paint().completed, true, 'item icon completes on first draw');
  h.c.resetActorAction(true);
  assert.equal(h.input.bankFrames.examine, 0, 'key 1 setGCurMotion resets examine bank frame to 0');
  assert.equal(h.input.confirmation, null);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  for (let d = 1; d <= 4; d++) {
    const p = h.paint();
    assert.equal(p.receipt.motion.frame, d - 1);
    assert.equal(p.completed, d === 4);
  }
  assert.equal(h.input.confirmation, null);
});

test('S05-01-BANK: native frame normalization precedes completion: saved examine frame 4 restarts at 0', () => {
  // SS_DrawSpriteColl 0x5cf40 (0x5cf4c..0x5cf94): current_frame >= max_frames normalizes to 0.
  const h = createCursorFixture('foot', 5, '', { savedExamine: 4 });
  pickUseSlot(h.session, 0);
  clearMenuTuple(h.session);
  const p = h.paint();
  assert.equal(p.receipt.motion.frame, 0, 'raw frame 4 normalizes to frame 0');
  assert.equal(p.completed, false, 'normalized frame 0 advances to 1 and does not complete');
  assert.equal(h.input.bankFrames.examine, 1);
});

test('S05-01-OP9: opcode 9 after real hover history uses saved examine frame 2 and finishes on draw 2', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_drawCursor 0x30a98 (0x30b78..0x30ba8).
  // Opcode 9 changes cursor type to 0 without mutating confirmation motion or latch.
  const h = createCursorFixture('examine', 0, '09', { press: false });
  h.paint(); // idle examine draw: saves frame 2 in examine bank
  assert.equal(h.input.bankFrames.examine, 2);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  assert.equal(h.session.dispatchEvent(1, 2), true); // script runs opcode 9 -> type 0
  const p1 = h.paint();
  assert.equal(p1.receipt.motion.frame, 2);
  assert.equal(p1.completed, false);
  const p2 = h.paint();
  assert.equal(p2.receipt.motion.frame, 3);
  assert.equal(p2.completed, true);
  assert.equal(h.input.confirmation, null);
});

test('S05-01-OP9: opcode 9 after real key 1 reset uses reset examine frame 0 and finishes on draw 4', () => {
  // Cursor_ChangeCursorType 0x2fe30 (0x2fe60..0x2fe70), Cursor_changeCursor 0x2fdd0 -> setGCurMotion 0x2fc88.
  const h = createCursorFixture('examine', 0, '09');
  h.paint(); // draw 1
  h.paint(); // draw 2
  assert.equal(h.input.bankFrames.examine, 2);
  pickUseSlot(h.session, 0);
  assert.equal(h.paint().completed, true);
  h.c.resetActorAction(true); // key 1 reset -> bank examine 0
  assert.equal(h.input.bankFrames.examine, 0);
  h.input.syncMovementMode('foot');
  h.input.contact.mode = 'foot';
  h.input.pressOk('foot', 8);
  assert.equal(h.session.dispatchEvent(1, 2), true); // script runs opcode 9 -> type 0
  for (let d = 1; d <= 4; d++) {
    const p = h.paint();
    assert.equal(p.receipt.motion.frame, d - 1);
    assert.equal(p.completed, d === 4);
  }
  assert.equal(h.input.confirmation, null);
});



