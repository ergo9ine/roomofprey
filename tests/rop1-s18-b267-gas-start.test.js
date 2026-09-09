import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { hostContext } from './helpers/s07-host.js';
import { isRoomIdle } from '../src/game/player-actions.js';

// Native evidence (libroomofprey1.arm32):
// - EventMgr_setParam1 0x38734 opcode 22: 0x38740 Token_getByte,
//   0x38760 dispatch, 0x38860 TimerOn(minutes*60000).
// - GameFrame_TimerOn 0x3d144: 0x3d154 limit, 0x3d15c start anchor,
//   0x3d164 TimerPause(0) leaves the clock running.
// - EventMgr_OnMsgEvent 0x377f0 installs MainFrame_Null Process +
//   EventMgr_Render; GameFrame_drawTimer only from GameFrame_Render
//   0x3db0c / MiniGame_Render 0x55038, so the clock runs undrawn.
// Approved ROP1-B267 (S18-02, round 25): the gas clock armed by opcode 22
// does not run while its event is still running; it starts with the full
// limit when the event has ended and the room is idle.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));

// Shipped tails: func 14 = 22(10),58(0,1),37(255,43),37(255,44);
// funcs 26/27 = 22(5),58(0,1),37(255,43),37(255,44).
function shippedTail(chunkId) {
  const map = mapsJson.maps.find(m => m.id === 17);
  const chunk = map.functions.chunks.find(c => c.id === chunkId);
  const ins = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 17, chunkId });
  const tail = ins.slice(-4);
  return tail.map(t => `${t.opcode}(${[...t.operands].join(',')})`).join(' ');
}

test('ROP1-B267: shipped map 17 tails arm the gas timer before two instruction boxes', () => {
  assert.equal(shippedTail(14), '22(10) 58(0,1) 37(255,43) 37(255,44)');
  assert.equal(shippedTail(26), '22(5) 58(0,1) 37(255,43) 37(255,44)');
  assert.equal(shippedTail(27), '22(5) 58(0,1) 37(255,43) 37(255,44)');
});

// Execute the shipped tail through the real vm.js opcode handlers.
function runTail(tinyHex, minutes) {
  const tinyMap = {
    id: 99, imageId: 99, floor: '1F', name: 'test',
    imageResources: [], objects: { default: [], top: [], bottom: [] }, doors: [],
    spriteResources: [], sprites: [], conditions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 0, length: 0, chunks: [] },
    functions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 1, length: 8, chunks: [{ id: 0, position: 0, length: 8, hex: tinyHex }] },
    strings: { entries: [{ id: 43, text: 'msg43' }, { id: 44, text: 'msg44' }] }, byteLength: 0, consumedBytes: 0, path: 'test', musicId: 0,
  };
  const s = new GameSession({
    mapsJson: { maps: [tinyMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 99: { w: 240, h: 320 } },
    gamePack: { id: 1 },
  });
  s.mapId = 99;
  s.mapsById = new Map([[99, tinyMap]]);
  s.game.timer = { minutes: 0, running: false };
  s.gamePack = { id: 1 };
  s.effects = [];
  s.wait = null;
  s.skipping = false;
  s.pendingTimerExpiry = false;
  s.mapFx = null;
  s.alpha = 255; s.screenColor = { r: 0, g: 0, b: 0 };
  s.blind = { mode: 0, type: 0 };
  s.viewport = { origin: { x: 0, y: 0 }, displayed: { w: 240, h: 320 } };
  const entry = {
    mapId: 99, chunkId: 0, pc: 0,
    instructions: decodeFunctionChunk(Buffer.from(tinyHex, 'hex'), { mapId: 99, chunkId: 0 }),
    waitingEffect: null,
    id: 0,
  };
  s.entryStack = [entry];
  s.queue = [entry];
  s.currentEntry = entry;
  s.funcQueue = [entry];
  const effects = [];
  // opcode 22: arms the timer effect, no wait.
  assert.equal(s.execute(entry, entry.instructions[0]), 1);
  effects.push(...s.effects.splice(0));
  assert.deepEqual(s.game.timer, { minutes, running: true });
  assert.equal(s.wait, null);
  // opcode 58: quest effect, no wait.
  s.effects = [];
  assert.equal(s.execute(entry, entry.instructions[1]), 1);
  effects.push(...s.effects.splice(0));
  assert.equal(s.wait, null);
  // opcode 37 #1: first instruction box, waits.
  s.effects = [];
  assert.equal(s.execute(entry, entry.instructions[2]), 0);
  effects.push(...s.effects.splice(0));
  assert.equal(s.wait, 'dialogue');
  assert.equal(isRoomIdle(s.snapshot()), false);
  return { s, entry, effects };
}

