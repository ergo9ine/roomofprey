/** S02-R4-01 — Chapter warning pauses accrue through a fresh pause-time clock sample
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_drawTimer @0x45108:
 *     0x4511c bl GameFrame_getCurRemainTime (@0x43058): samples MC_knlCurrentTime @0x43094 (sample 1)
 *     0x45800 bl MC_knlCurrentTime: second sample for expiry compare @0x457c0 (sample 2)
 *     0x4574c..0x45788: strict remaining < warningMinutes * 60000 check
 *     0x4579c bl GameFrame_TimerPause(1) (@0x430c0): pause timer before event dispatch
 *     0x457b0 bl EventMgr_checkAndDoEvent(-1, eventId): dispatch warning event
 *   - GameFrame_TimerPause @0x430c0:
 *     Running-to-paused path (@0x43100..0x4311c) samples MC_knlCurrentTime @0x43104 (sample 3)
 *     and stores elapsed + now - start at 0x4311c.
 *     This freezes the timer with elapsed accrued up to the actual pause sample.
 *     Expiry compare at 0x457c0 uses the independent earlier snapshot (sample 2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function vaOff(va) {
  const phoff = BIN.readUInt32LE(0x1c);
  const phentsize = BIN.readUInt16LE(0x2a);
  const phnum = BIN.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (BIN.readUInt32LE(p) === 1) {
      const off = BIN.readUInt32LE(p + 4);
      const vaddr = BIN.readUInt32LE(p + 8);
      const filesz = BIN.readUInt32LE(p + 16);
      if (va >= vaddr && va < vaddr + filesz) return off + (va - vaddr);
    }
  }
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(va));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const FN_NAMES = ['rop2PollRoomTimerAfterInput'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

test('S02-R4-01 ELF words: GameFrame_drawTimer alarm path calls TimerPause(1) which samples MC_knlCurrentTime @0x43104', () => {
  // GameFrame_drawTimer @0x45108
  assert.equal(u32(0x4511c), 0xebfff7cd, 'bl GameFrame_getCurRemainTime @0x4511c');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 @0x45788 (strict remain < alarmMs)');
  assert.equal(u32(0x4579c), 0xebfff647, 'bl GameFrame_TimerPause @0x4579c on alarm');
  assert.equal(u32(0x457b0), 0xebffe860, 'bl EventMgr_checkAndDoEvent @0x457b0 on alarm');
  assert.equal(u32(0x45800), 0xeb00d0d9, 'bl MC_knlCurrentTime @0x45800 for expiry re-sample');

  // GameFrame_TimerPause @0x430c0: running-to-paused path samples MC_knlCurrentTime @0x43104 and stores elapsed
  assert.equal(u32(0x43104), 0xeb00da98, 'bl MC_knlCurrentTime @0x43104 in TimerPause(1)');
  assert.equal(u32(0x4311c), 0xe1c422f0, 'strd r2, r3, [r4, #0x20] @0x4311c (store elapsed + now - start)');
});

function settle(session, pick = 1) {
  for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
    if (session.wait === 'dialogue') {
      while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
      session.requestDialogueAdvance(() => true);
    } else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(pick);
    else if (session.wait === 'delay') session.cutDelay();
    session.tick(50);
  }
}

test('S02-R4-01 shipped SCR_M_126: chapter warning freezes at pause sample (elapsed 120003, remaining 59997)', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  settle(session);

  // SCR_M_126 function 0: opcode 28 [3] (3 min = 180000 ms), opcode 29 [1, 5] (1 min warning, chunk 5)
  assert.equal(session.game.timer2.limitMs, 180000);
  assert.equal(session.game.timer2.tickAlarmMinutes, 1);
  assert.equal(session.game.timer2.tickAlarmEventId, 5);

  session.game.timer2.elapsedMs = 0;

  // Simulate entry at 121001 (delta 120001 since start 1000 -> remain 59999 < 60000)
  // clock provider: first read at expiry compare (121002 - 121001 = 1 ms extra)
  //                 second read at pause time (121003 - 121001 = 2 ms extra)
  let n = 0;
  const deltas = [1, 2];
  const clock = () => deltas[Math.min(n++, deltas.length - 1)];

  const fired = session.pollRoomTimer(clock, 120001);
  assert.equal(fired, 'alarm', 'warning alarm fired');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) paused the timer');
  assert.equal(session.game.timer2.tickAlarmMinutes, -1, 'alarm disarmed');
  assert.equal(session.game.timer2.tickAlarmEventId, -1, 'event disarmed');
  assert.equal(session.game.timer2.elapsedMs, 120003, 'elapsed accrued through pause-time sample 121003 (120001 + 2)');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 59997, 'remaining frozen at 59997 ms');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect produced');
  assert.equal(alarmFx.remainMs, 59997, 'effect carries post-pause remaining 59997 ms');
  assert.equal(session.effects.some((e) => e.type === 'timerExpiry'), false, 'expiry did not fire (tested sample 2: 120002 < 180000)');
});

test('S02-R4-01 production host rop2PollRoomTimerAfterInput with shipped SCR_M_24: freezes at pause-time sample 121003', () => {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(24);
  settle(session);

  assert.equal(session.wait, null, 'scene 24 settled to room idle');
  assert.equal(session.game.timer2.limitMs, 600000, '10 minute timer armed');
  assert.equal(session.game.timer2.tickAlarmMinutes, 8, '8 minute warning armed');
  assert.equal(session.game.timer2.tickAlarmEventId, 18, 'warning condition chunk 18');

  // Set up host harness
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 1000,
    chapterClockSampleAt: 1000,
  };

  let dateNowCalls = 0;
  // Date.now reads:
  // 1: wallAt at entry = 121001 (renderDeltaMs = 121001 - 1000 = 120001 -> remain = 479999 < 480000)
  // 2: expiry clock sample = 121002 (expiryElapsedMs = 120001 + 1 = 120002)
  // 3: pause clock sample = 121003 (t.elapsedMs = 120001 + 2 = 120003)
  const dateReads = [121001, 121002, 121003, 121003, 121003];
  const customDate = {
    now: () => dateReads[Math.min(dateNowCalls++, dateReads.length - 1)],
  };

  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date: customDate,
    canvas,
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2PollRoomTimerAfterInput'), sandbox);

  session.effects.length = 0;
  const polled = sandbox.rop2PollRoomTimerAfterInput(session.snapshot());
  assert.equal(polled, true, 'pollRoomTimer fired');
  assert.equal(session.game.timer2.paused, true, 'timer is paused');
  assert.equal(session.game.timer2.elapsedMs, 120003, 'elapsed accrued through pause sample 121003');
  assert.equal(session.snapshot().timer2.remainingMs, 479997, 'remaining frozen at 479997 ms');
  assert.equal(rop2.chapterClockSampleAt, 0, 'host dropped chapterClockSampleAt when paused to avoid charging twice');

  const alarmFx = session.effects.find((e) => e.type === 'timerAlarm');
  assert.ok(alarmFx, 'timerAlarm effect produced');
  assert.equal(alarmFx.remainMs, 479997, 'alarm effect carries post-pause remaining 479997 ms');
  assert.notEqual(session.wait, null, 'function 41 started');
});
