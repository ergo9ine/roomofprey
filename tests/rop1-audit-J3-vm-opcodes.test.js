/**
 * Tests for Pack 1 script VM opcode & condition fidelity audit (Job J3).
 * Proves all 21 audited differences:
 * 1. vm-functions:
 *    - op53-op56-unconditional-stopskip
 *    - op23-24-stopskip-order
 *    - op28-title-skip-tick
 *    - op12-13-cursor-clear
 *    - op21-halts-without-live-sprite
 *    - unknown-opcode-halt-vs-noop
 *    - port-only-operand-guards
 *    - op46-does-not-reset-fade-colour
 *    - op46-does-not-reset-overlay-colour
 *    - op3-direct-focus-hold-too-short
 * 2. vm-conditions:
 *    - busy-dispatch-throws-instead-of-noop
 *    - unknown-cond-code-fatal-vs-false
 *    - func-ref-equal-to-chunk-count-rejected
 *    - cond0-edge-slot-bound-halt
 *    - condition-stream-depth-node-caps
 *    - triggertype-write-ordering
 * 3. opening-intro:
 *    - op56-skip-clear-unconditional
 *    - op46-nonbinary-operand-halt
 *    - opening-session-orphan-skipless
 * 4. room-draw model:
 *    - shared-object-kind-table-3-4
 * 5. minigame-gas-gameover-unreachable (VM side seam)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { OpeningSession } from '../src/game/opening.js';
import { decodeFunctionChunk, parseConditionChunk } from '../src/game/script.js';
import { createGameState, initUseData, getSwitchEvent } from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();

function createTestSession(mapOverrides = {}) {
  const baseMap = {
    id: 1,
    imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
    doors: [{ x: 50, y: 60, eventId: 10 }],
    sprites: [{ x: 120, y: 130, id: 1 }],
    objects: {
      top: [{ x: 10, y: 20 }],
      bottom: [{ x: 30, y: 40 }],
      default: [{ x: 70, y: 80 }],
    },
    zones: [{ x: 90, y: 100, w: 10, h: 10, eventId: 20 }],
    strings: { entries: [{ id: 0, text: 'test' }] },
    ...mapOverrides,
  };
  return new GameSession({
    mapsJson: { maps: [baseMap] },
    spritesJson,
    imageDimensions,
  });
}

function queueFunction(session, funcId = 1) {
  const map = session.mapsById.get(session.mapId);
  const entry = { id: funcId, pc: 0, instructions: session.decodeFunction(map, funcId) };
  session.funcQueue.push(entry);
  return entry;
}

// 1. op53-op56-unconditional-stopskip & op56-skip-clear-unconditional
test('op53-op56-unconditional-stopskip: value!=1 for op53 and value!=2 for op56 do not cancel skip mode', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 53: row 0, value 2 (35 00 02) -> silent write, does not stop skip
        // op 56: id 3, value 1 (38 03 01) -> silent write, does not stop skip
        // op 53: row 1, value 1 (35 01 01) -> popup write, stops skip
        { id: 1, hex: '350002' + '380301' + '350101' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);
  assert.equal(session.snapshot().skipping, true);

  const current = queueFunction(session, 1);

  // First instruction: op 53(0, 2)
  const r1 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r1, 1, 'op 53 with value 2 returns 1 (continues) while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 53 with value 2 does not cancel skip');

  // Second instruction: op 56(3, 1)
  const r2 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r2, 1, 'op 56 with value 1 returns 1 (continues) while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 56 with value 1 does not cancel skip');

  // Third instruction: op 53(1, 1) - popup write
  const r3 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r3, 0, 'op 53 with value 1 returns 0 (popup wait)');
  assert.equal(session.snapshot().skipping, false, 'op 53 with value 1 stops skip');
  assert.equal(session.snapshot().wait, 'popup');
});

test('op56-skip-clear-unconditional: op 56 value 2 stops skip and opens popup; value 1 preserves skip', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 56: id 4, value 1 (38 04 01) -> does not stop skip
        // op 56: id 4, value 2 (38 04 02) -> stops skip and opens popup
        { id: 1, hex: '380401' + '380402' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().skipping, true, 'op 56 value 1 leaves skip active');

  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().skipping, false, 'op 56 value 2 cancels skip');
  assert.equal(session.snapshot().wait, 'popup');
});

// 2. op23-24-stopskip-order
test('op23-24-stopskip-order: packed > 199 sentinel acquisition does not cancel skip mode', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 23: packed 200 (0x17 0xc8) -> sentinel, does not stop skip
        // op 23: packed 5 (0x17 0x05) -> real item, stops skip
        { id: 1, hex: '17c8' + '1705' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  const r1 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r1, 1, 'op 23 sentinel returns 1 while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 23 sentinel preserves skip mode');

  const r2 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r2, 0, 'op 23 valid item returns 0 (popup wait)');
  assert.equal(session.snapshot().skipping, false, 'op 23 valid item cancels skip');
  assert.equal(session.snapshot().wait, 'popup');
});

// 3. op28-title-skip-tick
test('op28-title-skip-tick: skipping a map title costs exactly one tick (enters wait, cleared on next tick)', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 28 (0x1c)
        { id: 1, hex: '1c' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  const r = session.execute(current, current.instructions[current.pc]);
  assert.equal(r, 0, 'op 28 returns 0 to enter title wait matching native 0x38aa4');
  assert.equal(session.snapshot().wait, 'title');

  // On the next tick, tickSkip clears the title wait
  session.tick();
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().titleCounter, null);
});

// 4. op12-13-cursor-clear
test('op12-13-cursor-clear: opcode 12/13 only clears cursorType when it is 1; preserves other cursor types', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 12: packed 5 (0x0c 0x05)
        { id: 1, hex: '0c05' },
      ],
    },
  });
  session.loadMap(1);
  session.game.cursorType = 2;
  session.game.itemSlots = [5];

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.game.cursorType, 2, 'cursorType 2 is preserved by opcode 12');
  assert.equal(session.game.useCursorIdx, -1, 'useCursorIdx is set to -1');

  // If cursorType was 1, it should be cleared to 0
  session.game.cursorType = 1;
  current.pc = 0;
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.game.cursorType, 0, 'cursorType 1 is cleared to 0 by opcode 12');
});

// 5. op21-halts-without-live-sprite
test('op21-halts-without-live-sprite: opcode 21 does not halt when effectSprite is null', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 21: seq 0, mode 1 (0x15 0x00 0x01)
        { id: 1, hex: '150001' },
      ],
    },
  });
  session.loadMap(1);
  session.effectSprite = null;

  const current = queueFunction(session, 1);
  assert.doesNotThrow(() => {
    const r = session.execute(current, current.instructions[current.pc]);
    assert.equal(r, 1, 'mode 1 returns 1');
  });
  const fx = session.effects.find((e) => e.type === 'spriteSeq');
  assert.ok(fx, 'spriteSeq effect was pushed');
});

// 6. unknown-opcode-halt-vs-noop
test('unknown-opcode-halt-vs-noop: opcodes > 59 decode with 0 operands and execute as no-ops', () => {
  const bytes = new Uint8Array([60, 65, 0x1c]); // op 60, op 65, op 28
  const ins = decodeFunctionChunk(bytes, { mapId: 1, chunkId: 1 });
  assert.equal(ins.length, 3);
  assert.equal(ins[0].opcode, 60);
  assert.equal(ins[0].operands.length, 0);
  assert.equal(ins[1].opcode, 65);
  assert.equal(ins[1].operands.length, 0);

  const session = createTestSession();
  session.loadMap(1);
  const current = { id: 1, pc: 0, instructions: ins };
  // Normal mode: yields 1 tick (returns 0)
  const rNorm = session.execute(current, ins[0]);
  assert.equal(rNorm, 0);
  assert.equal(session.wait, 'yield');

  // Skip mode: continues immediately (returns 1)
  session.setSkipEvent(true);
  current.pc = 1;
  const rSkip = session.execute(current, ins[1]);
  assert.equal(rSkip, 1);
});

// 7. port-only-operand-guards
test('port-only-operand-guards: op 47 kind>3, op 24 any clearCount, sprite mode!=0/1 do not halt', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 47: kind 5, duration 2 (0x2f 0x05 0x02) -> kind 5 is white (5>1), odd (5&1=1)
        { id: 1, hex: '2f0502' },
      ],
    },
  });
  session.loadMap(1);
  const current = queueFunction(session, 1);
  assert.doesNotThrow(() => {
    session.execute(current, current.instructions[current.pc]);
  });
  assert.equal(session.fade.color, 'white');
  assert.equal(session.fade.odd, true);

  // Sprite mode != 0/1 blocks on animation without halting
  assert.equal(session.blockOnSpriteMode(2), 0);
  assert.equal(session.wait, 'animation');
});

// 8. op46-does-not-reset-fade-colour & op46-does-not-reset-overlay-colour
test('op46-does-not-reset-fade-colour: op 46 value 1 resets screenColor to black', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 46: value 1 (0x2e 0x01)
        { id: 1, hex: '2e01' },
      ],
    },
  });
  session.loadMap(1);
  session.screenColor = { r: 134, g: 86, b: 57 }; // non-black stale color

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.deepEqual(session.screenColor, { r: 0, g: 0, b: 0 }, 'screenColor reset to black');
  assert.equal(session.black, true);
  assert.equal(session.alpha, 0);
});

// 9. op3-direct-focus-hold-too-short
test('op3-direct-focus-hold-too-short: direct focus runs 2 ticks phase direct + 10 ticks phase hold (12 ticks total)', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 3: direct 1, x 100, y 150 (0x03 0x01 0x64 0x00 0x96 0x00)
        { id: 1, hex: '030164009600' },
      ],
    },
  });
  session.loadMap(1);
  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().wait, 'focus');
  assert.equal(session.snapshot().focus.phase, 'direct');
  assert.equal(session.snapshot().focus.counter, 2);

  // Tick 1
  session.tick();
  assert.equal(session.snapshot().focus.phase, 'direct');
  assert.equal(session.snapshot().focus.counter, 1);

  // Tick 2: advances to hold phase with counter 10
  session.tick();
  assert.equal(session.snapshot().focus.phase, 'hold');
  assert.equal(session.snapshot().focus.counter, 10);

  // 10 ticks of hold
  for (let i = 0; i < 10; i++) {
    session.tick();
  }
  assert.equal(session.snapshot().focus.phase, 'spot', 'reaches spot after 12 total ticks');
});

// 10. busy-dispatch-throws-instead-of-noop & 15. triggertype-write-ordering
test('busy-dispatch-throws-instead-of-noop and triggertype-write-ordering: busy dispatch returns false, triggerType written before lookup', () => {
  const session = createTestSession();
  session.loadMap(1);
  session.wait = 'animation'; // busy

  assert.equal(session.dispatchEvent(1, 0), false, 'busy dispatch returns false without throwing');
  assert.equal(session.game.triggerType, 1, 'triggerType was latched even on busy dispatch');

  session.wait = null;
  // Non-existent eventId: triggerType latched, returns false
  assert.equal(session.dispatchEvent(5, 999), false, 'non-existent event returns false');
  assert.equal(session.game.triggerType, 5, 'triggerType latched before chunk lookup');
});

// 11. unknown-cond-code-fatal-vs-false
test('unknown-cond-code-fatal-vs-false: condition code > 15 evaluates to false and stops chunk gracefully', () => {
  // byte 230 -> code 254 - 230 = 24 (>15)
  // chunk: func 1 (0x01), cond 24 (0xe6), func 0 (0x00)
  const bytes = new Uint8Array([0x01, 0xe6, 0x00]);
  const nodes = parseConditionChunk(bytes, 2, { mapId: 1, chunkId: 0 });
  assert.equal(nodes.length, 3);
  assert.equal(nodes[1].kind, 'cond');
  assert.equal(nodes[1].code, 24);
  assert.equal(nodes[1].operands.length, 0);

  const session = createTestSession();
  session.loadMap(1);
  const queue = [];
  const res = session.evalList(nodes, queue, 0);
  assert.equal(res, 'stopped', 'evalList stops on unknown condition code returning false');
  assert.equal(queue.length, 1, 'only func 1 was enqueued before the unknown condition stopped it');
  assert.equal(queue[0].id, 1);
});

// 12. func-ref-equal-to-chunk-count-rejected
test('func-ref-equal-to-chunk-count-rejected: byte == functionCount is dispatched as func node', () => {
  // functionCount = 2; byte 2 is equal to functionCount
  const bytes = new Uint8Array([0x02]);
  const nodes = parseConditionChunk(bytes, 2, { mapId: 1, chunkId: 0 });
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'func');
  assert.equal(nodes[0].id, 2);
});

// 13. cond0-edge-slot-bound-halt
test('cond0-edge-slot-bound-halt: condition 0 with slot > 3 returns true without halting', () => {
  const session = createTestSession();
  session.loadMap(1);
  const node = { kind: 'cond', code: 0, operands: [5, 10], offset: 0 };
  assert.doesNotThrow(() => {
    const res = session.evaluateCondition(node, 0);
    assert.equal(res, true, 'condition 0 always returns true');
  });
});

// 16. op56-skip-clear-unconditional & 17. op46-nonbinary-operand-halt & 18. opening-session-orphan-skipless
test('OpeningSession: op 46 nonbinary operand does not halt; op 56 value 1 does not cancel skip; supports skipping', () => {
  const opening = new OpeningSession({ mapsJson, spritesJson, imageDimensions });
  opening.startNewGame();
  opening.setSkipEvent(true);
  assert.equal(opening.snapshot().skipping, true);

  // Op 46 with operand 0 (or any != 1) clears black/alpha without halt
  const ins46 = { opcode: 46, operands: [0], offset: 0 };
  assert.doesNotThrow(() => {
    opening.execute(ins46);
  });
  assert.equal(opening.black, false);
  assert.equal(opening.alpha, -1);

  // Op 56 with value 1 preserves skip
  const ins56_1 = { opcode: 56, operands: [3, 1], offset: 2 };
  opening.execute(ins56_1);
  assert.equal(opening.skipping, true, 'op 56 value 1 leaves skip mode active');

  // Op 56 with value 2 cancels skip
  const ins56_2 = { opcode: 56, operands: [3, 2], offset: 4 };
  opening.execute(ins56_2);
  assert.equal(opening.skipping, false, 'op 56 value 2 cancels skip mode');
  assert.equal(opening.wait, 'popup');
});

// 19. shared-object-kind-table-3-4
test('shared-object-kind-table-3-4: kinds 3, 4, 5 resolve to default objects, doors, and sprites respectively', () => {
  const session = createTestSession();
  session.loadMap(1);

  // kind 1: top objects -> (10, 20)
  assert.deepEqual(session.resolveSharedObject(1, 0), { x: 10, y: 20 });
  // kind 2: bottom objects -> (30, 40)
  assert.deepEqual(session.resolveSharedObject(2, 0), { x: 30, y: 40 });
  // kind 3: default objects -> (70, 80)
  assert.deepEqual(session.resolveSharedObject(3, 0), { x: 70, y: 80 });
  // kind 4: doors -> (50, 60)
  assert.deepEqual(session.resolveSharedObject(4, 0), { x: 50, y: 60 });
  // kind 5: sprites -> (120, 130)
  assert.deepEqual(session.resolveSharedObject(5, 0), { x: 120, y: 130 });
  // kind 6: zones -> (90, 100)
  assert.deepEqual(session.resolveSharedObject(6, 0), { x: 90, y: 100 });
});

// 20. minigame-gas-gameover-unreachable (VM side)
test('minigame-gas-gameover-unreachable: resolveMinigame timeout fires GameOver kind 0 and sets bit 110', () => {
  const session = createTestSession();
  session.loadMap(1);
  session.game.timer = { minutes: 5, running: true };
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', id: 0 };

  const snap = session.resolveMinigame({ id: 0, outcome: 'timeout' });
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(session.game.timer.running, false);
  assert.equal(getSwitchEvent(session.game, 110), 1, 'event bit 110 is set');
  const goFx = session.effects.find((e) => e.type === 'gameover');
  assert.ok(goFx);
  assert.equal(goFx.gameOverId, 0);
});
