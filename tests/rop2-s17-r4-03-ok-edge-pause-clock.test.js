/**
 * S17-R4-03: Chapter-timer pauses discard the time between the frame sample
 * and the pause call.
 *
 * Native references:
 * - GameFrame_TimerPause @0x430c0 (GameFrame.c):
 *   Guards positive limit and pause state (0x430cc..0x430ec).
 *   On pause (1): loads saved elapsed at 0x43100, calls MC_knlCurrentTime at
 *   0x43104, calculates elapsed + now - anchor at 0x4310c..0x43118, and stores
 *   at 0x4311c.
 *   On resume (0): stamps fresh anchor at 0x430f4..0x430f8.
 * - Cursor_doingOkKey @0x30dd4 (Cursor.c):
 *   Hotspot completion calls TimerPause(1) at 0x30e10 before EventMgr_OnEventMsgOkKey.
 *   Eligible edge completion calls TimerPause(1) at 0x30e7c before moveEdge.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { ROP2_PACK } from '../src/game/registry.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { extractFunction, APP_SRC } from './helpers/rop2-host-test-harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    const type = buf.readUInt32LE(off);
    if (type !== 1) continue;
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) {
      return pOffset + (va - pVaddr);
    }
  }
  return null;
}

test('S17-R4-03 native instructions: GameFrame_TimerPause @0x430c0 banks elapsed + now - anchor', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  const tpOff = vaOff(buf, 0x43100);
  assert.notEqual(tpOff, null);
  const timerPauseBytes = buf.subarray(tpOff, tpOff + 0x20);
  // 0x4310c: subs r2, r6, r2
  // 0x43114: adds r2, r2, r0
  assert.equal(timerPauseBytes.readUInt32LE(0x0c), 0xe0562002, 'subs r2, r6, r2');
  assert.equal(timerPauseBytes.readUInt32LE(0x14), 0xe0922000, 'adds r2, r2, r0');
});

test('S17-R4-03 host production route: hotspot OK completion folds intra-frame wall tail into elapsedMs without synthetic clock', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  // Frame head at 100450 ms; OK completion at 100457 ms (7 ms into the frame)
  const currentWall = 100457;
  const mockDate = { now: () => currentWall };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };

  const pending = {
    okSeq: 1,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };

  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));

  // Run the production host completion path (no synthetic setWallClockNow)
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    457,
    'host completion folds intra-frame 7ms tail into elapsedMs (450 + 7 = 457)',
  );
});

test('S17-R4-03 host production route: moveEdge completion folds intra-frame wall tail into elapsedMs without synthetic clock', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;
  session.game.edgeMap = [1, 2, 3, 4];

  // Frame head at 100450 ms; edge completion at 100457 ms (7 ms into the frame)
  const currentWall = 100457;
  const mockDate = { now: () => currentWall };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };

  const pending = {
    okSeq: 2,
    mapId: 0,
    block: null,
    type: 'edge',
    edge: 1,
  };

  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));

  // Run the production host completion path (no synthetic setWallClockNow)
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'moveEdge completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    457,
    'host completion folds intra-frame 7ms tail into elapsedMs (450 + 7 = 457)',
  );
});

test('S17-R4-03 host production route: hotspot OK completion banks a signed backward wall delta (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: GameFrame_TimerPause @0x4310c-@0x4311c banks
  // elapsed + now - anchor with signed subs/adds and no clamp, and
  // MIDASKernelManager::currentTime @0x80a14 is ftime-based (@0x80a20), so a
  // 7 ms backward wall-clock correction at the OK completion (anchor
  // 100450, now 100443) reduces elapsed 450 -> 443. Cursor_doingOkKey
  // hotspot completion calls that TimerPause(1) at @0x30e10.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  const mockDate = { now: () => 100443 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 3,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    443,
    'signed rollback delta is banked (450 + 100443 - 100450 = 443), not clamped to zero',
  );
});

test('S17-R4-03 host production route: hotspot OK completion keeps a negative elapsed when rollback crosses zero (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: GameFrame_TimerPause @0x4310c-@0x4311c banks
  // elapsed + now - anchor with signed subs/sbc/adds/adc and strd, with no
  // lower bound, so a 500 ms backward wall-clock correction at the OK
  // completion (anchor 100450, now 99950) stores 450 - 500 = -50.
  // Cursor_doingOkKey hotspot completion calls that TimerPause(1) at @0x30e10.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  const mockDate = { now: () => 99950 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 4,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    -50,
    'signed rollback across zero is stored (450 + 99950 - 100450 = -50), not clamped to zero',
  );
});

test('S17-R4-03 host production route: moveEdge completion keeps a negative elapsed when rollback crosses zero (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: same signed TimerPause @0x4310c-@0x4311c
  // accumulator through the edge arm: Cursor_doingOkKey edge completion
  // calls TimerPause(1) at @0x30e7c, so anchor 100450 with now 99950 stores
  // 450 - 500 = -50.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;
  session.game.edgeMap = [1, 2, 3, 4];

  const mockDate = { now: () => 99950 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 5,
    mapId: 0,
    block: null,
    type: 'edge',
    edge: 1,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'moveEdge completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    -50,
    'signed rollback across zero is stored (450 + 99950 - 100450 = -50), not clamped to zero',
  );
});
