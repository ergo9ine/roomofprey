/** S18-R4-08: App hide/show lifecycle clock transition samples and frame deadline.
 *
 *  Native:
 *  - GameFrame_HideNotify @0x43158:
 *      0x4315c bl SM_StopSound @0x714f4 (audio suspend runs FIRST)
 *      0x43164 bl GameFrame_PlaytimePause(1) @0x42f98 (samples time, banks playtime)
 *      0x43170 b  GameFrame_TimerPause(1) @0x430c0 (samples time, banks chapter timer)
 *  - GameFrame_ShowNotify @0x43138:
 *      0x43140 bl SM_PlayBg(1) @0x71618 (audio resume runs FIRST)
 *      0x43148 bl GameFrame_PlaytimePause(0) @0x42f98 (samples time, anchors playtime)
 *      0x43154 b  GameFrame_TimerPause(0) @0x430c0 (samples time, anchors chapter timer)
 *  - MainFrame_ShowNotify @0x5c048:
 *      0x5c074 ldr pc, [r3] (element ShowNotify)
 *      0x5c078 bl MyTimer_setTimer(10) @0x68c04 (samples MC_knlSetTimer currentTime @0x79bb4)
 *      Deadline is armSample + 10 ms, not the early entry show sample.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { KEY } from '../src/game/rop2/minigames/index.js';
import { APP_SRC } from './helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';
import { makeHost, flush } from './helpers/rop2-s13-r2-host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
    const base = phoff + i * phentsize;
    if (buf.readUInt32LE(base) !== 1) continue;
    const pOffset = buf.readUInt32LE(base + 4);
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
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

test('S18-R4-08 native instructions: HideNotify/ShowNotify call order and MyTimer_setTimer arming', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // GameFrame_HideNotify @0x43158
  assert.equal(branchTarget(buf, 0x4315c), 0x714f4, 'bl SM_StopSound @0x4315c is first');
  assert.equal(branchTarget(buf, 0x43164), 0x42f98, 'bl GameFrame_PlaytimePause(1) @0x43164 is second');
  assert.equal(branchTarget(buf, 0x43170), 0x430c0, 'b GameFrame_TimerPause(1) @0x43170 is third');

  // GameFrame_ShowNotify @0x43138
  assert.equal(branchTarget(buf, 0x43140), 0x71618, 'bl SM_PlayBg(1) @0x43140 is first');
  assert.equal(branchTarget(buf, 0x43148), 0x42f98, 'bl GameFrame_PlaytimePause(0) @0x43148 is second');
  assert.equal(branchTarget(buf, 0x43154), 0x430c0, 'b GameFrame_TimerPause(0) @0x43154 is third');

  // MainFrame_ShowNotify @0x5c048
  assert.equal(branchTarget(buf, 0x5c078), 0x68c04, 'bl MyTimer_setTimer @0x5c078 after element ShowNotify');
});

test('S18-R4-08 host production route: audio suspend/resume precedence and independent deadline arm', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const events = [];
  const hideSamples = [10020, 10021];
  let hideIdx = 0;
  const showSamples = [20020, 20021, 20022, 20022];
  let showIdx = 0;

  let phase = 'hide';
  const mockDate = {
    now: () => {
      if (phase === 'show') {
        const val = showSamples[showIdx++] ?? 20022;
        events.push(`now:show:${val}`);
        return val;
      }
      const val = hideSamples[hideIdx++] ?? 10021;
      events.push(`now:hide:${val}`);
      return val;
    },
  };

  const h = createRealRoP2HostContext({ src: APP_SRC, session });
  Object.assign(h.sandbox.rop2, {
    gameplayResumeAt: 6000,
    lastClockSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 8900,
    playtimePaused: false,
    appHidden: false,
    collSaveBusy: false,
  });
  h.sandbox.rop2EventHiddenAt = null;
  h.sandbox.rop2AppHidden = false;
  h.sandbox.rop2Host.audio = {
    handle: () => {},
    suspend: () => { events.push('audio:suspend'); },
    resume: () => { events.push('audio:resume'); },
  };
  h.sandbox.Date = mockDate;

  // 1. Perform App Hide
  h.sandbox.rop2OnAppHide();

  // Audio suspend must run before the pause clock samples
  assert.equal(events[0], 'audio:suspend', 'audio suspend must precede pause clock sampling');
  // Playtime folded at sample 10020 (10020 - 6000 = 4020 ms)
  assert.equal(session.game.playTimeMs, 4020, 'playtime folded at first post-audio pause sample (4020 ms)');
  // Chapter timer folded at sample 10021 (10021 - 8900 = 1121 ms)
  assert.equal(session.game.timer2.elapsedMs, 1121, 'chapter timer folded at second pause sample (1121 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');

  // 2. Perform App Show. Native parity P2L9-NAT-01: ShowNotify runs in the
  // first resumed host frame, so the park must be drained there.
  phase = 'show';
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(20020);

  // Audio resume must run before the resume clock samples
  const showResumeIndex = events.indexOf('audio:resume');
  assert.ok(showResumeIndex >= 0, 'audio resume must be recorded');
  const showNow20020Index = events.indexOf('now:show:20020');
  assert.ok(showResumeIndex < showNow20020Index, 'audio resume must precede playtime resume sample');

  // Resumed anchors:
  assert.equal(h.sandbox.rop2.gameplayResumeAt, 20020, 'playtime resumed at independent sample 20020');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20021, 'chapter timer resumed at independent sample 20021');

  // Deadline armed by MyTimer_setTimer at armNow (20022): 20022 + 10 = 20032
  // (At base, rop2FrameDue was anchored to the early entry showAt 20000 + 10 = 20010).
  assert.equal(h.sandbox.rop2FrameDue, 20032, 'frame deadline armed by MyTimer_setTimer arm sample (20022 + 10 = 20032)');
});

test('S18-R4-08 host production route: installed-minigame show excludes synchronous audio restart cost from playtime', async () => {
  // Native: MiniGame_SetElementFunc @0x67d40 installs GameFrame_ShowNotify
  // @0x43138, where SM_PlayBg(1) @0x43140 returns before PlaytimePause(0)
  // @0x43148 samples its resume anchor (@0x42fc8-@0x42fcc). Show begins at
  // 200000, the audio restart consumes 20 ms, the first callback lands at
  // 200050: native playtime accrues 30 ms from anchor 200020, not 50 ms.
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let miniAdvanceSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.method && node.key?.name === 'minigameAdvanceClock'
      && APP_SRC.slice(node.start, node.end).includes('rop2VmFn')) {
      miniAdvanceSrc = APP_SRC.slice(node.start, node.end);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(miniAdvanceSrc, 'production minigameAdvanceClock adapter is extractable');

  const h = await makeHost(7);
  h.sandbox.rop2Session.minigameAdvanceClock = new Function('scope', `with (scope) { return ({${miniAdvanceSrc}}).minigameAdvanceClock; }`)(h.sandbox);
  h.setNow(100000);
  await h.mount();
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  h.setNow(100050);
  h.sandbox.rop2OnAppHide();
  const before = h.session.game.playTimeMs;
  h.setNow(200000);
  h.sandbox.rop2Host.audio.resume = () => h.advanceNow(20);
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: SM_PlayBg(1) -> PlaytimePause(0) run in the
  // first resumed host frame, not in the visibility handler.
  await h.sandbox.rop2FrameOwnerOnce(200000);
  assert.equal(h.sandbox.rop2.gameplayResumeAt, 200020, 'resume anchor is sampled after the audio restart returns');
  h.setNow(200050);
  h.sandbox.rop2Pump();
  await flush();
  assert.equal(h.session.game.playTimeMs - before, 30, 'first resumed callback charges 200050 - 200020, excluding the audio restart cost');
});
