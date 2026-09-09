/**
 * Approved ROP1-B252 (S09-02), round-23 follow-up: a '#' kept across the
 * opcode-20 event replacement must behave exactly like a '#' accepted at the
 * continuation event's first wait.
 *
 * Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
 * - EventMgr_KeyPressed 0x379ac..0x379c4 sets _bSkipEvent (GOT 0x8bbd8)
 *   unless EventMgr_isNtPopup 0x35508 admits a popup/select owner.
 * - EventMgr_tickEvent opcode-20 branch 0x3959c..0x395c4 stores
 *   _otherEvent = funcVar[0], calls EventMgr_endEvent(0) 0x3800c ->
 *   EventMgr_initTemp 0x37f64, whose 0x37fbc..0x37fd0 zeroes _bSkipEvent,
 *   then checkAndDoEvent(-1, id) 0x3943c runs the continuation unskipped.
 *   The APK therefore drops a '#' armed in the choice phase-0 frame or in
 *   the one-frame opcode-20 yield; the approved correction keeps it and
 *   replays it at the continuation's first wait.
 * - A '#' accepted at that wait survives an opcode-47 fade: the EventMgr_
 *   movieSkip arm for op47 (0x37b3c -> 0x37b8c) returns 0 without touching
 *   the flag, EventMgr_tickMovie 0x37d80..0x37d88 falls through to its normal
 *   arm, and the following text boxes are skipped. The opcode-44/47
 *   dispatch wrapper 0x38a54 clears a skip that is already set before the
 *   setter; it must not cancel the carried B252 skip.
 * - Four shipped choices continue with opcode 47 first: map 24 F6#30 ->
 *   event 11 (F31), map 31 F24#8 -> event 11 (F27), map 116 F2#5 -> event 2
 *   (F4) and map 116 F25#13 -> event 12 (F29).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { hexToBytes } from '../src/game/opening.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

// Same image-dimension derivation as the other pack-1 VM tests. Some rooms
// reached by these routes have no extracted background record (for example
// map 117); the test only exercises skip bookkeeping, so a neutral 240x400
// viewport stands in for those and leaves every wait/opcode decision intact.
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !/^mt\/_IMG_M_(\d+)$/.test(record.name)) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = { w: 240, h: 400 };
}

// Event owners that need a player answer: no skip drain can pass them.
const BLOCK = new Set(['select', 'popup', 'gameover', 'minigame', 'credits', 'blocked']);
// Waits whose completion needs an extra host service (OK / paint receipt).
const INPUT = new Set([...BLOCK, 'title', 'animation']);

function isTerminal(snap) {
  if (snap.error) return true;
  if (snap.wait === null && snap.queue.length === 0) return true;
  if (INPUT.has(snap.wait)) return true;
  return snap.wait === 'dialogue' && snap.skipping === false;
}

function stateOf(snap) {
  return {
    wait: snap.wait,
    mapId: snap.mapId,
    status: snap.status,
    select: snap.select?.id ?? null,
    dialogue: snap.dialogue?.textId ?? null,
    skipping: snap.skipping,
    error: snap.error?.message ?? null,
  };
}

/** Run the real VM services until the first blocking choice. */
function advanceToSelect(session, marker) {
  for (let step = 0; step < 1200; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`advanceToSelect halted: ${snap.error.message}`);
    if (snap.wait === 'select') {
      assert.ok(snap.select.id.includes(marker), `expected choice ${marker}, live ${snap.select.id}`);
      return session;
    }
    if (BLOCK.has(snap.wait)) throw new Error(`advanceToSelect stopped at ${snap.wait}`);
    if (snap.wait === 'dialogue' && !snap.skipping) session.advanceDialogue();
    else if (snap.wait === 'title' || snap.wait === 'animation') session.didRender();
    session.tick();
  }
  throw new Error('advanceToSelect budget exceeded');
}

/** Map 24's shipped entry: clear-count >= 1 runs F6, whose choice then
 *  replaces with event 11 (F31, opcode 47 first). */
function map24Choice() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.game.clearCount = 1;
  session.enterMap(24);
  return advanceToSelect(session, ':6:98:');
}

/** Real map data with an empty entry chunk and one extra condition chunk
 *  that dispatches the shipped function; every function, string and event
 *  chunk stays the shipped bytecode. */