function createTimerHost(session, { startMs = 100000, packId = 1 } = {}) {
  let wall = startMs;
  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'processEffects',
  ], {
    GAME_PACK: { id: packId },
    session,
    request: 1,
    gate: { isCurrent: t => t === 1 },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    paused: false,
    mg: null,
    secondary: null,
    pendingRoomTimerResume: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    Date: { now: () => wall },
    performance: { now: () => wall },
    gameTouchClock: () => wall,
    isRoomIdle,
  });
  return { c, advance(ms) { wall += ms; return wall; }, now: () => wall };
}

test('ROP1-B267: 10-minute arming stays paused through 5 s of reading, then runs 600 s of room time', () => {
  const { s, effects } = runTail('160a3a000125ff2b25ff2c', 10);
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 10, running: true });
  assert.equal(s.wait, 'dialogue', 'the tail ends in the first instruction box');

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects([timerEffect], c.request);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(c.timerRun.running, false, 'ROP1-B267: armed paused while the event owns the frame');
  assert.equal(c.timerRemainingMs(), 600000, 'the strip would read 10:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 600000, 'reading 5 s costs no gas time');
  assert.equal(c.timerRun.running, false);

  // The event ends, the room owns the frame: GameFrame_Process resumes.
  s.wait = null;
  s.entryStack = [];
  s.queue = [];
  s.funcQueue = [];
  s.dialogue = null;
  assert.equal(isRoomIdle(s.snapshot()), true);
  c.resumeTimer();
  assert.equal(c.timerRun.running, true, 'the room process starts the clock');
  assert.equal(c.timerRemainingMs(), 600000, 'first room frame still reads 10:00.00');
  h.advance(600000);
  assert.equal(c.timerRemainingMs(), 0, 'expiry comes 600 s of room time after the event ended');
});

test('ROP1-B267: 5-minute arming starts at 05:00.00 after the instruction boxes', () => {
  const { s, effects } = runTail('16053a000125ff2b25ff2c', 5);
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 5, running: true });

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects([timerEffect], c.request);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRemainingMs(), 300000, 'the strip would read 05:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 300000);
  s.wait = null;
  s.entryStack = [];
  s.queue = [];
  s.funcQueue = [];
  s.dialogue = null;
  c.resumeTimer();
  assert.equal(c.timerRun.running, true);
  h.advance(300000);
  assert.equal(c.timerRemainingMs(), 0, 'expiry comes 300 s of room time after the event ended');
});

// S18-R32-02: the kept-SKIP path (Approved ROP1-B227). The same shipped
// tail run through the real GameSession with _bSkipEvent held drains both
// instruction boxes in the arming tick: the batch ends with wait=null at
// room idle, so the dialogue pause test never fires and the clock would run
// through the retiring frame(s). Approved ROP1-B267 must hold here too:
// the clock armed in an event batch starts at the full limit at the first
// room Process (GameFrame_Process 0x3dd68/0x3dde4 resumes only a paused
// clock). Native rule behind it (libroomofprey1.arm32): EventMgr_setParam1
// 0x38734 opcode 22 -> 0x38860 operand*60000 -> GameFrame_TimerOn 0x3d144
// (limit 0x3d154, anchor now 0x3d15c/0x3d160, TimerPause(0) 0x3d168).
function runTailKeptSkip(tinyHex) {
  const tinyMap = {
    id: 99, imageId: 99, floor: '1F', name: 'test',
    imageResources: [], objects: { default: [], top: [], bottom: [] }, doors: [],
    spriteResources: [], sprites: [], conditions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 0, length: 0, chunks: [] },
    functions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 1, length: 8, chunks: [{ id: 0, position: 0, length: 8, hex: tinyHex }] },
    strings: { entries: [{ id: 43, text: 'msg43' }, { id: 44, text: 'msg44' }] }, byteLength: 0, consumedBytes: 0, path: 'test', musicId: 0,
  };
  const s = new GameSession({
    mapsJson: { maps: [tinyMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 99: { w: 240, h: 320 } },
    gamePack: { id: 1 },
  });
  s.mapId = 99;
  s.mapsById = new Map([[99, tinyMap]]);
  s.game.timer = { minutes: 0, running: false };
  s.gamePack = { id: 1 };
  s.effects = [];
  s.wait = null;
  s.skipping = true;
  s.pendingTimerExpiry = false;
  s.mapFx = null;
  s.alpha = 255; s.screenColor = { r: 0, g: 0, b: 0 };
  s.blind = { mode: 0, type: 0 };
  s.viewport = { origin: { x: 0, y: 0 }, displayed: { w: 240, h: 320 } };
  const entry = {
    mapId: 99, chunkId: 0, pc: 0,
    instructions: decodeFunctionChunk(Buffer.from(tinyHex, 'hex'), { mapId: 99, chunkId: 0 }),
    waitingEffect: null,
    id: 0,
  };
  s.entryStack = [entry];
  s.queue = [entry];
  s.currentEntry = entry;
  s.funcQueue = [entry];
  // The real skip tick: tickSkipping discards both instruction boxes and
  // retires the event in this one tick.
  const afterTick = s.tick();
  const effects = s.drainEffects();
  return { s, effects, afterTick };
}

