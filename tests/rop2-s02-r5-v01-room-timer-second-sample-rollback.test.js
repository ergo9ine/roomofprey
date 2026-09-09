/**
 * S02-V01: Room timer expires after a backward second clock sample that keeps
 * the APK timer alive (original bug reproduced).
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_drawTimer @0x45108:
 *   0x4511c calls GameFrame_getCurRemainTime @0x43058 for the first display/alarm sample
 *   and 0x45120 stores that remaining time at [sp, #0x68] (reloaded at 0x4519c/0x451b4
 *   for the 8 MM:SS:CC HUD digit blits).
 *   0x457f8..0x4581c calls MC_knlCurrentTime @0x45800 for a second realtime sample,
 *   computes signed 64-bit accumulated + now - anchor without a zero floor or max with
 *   sample 1, and stores it separately at [sp, #0x50] (@0x4581c).
 *   0x457c0..0x45834 compares signed [sp, #0x50] against duration; only expiry sets
 *   event switch 44, calls GameFrame_TimerOff @0x43224, and dispatches chunk 13 @0x457f4.
 * - EventMgr_setParam1 @0x3b0b0:
 *   0x3b124..0x3b144 opcode 28 arms GameFrame_TimerOn(s8(minutes) * 60000);
 *   shipped SCR_M_109 F0@199 has [28, 3] (180000 ms) and C13 = [21] -> F21.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { getSwitchEvent } from '../src/game/state.js';
import {
  roP2TimerReadout,
  planTimerHud,
  paintRoP2TimerHud,
  isRoP2IdleRoomOwner,
} from '../src/render/rop2/room.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const SCENARIO = loadRoP2Scenario(MAPS_JSON);
const VM_MAPS = [...SCENARIO.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const IMG_DIMS = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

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
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

function extractDeclaration(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = src.slice(node.start, node.end);
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `missing ${name} in src/app.js`);
  return found;
}

const POLL_DECL = extractDeclaration(APP_SRC, 'rop2PollRoomTimerAfterInput');
const PAINT_DECL = extractDeclaration(APP_SRC, 'paintRoP2RoomTimerHud');

function bootScene109At100000() {
  const scene109 = SCENARIO.byScene.get(109);
  const fn0 = scene109.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 109, chunkId: 0 });
  const op28 = fn0Ins.find((ins) => ins.offset === 199);
  assert.equal(op28?.opcode, 28, 'shipped SCR_M_109 F0@199 is opcode 28');
  assert.deepEqual(Array.from(op28?.operands ?? []), [3], 'shipped SCR_M_109 F0@199 arms 3 minutes');
  const c13 = scene109.conditions.chunks.find((c) => c.id === 13);
  assert.equal(c13?.hex, '15', 'shipped SCR_M_109 C13 dispatches F21 (0x15)');

  const session = new RoP2GameSession({
    maps: VM_MAPS,
    sprites: [],
    imageDimensions: IMG_DIMS,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.loadMap(109);
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
  session.setWallClockNow(null);
  assert.equal(session.wait, null, 'SCR_M_109 settled to room exploration');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 180000, '3-minute timer armed');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session._roomTimerRenderPrechargedMs = 0;
  session._chapterMidFrameOffsetMs = 0;
  return session;
}

function makeRoomPollSandbox(session, dateReads) {
  let idx = 0;
  const cells = [];
  const ctx = {
    save() {},
    restore() {},
    drawImage(...args) {
      cells.push(args[1] / 9);
    },
  };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    frameSampleAt: 100000,
    chapterClockSampleAt: 100000,
  };
  const sandbox = {
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    Date: {
      now: () => dateReads[Math.min(idx++, dateReads.length - 1)],
    },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx },
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
    rop2TimerArt: { width: 99, height: 13 },
    rop2WorldNav: { view: { showY: 50 } },
    roP2TimerReadout,
    planTimerHud,
    paintRoP2TimerHud,
    isRoP2IdleRoomOwner,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${POLL_DECL}\n${PAINT_DECL}`, sandbox);
  return { sandbox, rop2, cells };
}

test('S02-V01 native words: GameFrame_drawTimer @0x45108 keeps sample 1 at [sp+0x68] for digits and sample 2 at [sp+0x50] for expiry', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => buf.readUInt32LE(vaOff(buf, va));

  assert.equal(u32(0x4511c), 0xebfff7cd, '0x4511c: bl GameFrame_getCurRemainTime (sample 1)');
  assert.equal(u32(0x45120), 0xe1cd06f8, '0x45120: strd r0, r1, [sp, #0x68] (save sample 1 remain)');
  assert.equal(u32(0x4519c), 0xe1cd06d8, '0x4519c: ldrd r0, r1, [sp, #0x68] (digit division reads sample 1)');
  assert.equal(u32(0x451b4), 0xe1cd66d8, '0x451b4: ldrd r6, r7, [sp, #0x68] (digit remainder reads sample 1)');
  assert.equal(u32(0x45800), 0xeb00d0d9, '0x45800: bl MC_knlCurrentTime (sample 2)');
  assert.equal(u32(0x4580c), 0xe0566002, '0x4580c: subs r6, r6, r2 (accum - anchor)');
  assert.equal(u32(0x45814), 0xe0966000, '0x45814: adds r6, r6, r0 (+ sample2)');
  assert.equal(u32(0x4581c), 0xe1cd65f0, '0x4581c: strd r6, r7, [sp, #0x50] (store sample 2 separately)');
  assert.equal(u32(0x45828), 0xe59d1050, '0x45828: ldr r1, [sp, #0x50] (expiry compares sample 2)');
  assert.equal(u32(0x457dc), 0xebfff10c, '0x457dc: bl GameData_setSwitchEvent(44, 1)');
  assert.equal(u32(0x457e0), 0xebfff68f, '0x457e0: bl GameFrame_TimerOff');
  assert.equal(u32(0x457f4), 0xeaffe84f, '0x457f4: b EventMgr_checkAndDoEvent(-1, 13)');
});

test('S02-V01 shipped SCR_M_109 HUD blits: first-sample MM:SS:CC survives forward (101000/101011) and rollback (280001/277001) expiry resamples', () => {
  // 1. Ordinary forward exploration frame: sample 1 = 101000 (179000 ms -> 02:59:00),
  //    sample 2 = 101011 (banks 1011 ms -> 178989 ms = 02:58:98). HUD must blit 02:59:00.
  const forwardSession = bootScene109At100000();
  const { sandbox: fwdBox, rop2: fwdRop2, cells: fwdCells } = makeRoomPollSandbox(forwardSession, [101000, 101011]);
  assert.equal(fwdBox.rop2PollRoomTimerAfterInput(forwardSession.snapshot()), false);
  fwdBox.paintRoP2RoomTimerHud();
  assert.deepEqual(
    fwdCells,
    [0, 2, 10, 5, 9, 10, 0, 0],
    'first-sample MM:SS:CC (02:59:00) must survive second expiry read (101011)',
  );
  assert.equal(forwardSession.game.timer2.elapsedMs, 1011, 'bank retains second sample 1011 ms');
  assert.equal(forwardSession.snapshot().timer2.remainingMs, 178989);
  assert.equal(fwdRop2.chapterClockSampleAt, 101011);

  // Repeated overlay paint on the same guest frame (rop2PaintFrame + rop2RepaintNow) preserves 02:59:00.
  fwdCells.length = 0;
  fwdBox.paintRoP2RoomTimerHud();
  assert.deepEqual(fwdCells, [0, 2, 10, 5, 9, 10, 0, 0], 'repeated same-frame overlay pass keeps 02:59:00');

  // 2. Rollback frame: sample 1 = 280001 (-1 ms -> clamps to 00:00:00),
  //    sample 2 = 277001 (177001 ms < 180000 ms -> stays alive with 2999 ms in bank).
  const session = bootScene109At100000();
  const { sandbox, rop2, cells } = makeRoomPollSandbox(session, [280001, 277001]);

  const fired = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  sandbox.paintRoP2RoomTimerHud();
  assert.equal(fired, false, 'backward second sample 277001 keeps expiryElapsed 177001 < 180000');
  assert.deepEqual(
    cells,
    [0, 0, 10, 0, 0, 10, 0, 0],
    'rollback frame paints 00:00:00 from sample 1 (280001) instead of 00:02:99 from sample 2 (277001)',
  );
  assert.equal(getSwitchEvent(session.game, 44), 0, 'event switch 44 stays 0');
  assert.equal(session.wait, null, 'no timeout dialogue dispatched');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'C13 -> F21 not queued');
  assert.equal(session.game.timer2.loaded, true, 'timer stays loaded');
  assert.equal(session.game.timer2.limitMs, 180000, 'timer stays armed');
  assert.equal(session.game.timer2.elapsedMs, 177001, 'signed elapsed matches 277001 - 100000');
  assert.equal(session.snapshot().timer2.remainingMs, 2999, '2999 ms remain on the armed timer');
  assert.equal(rop2.chapterClockSampleAt, 277001, 'chapter clock anchor tracks second sample 277001');

  // 3. Positive control on a fresh SCR_M_109 session: forward samples 280001/280002 expire,
  //    paint one 00:00:00 frame via takeTimerExpiryPaint, and dispatch C13 -> F21.
  const control = bootScene109At100000();
  const { sandbox: ctrlBox, cells: ctrlCells } = makeRoomPollSandbox(control, [280001, 280002]);
  const ctrlFired = ctrlBox.rop2PollRoomTimerAfterInput(control.snapshot());
  ctrlBox.paintRoP2RoomTimerHud();
  assert.equal(ctrlFired, true, 'forward second sample 280002 expires');
  assert.deepEqual(ctrlCells, [0, 0, 10, 0, 0, 10, 0, 0], 'expiring frame paints 00:00:00 once');
  assert.equal(getSwitchEvent(control.game, 44), 1, 'event switch 44 set to 1 on expiry');
  assert.equal(control.game.timer2.loaded, false, 'TimerOff disarmed timer');
  assert.equal(control.game.timer2.limitMs, 0);
  assert.notEqual(control.wait, null, 'C13 -> F21 timeout dialogue entered');
});

test('S02-V01 shipped SCR_M_109: full rop2GameSlice + paintRoP2RoomTimerHud paints 00:00:00 on rollback, updates HUD on next slice, and expires at 280000', () => {
  const session = bootScene109At100000();
  let clockSeq = [];
  let fallbackClock = 280000;
  const readClock = () => (clockSeq.length > 0 ? clockSeq.shift() : fallbackClock);
  const cells = [];

  let hostRef = null;
  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: 100000,
    extraFunctions: ['rop2PollRoomTimerAfterInput', 'paintRoP2RoomTimerHud'],
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: {
        mapId: 109,
        cursor: { x: 120, y: 120, type: 0 },
        camera: { x: 0, y: 0 },
        hover: null,
        view: { showY: 50 },
      },
      rop2WorldNavPublished: '109:120:120:0:0',
      rop2PublishNavCursor: () => {},
      rop2FirstDrawPending: false,
      rop2TimerArt: { width: 99, height: 13 },
      roP2TimerReadout,
      planTimerHud,
      paintRoP2TimerHud,
      isRoP2IdleRoomOwner,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2CollSaveStep: 0,
      rop2RenderOwnedEventPending: false,
    },
  });
  hostRef = h;
  hostRef.sandbox.Date = { now: readClock };
  hostRef.sandbox.renderer = {
    ctx: {
      save() {},
      restore() {},
      drawImage(...args) { cells.push(args[1] / 9); },
    },
  };
  hostRef.sandbox.rop2.playtimePaused = false;
  hostRef.sandbox.rop2.lastClockSampleAt = 100000;
  hostRef.sandbox.rop2.chapterClockSampleAt = 100000;

  // Frame head at 280000 (180000 ms elapsed); Render poll reads 280001 then rolls back to 277001.
  fallbackClock = 277001;
  clockSeq = [280000, 280001, 277001];
  hostRef.sandbox.rop2.frameSampleAt = 280000;
  hostRef.sandbox.rop2GameSlice(180000);
  cells.length = 0;
  hostRef.sandbox.paintRoP2RoomTimerHud();
  assert.deepEqual(cells, [0, 0, 10, 0, 0, 10, 0, 0], 'rollback slice blits 00:00:00 from sample 1');
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.wait, null);
  assert.equal(session.snapshot().timer2.remainingMs, 2999, '2999 ms left after rollback during Render');

  // Next frame 2899 ms later at 279900 (100 ms remaining = 00:00:10), with sample 2 at 279905 (95 ms remaining):
  // HUD blits 00:00:10 from sample 1 while bank holds 95 ms.
  fallbackClock = 279905;
  clockSeq = [279900, 279900, 279905];
  hostRef.sandbox.rop2.frameSampleAt = 279900;
  hostRef.sandbox.rop2GameSlice(2899);
  cells.length = 0;
  hostRef.sandbox.paintRoP2RoomTimerHud();
  assert.deepEqual(cells, [0, 0, 10, 0, 0, 10, 1, 0], 'next slice clears previous frame paint and blits 00:00:10');
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.snapshot().timer2.remainingMs, 95, '95 ms left after second sample 279905');

  // Next frame 99 ms after frame head 279900 (at 279999; 5 ms render precharge consumed -> 1 ms left): still alive!
  fallbackClock = 279999;
  clockSeq = [279999, 279999, 279999];
  hostRef.sandbox.rop2.frameSampleAt = 279999;
  hostRef.sandbox.rop2GameSlice(99);
  assert.equal(getSwitchEvent(session.game, 44), 0);
  assert.equal(session.snapshot().timer2.remainingMs, 1, '1 ms left at 279999');

  // Next 1 ms at 280000 reaches 180000 ms -> expires and dispatches C13 -> F21.
  fallbackClock = 280000;
  clockSeq = [280000, 280000, 280000];
  hostRef.sandbox.rop2.frameSampleAt = 280000;
  hostRef.sandbox.rop2GameSlice(1);
  assert.equal(getSwitchEvent(session.game, 44), 1);
  assert.equal(session.game.timer2.limitMs, 0);
  assert.notEqual(session.wait, null);
});