function choiceSession(choice) {
  const maps = structuredClone(mapsJson);
  const map = maps.maps.find((item) => item.id === choice.mapId);
  map.conditions.chunks.find((item) => item.id === 0).hex = '';
  map.conditions.chunks.push({ id: 200, hex: choice.func.toString(16).padStart(2, '0') });
  const session = new GameSession({ mapsJson: maps, spritesJson, imageDimensions });
  session.enterMap(choice.mapId);
  assert.equal(session.inspect(200), true);
  return advanceToSelect(session, `:${choice.func}:${choice.offset}:`);
}

/** Arm the '#' in the finding's frame and run the op-20 replacement. */
function beginChoice(session, mode) {
  assert.equal(session.wait, 'select');
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  if (mode === 'phase0') session.setSkipEvent(true);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  if (mode === 'yield') session.setSkipEvent(true);
  session.tick(); // EventMgr_tickEvent 0x3959c..0x395c4 replacement
  if (mode === 'control') session.setSkipEvent(true); // '#' at the first wait
  return session;
}

function dialogueWaits(states) {
  return states.filter((snap) => snap.wait === 'dialogue' && snap.dialogue !== null).map((snap) => snap.dialogue.textId);
}

function record(session, states) {
  const snap = session.snapshot();
  states.push(snap);
  return snap;
}

/** Control: tick until the first wait that needs a player answer. */
function driveControl(session) {
  const states = [];
  let snap = record(session, states);
  let ticks = 0;
  while (!isTerminal(snap) && ticks < 500) {
    session.tick();
    ticks += 1;
    snap = record(session, states);
  }
  return { end: stateOf(snap), ticks, texts: dialogueWaits(states) };
}

/** Kept skip: run to the same frame index (it may finish one frame earlier). */
function driveKept(session, ticks) {
  const states = [];
  let snap = record(session, states);
  for (let i = 0; i < ticks; i++) {
    if (isTerminal(snap)) break;
    session.tick();
    snap = record(session, states);
  }
  return { end: stateOf(snap), texts: dialogueWaits(states) };
}

function compareChoice(sessionFactory) {
  const control = driveControl(beginChoice(sessionFactory(), 'control'));
  const result = { control };
  for (const mode of ['phase0', 'yield']) {
    result[mode] = driveKept(beginChoice(sessionFactory(), mode), control.ticks);
  }
  return result;
}

test('Approved ROP1-B252 (S09-02): # in map 24 F6 phase 0 skips texts 86..89 like # at the op-47 fade wait', () => {
  const result = compareChoice(map24Choice);
  for (const text of [86, 87, 88, 89]) {
    assert.equal(result.control.texts.includes(text), false, `control must skip text ${text}`);
    assert.equal(result.phase0.texts.includes(text), false, `phase-0 # must skip text ${text}`);
  }
  assert.deepEqual(result.phase0.end, result.control.end);
});

test('Approved ROP1-B252 (S09-02): # in map 24 F6 op-20 yield skips texts 86..89 like # at the fade wait', () => {
  const result = compareChoice(map24Choice);
  for (const text of [86, 87, 88, 89]) {
    assert.equal(result.yield.texts.includes(text), false, `yield # must skip text ${text}`);
  }
  assert.deepEqual(result.yield.end, result.control.end);
});

/** Every shipped opcode 50/51 choice, in map/function order. */
function shippedChoices() {
  const choices = [];
  for (const map of mapsJson.maps) {
    for (const chunk of map.functions.chunks) {
      let instructions;
      try {
        instructions = decodeFunctionChunk(hexToBytes(chunk.hex));
      } catch {
        continue;
      }
      instructions.forEach((ins, index) => {
        if (ins.opcode === 50 || ins.opcode === 51) {
          choices.push({ mapId: map.id, func: chunk.id, offset: ins.offset, index });
        }
      });
    }
  }
  return choices;
}

test('Approved ROP1-B252 (S09-02): all 31 shipped choices drain like a # at their first wait', () => {
  const choices = shippedChoices();
  assert.equal(choices.length, 31);
  for (const choice of choices) {
    const label = `map ${choice.mapId} F${choice.func}#${choice.index} (offset ${choice.offset})`;
    const result = compareChoice(() => choiceSession(choice));
    assert.deepEqual(result.phase0.end, result.control.end, `${label}: phase-0 # end state`);
    assert.deepEqual(result.yield.end, result.control.end, `${label}: yield # end state`);
    // The four opcode-47 continuations are the ones this follow-up fixes:
    // their fade must be consumed in skip mode, not run to full duration.
    assert.equal(result.phase0.end.skipping, result.control.end.skipping, label);
    assert.equal(result.yield.end.skipping, result.control.end.skipping, label);
  }
});