test('S18-R32-02: clock armed in a kept-SKIP tick starts at the full limit at the first room Process', () => {
  const { s, effects, afterTick } = runTailKeptSkip('160a3a000125ff2b25ff2c');
  assert.equal(afterTick.wait, null, 'the kept-SKIP drain ends the event in the arming tick');
  assert.equal(afterTick.status, 'done');
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 10, running: true });
  assert.ok(effects.some(e => e.type === 'textbox'), 'the batch carries the discarded instruction boxes');

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects(effects, c.request);
  assert.equal(c.timerRun.running, false, 'S18-R32-02: armed paused on the kept-SKIP path');
  assert.equal(c.timerRemainingMs(), 600000, 'the strip would read 10:00.00');
  h.advance(55); // the retiring event frame that the base port charged
  assert.equal(c.timerRemainingMs(), 600000, 'retiring frame(s) cost no gas time');
  // The first room Process (GameFrame_Process 0x3dd68/0x3dde4) resumes it.
  c.resumeTimer();
  assert.equal(c.timerRun.running, true, 'the first room Process starts the clock');
  assert.equal(c.timerRemainingMs(), 600000, 'first room frame still reads 10:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 595000, 'room time counts down from the full limit');
});

test('S18-R32-02: a held skip at the arming batch also arms the clock paused', () => {
  const heldSession = {
    gamePack: { id: 1 },
    wait: 'popup',
    snapshot: () => ({ wait: 'popup', queue: [{}], error: null, skipping: true }),
  };
  const h = createTimerHost(heldSession);
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, false, '_bSkipEvent still holds the frame: the clock stays paused');
  assert.equal(c.timerRemainingMs(), 600000);
});

test('S18-R32-02: packs 2-6 keep running the countdown on the kept-SKIP shape too', () => {
  const skipShape = {
    gamePack: { id: 2 },
    wait: null,
    snapshot: () => ({ wait: null, queue: [], error: null, skipping: false }),
  };
  const h = createTimerHost(skipShape, { packId: 2 });
  const { c } = h;
  c.processEffects([
    { type: 'timer', mapId: 99, minutes: 10, running: true },
    { type: 'textbox', mapId: 99 },
  ], c.request);
  assert.equal(c.timerRun.running, true, 'non-pack-1 sessions are untouched by the new pause arm');
});

test('ROP1-B267: a gas timer armed with no text after it runs at once', () => {
  const idleSession = {
    gamePack: { id: 1 },
    wait: null,
    snapshot: () => ({ wait: null, queue: [], error: null }),
  };
  const h = createTimerHost(idleSession);
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, true, 'no event owns the frame: the clock runs as before');
  assert.equal(c.timerRemainingMs(), 600000);
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 595000, 'room time counts down from the arming');
});

test('ROP1-B267: packs 2-6 keep running the countdown through dialogue', () => {
  const dialogueSession = {
    gamePack: { id: 2 },
    wait: 'dialogue',
    snapshot: () => ({ wait: 'dialogue', queue: [{}], error: null }),
  };
  const h = createTimerHost(dialogueSession, { packId: 2 });
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, true, 'non-pack-1 sessions are untouched');
});
