/** S02-R5-02: Opening the notebook preserves signed backward wall-clock deltas in chapter and playtime banks.
 *
 * Native rules in libroomofprey2.arm32:
 *  - GameFrame_KeyProc @0x44d3c:
 *      CLR (-16) and shortcut keys '7' (0x37) / '9' (0x39) enter 0x44ec4,
 *      calling GameFrame_TimerPause(1) at 0x44ec8 and GameFrame_PlaytimePause(1)
 *      at 0x44ed0 before opening GameMenu.
 *  - GameFrame_TimerPause @0x430c0:
 *      0x43100..0x4311c samples MC_knlCurrentTime (@0x43104) and stores signed
 *      64-bit elapsed + now - anchor into [timer+0x20] without a zero floor.
 *  - GameFrame_PlaytimePause @0x42f98:
 *      0x42fd4..0x42ff8 samples MC_knlCurrentTime (@0x42fd4) and stores signed
 *      64-bit _lPlayTime + now - anchor without a zero floor.
 *  - libmidas_bridge.so ftime @0x1bc06c -> system_clock::now @0x326534 -> CLOCK_REALTIME.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { encodeRunSave, decodeRunSave } from '../src/game/rop2/saves.js';
import { projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  createRoP2KeyLatch,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  ROP2_GF_DEFERRED_KEYS,
  ROP2_NOKEY,
} from '../src/ui/rop2/keylatch.js';
import { rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'))
  && fs.existsSync(path.join(ASSETS, 'manifest.json'));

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
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function bootShippedScene24Idle() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const manifest = loadManifest(manifestJson, 'assets2/');
  const imageDimensions = new Map();
  for (const room of scenario.byRoom.values()) {
    const rec = manifest.recordByName.get(backgroundName(room.imageId));
    const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
    if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
  }
  const scene24 = scenario.byScene.get(24);
  const fn0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0.hex, { mapId: 24, chunkId: 0 });
  const timerIns = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(timerIns?.opcode, 28, 'shipped SCR_M_24 F0@121 starts chapter timer via opcode 28');
  assert.deepEqual(Array.from(timerIns?.operands ?? []), [10]);

  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s,
    id: s.sceneId,
    conditions: s.conditions,
    functions: s.functions,
    strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 24 drained to room exploration');
  assert.equal(session.game.timer2.limitMs, 600000, 'ten-minute chapter timer armed');
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  session.game.playTimeMs = 10000;
  session.playTimePaused = false;
  session.game.titleBannerStep = -1;
  return session;
}

function buildModalKeyHarness(session, readWall) {
  const keyLatch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch, onClearTouchPoint: () => {} });
  const canvas = { dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100000,
    lastClockSampleAt: 100000,
  };
  const scope = {
    rop2,
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2KeyLatch: keyLatch,
    ROP2_NOKEY,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_GF_DEFERRED_KEYS,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2KeyIntent,
    rop2WorldCameraState: () => 0,
    rop2TakeTouchPoint: () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing VM method ${name}`);
      return fn;
    },
    rop2MenuArt: { banks: {}, font: {} },
    rop2DrawBackOpen: () => {},
    rop2MenuLastResolvedCell: null,
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2IdleCursorStep: () => 'move',
    rop2IdlePressOk: async () => 'ok',
    rop2IdleCursorReset: () => 'reset',
    rop2OpenQuickMenu: () => 'qm',
    rop2WorldQuikSave: () => 'quicksave',
    rop2IdleSituEvent: async () => 'situ',
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    Date: { now: readWall },
  };
  const code = `
    ${extractFunction(APP_SRC, 'rop2GameFrameOwnsKeys')}
    ${extractFunction(APP_SRC, 'openRoP2NativeMenu')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    ${extractFunction(APP_SRC, 'rop2GameFrameKeyArm')}
    ${extractFunction(APP_SRC, 'rop2GameFrameKeyProcFrame')}
    return { rop2GameFrameKeyProcFrame, openRoP2NativeMenu, openRoP2ShortMenu };
  `;
  const fns = new Function(...Object.keys(scope), code)(...Object.values(scope));
  return {
    rop2,
    menu,
    keyLatch,
    canvas,
    ...fns,
    pressKeyAndStep: async (nativeCode) => {
      rop2GameFrameKeyPressed(keyLatch, nativeCode, 100000);
      const verdict = fns.rop2GameFrameKeyProcFrame(session.snapshot());
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
      return verdict;
    },
  };
}

test('S02-R5-02 ELF words: KeyProc CLR/7/9 calls TimerPause(1) + PlaytimePause(1) with signed 64-bit subtraction', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
  assert.equal(u32(0x44ec4), 0xe3a00001, '0x44ec4: mov r0, #1');
  assert.equal(branchTarget(BIN, 0x44ec8), 0x430c0, '0x44ec8: bl GameFrame_TimerPause');
  assert.equal(u32(0x44ecc), 0xe3a00001, '0x44ecc: mov r0, #1');
  assert.equal(branchTarget(BIN, 0x44ed0), 0x42f98, '0x44ed0: bl GameFrame_PlaytimePause');

  assert.equal(branchTarget(BIN, 0x43104), 0x79b6c, '0x43104: TimerPause -> MC_knlCurrentTime');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0');

  assert.equal(branchTarget(BIN, 0x42fd4), 0x79b6c, '0x42fd4: PlaytimePause -> MC_knlCurrentTime');
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
});

test('S02-R5-02 shipped SCR_M_24 CLR notebook open banks signed backward deltas (-2000 chapter / 602000 remain, 8010 playtime) and persists on save', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const session = bootShippedScene24Idle();
  const samples = [98000, 98010];
  let idx = 0;
  const h = buildModalKeyHarness(session, () => samples[Math.min(idx++, samples.length - 1)]);

  await h.pressKeyAndStep(-16); // CLR -> openRoP2NativeMenu

  assert.equal(h.menu.isOpen(), true, 'notebook opened');
  assert.equal(session.game.timer2.paused, true, 'chapter timer paused');
  assert.equal(session.game.timer2.elapsedMs, -2000, 'TimerPause(1) banks 98000 - 100000 = -2000 ms');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 602000, 'remaining chapter time is 602000 ms');
  assert.equal(session.game.playTimeMs, 8010, 'PlaytimePause(1) banks 10000 + (98010 - 100000) = 8010 ms');
  assert.equal(session.playTimePaused, true);
  assert.equal(h.rop2.playtimePaused, true);

  // Save state reflects the signed banks (chapter remainder 602000 ms, playtime 8010 ms)
  const rawSave = encodeRunSave(projectRoP2RunRecord(session));
  const decoded = decodeRunSave(rawSave);
  assert.equal(decoded.playTimeMs, 8010, 'persisted playTimeMs retains 8010 ms');
  assert.equal(decoded.timerRemainingMs, 602000, 'persisted chapter remainder is 602000 ms');
});

test('S02-R5-02 shipped SCR_M_24 shortcut keys 7 and 9 bank independent signed backward deltas', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  for (const keyCode of [0x37, 0x39]) {
    const session = bootShippedScene24Idle();
    const samples = [98000, 98010];
    let idx = 0;
    const h = buildModalKeyHarness(session, () => samples[Math.min(idx++, samples.length - 1)]);

    await h.pressKeyAndStep(keyCode);

    assert.equal(h.menu.isOpen(), true, `shortcut 0x${keyCode.toString(16)} opened menu`);
    assert.equal(session.game.timer2.paused, true);
    assert.equal(session.game.timer2.elapsedMs, -2000, `key 0x${keyCode.toString(16)}: chapter elapsed -2000 ms`);
    assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 602000);
    assert.equal(session.game.playTimeMs, 8010, `key 0x${keyCode.toString(16)}: playtime 8010 ms`);
    assert.equal(session.playTimePaused, true);
  }
});
