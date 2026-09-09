/**
 * S02-V02: Chapter alarm pause preserves a negative elapsed bank from a
 * backward third clock sample (original bug reproduced).
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_drawTimer @0x45108:
 *   0x4576c..0x45788 compares first-sample remaining time against alarm threshold.
 *   On crossing, 0x45798 disarms tickAlarmMinutes, 0x4579c calls GameFrame_TimerPause(1)
 *   (taking a fresh third wall sample before dispatching the alarm chunk), and
 *   0x457b0 calls EventMgr_checkAndDoEvent(-1, eventId).
 * - GameFrame_TimerPause @0x430c0:
 *   0x43100..0x4311c calls MC_knlCurrentTime @0x43104 and stores signed 64-bit
 *   elapsed + now - anchor at [timer+0x20] without flooring at 0.
 * - EventMgr_onConditions @0x3f1c0:
 *   case 9 @0x3f528..0x3f5b0 calls GameFrame_getCurRemainTime @0x43058 and compares
 *   signed remaining time; shipped SCR_M_24 C18 sees 602000 ms, queues no branch,
 *   and leaves the negative elapsed bank intact.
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
import { encodeRunSave, decodeRunSave } from '../src/game/rop2/saves.js';
import { projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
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

function bootScene24At100000() {
  const scene24 = SCENARIO.byScene.get(24);
  const fn0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Bytes = Buffer.from(fn0.hex, 'hex');
  assert.deepEqual(Array.from(fn0Bytes.subarray(121, 126)), [28, 10, 29, 8, 18], 'shipped SCR_M_24 F0@121..125 is [28,10,29,8,18]');
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 24, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 121)?.opcode, 28);
  assert.equal(fn0Ins.find((ins) => ins.offset === 123)?.opcode, 29);

  const session = new RoP2GameSession({
    maps: VM_MAPS,
    sprites: [],
    imageDimensions: IMG_DIMS,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.loadMap(24);
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
  session.setWallClockNow(null);
  assert.equal(session.wait, null, 'SCR_M_24 settled to room exploration');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 600000, '10-minute timer armed');
  assert.equal(session.game.timer2.tickAlarmMinutes, 8, '8-minute warning armed');
  assert.equal(session.game.timer2.tickAlarmEventId, 18, 'warning condition chunk 18');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session._roomTimerRenderPrechargedMs = 0;
  session._chapterMidFrameOffsetMs = 0;
  return session;
}

test('S02-V02 native words: drawTimer alarm @0x4579c -> TimerPause(1) @0x43104 -> onConditions case 9 @0x3f590', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => buf.readUInt32LE(vaOff(buf, va));

  assert.equal(u32(0x4579c), 0xebfff647, '0x4579c: bl GameFrame_TimerPause(1)');
  assert.equal(u32(0x457b0), 0xebffe860, '0x457b0: bl EventMgr_checkAndDoEvent(-1, eventId)');
  assert.equal(u32(0x43104), 0xeb00da98, '0x43104: bl MC_knlCurrentTime (third sample)');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2 (signed elapsed - anchor)');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0 (+ sample3)');
  assert.equal(u32(0x4311c), 0xe1c422f0, '0x4311c: strd r2, r3, [r4, #0x20] (no zero clamp)');
  assert.equal(u32(0x3f590), 0xeb000eb0, '0x3f590: bl GameFrame_getCurRemainTime (case 9 mode 0)');
  assert.equal(u32(0x3f594), 0xe1570001, '0x3f594: cmp r7, r1 (signed high word)');
});

test('S02-V02 shipped SCR_M_24: draw samples 220001/220002 + pause sample 98000 bank -2000 and C18 queues nothing', () => {
  const session = bootScene24At100000();

  // Sample 1: 220001 -> remain 479999 < 480000 (crosses 8-min alarm)
  // Sample 2: 220002 -> expiryElapsed 120002 < 600000 (no expiry)
  // Sample 3: 98000  -> TimerPause(1) delta 98000 - 220001 = -122001 -> elapsed -2000
  const dateReads = [220001, 220002, 98000, 98000];
  let idx = 0;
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
    JSON,
    Promise,
    Error,
    Date: { now: () => dateReads[Math.min(idx++, dateReads.length - 1)] },
    canvas: { width: 240, height: 400, dataset: {} },
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(POLL_DECL, sandbox);

  session.effects.length = 0;
  const polled = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  assert.equal(polled, true, 'alarm threshold crossed on sample 1');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) paused the chapter timer');
  assert.equal(session.game.timer2.tickAlarmMinutes, -1, 'alarm minutes disarmed');
  assert.equal(session.game.timer2.tickAlarmEventId, -1, 'alarm event id disarmed');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'signed negative elapsed bank -2000 preserved');
  assert.equal(session.snapshot().timer2.remainingMs, 602000, 'remaining chapter time is 602000 ms');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect emitted');
  assert.equal(alarmFx.remainMs, 602000, 'alarm effect carries 602000 ms remaining');

  // Shipped SCR_M_24 C18 branches check remain < 3 min (F42) and remain < 8 min (F41);
  // against 602000 ms neither branch matches, so nothing is queued and exploration continues.
  assert.equal(session.wait, null, 'real C18 queued no branch against 602000 ms');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue remains empty');

  // Persist right after pause: saved record carries 602000 ms.
  const savedPaused = decodeRunSave(encodeRunSave(projectRoP2RunRecord(session)));
  assert.equal(savedPaused.timerRemainingMs, 602000, 'save persists 602000 ms remaining');

  // Resume on the next exploration frame via real rop2GameSlice: unpauses at 98050 with -2000 intact,
  // then accrues +50 ms on the following frame at 98100 -> -1950 elapsed (601950 ms remaining).
  let currentNow = 98050;
  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: 98050,
    extraFunctions: ['rop2PollRoomTimerAfterInput'],
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: null,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2CollSaveStep: 0,
      rop2RenderOwnedEventPending: false,
    },
  });
  h.sandbox.Date = { now: () => currentNow };
  h.sandbox.rop2.playtimePaused = false;
  h.sandbox.rop2.frameSampleAt = 98050;
  h.sandbox.rop2GameSlice(50);
  assert.equal(session.game.timer2.paused, false, 'GameFrame_Process unpaused chapter timer');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'unpause frame preserves -2000 bank');

  currentNow = 98100;
  h.sandbox.rop2.frameSampleAt = 98100;
  h.sandbox.rop2GameSlice(50);
  assert.equal(session.game.timer2.elapsedMs, -1950, 'subsequent frame accrues from -2000 to -1950');
  assert.equal(decodeRunSave(encodeRunSave(projectRoP2RunRecord(session))).timerRemainingMs, 601950);
});

test('S02-V02 pollTimer alarmRemainMs preserves signed t.limitMs - t.elapsedMs without zero clamp', () => {
  const session = bootScene24At100000();
  // Sample 1: elapsed 120001 -> remain 479999 < 480000 (fires alarm)
  // Sample 2: +1 -> expiryElapsed 120002 < 600000 (no expiry)
  // Sample 3: +490000 -> TimerPause(1) elapsed 610001 -> signed remain -10001
  const deltas = [1, 490000];
  let idx = 0;
  const fired = session.pollRoomTimer(() => deltas[Math.min(idx++, deltas.length - 1)], 120001);
  assert.equal(fired, 'alarm');
  assert.equal(session.game.timer2.elapsedMs, 610001);
  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.equal(alarmFx?.remainMs, -10001, 'alarmRemainMs is signed limitMs - elapsedMs without Math.max(0, ...)');
});
