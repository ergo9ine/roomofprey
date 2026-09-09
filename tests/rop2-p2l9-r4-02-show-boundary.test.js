/**
 * P2L9-NAT-01 — resumed-frame clock boundaries.
 *
 * GameFrame_ShowNotify @0x43138 calls PlaytimePause(0) @0x43148 (currentTime
 * @0x42fc8) then TimerPause(0) @0x43154 (currentTime @0x430f4).
 * MainFrame_ShowNotify @0x5c078 then calls MyTimer_setTimer. MC_knlSetTimer
 * @0x79bb4 reads currentTime again and stores sample+10 at @0x79bd8.
 * MIDASKernelManager::timerLoop @0x80a6c reads currentTime after that arm;
 * now+10 > deadline at @0x80a98 is strict (gate == arm rejects, gate == arm+1 admits).
 *
 * During minigame loading, resumeGuestForActivity (classes.dex @0x3d224) only
 * requestRender. resumeGuestOnGlThreadIfNeeded runs on the next onDrawFrame
 * @0x3cfac, before NativeBridge.frame @0x3cfb2.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame } from '../src/game/rop2/minigames/index.js';

const src = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const names = new Set(['rop2OnAppShow', 'rop2OnAppHide', 'rop2FrameOwnerOnce', 'rop2Pump', 'rop2ResumeInputFrameDone']);
const found = [];
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) found.push(src.slice(node.start, node.end));
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') walk(value);
  }
}
walk(parse(src, { ecmaVersion: 'latest', sourceType: 'module' }));

function harness(idle = true) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = idle ? null : 'dialogue';
  session.game.playTimeMs = 1000;
  session.playTimePaused = idle;
  session.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 1000, paused: idle };
  let values = [];
  let fallback = 0;
  const reads = [];
  const events = [];
  const ctx = {
    Date: { now() { const sample = values.length ? values.shift() : fallback; reads.push(sample); return sample; } },
    Promise, Math, Number, Boolean,
    gate: { isCurrent: () => true },
    token: 1,
    document: { hidden: false },
    rop2AppHidden: true,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2VisibilityGen: 0,
    rop2HostBoundary: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2Mini: null,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2: {
      session, playtimePaused: idle, gameplayResumeAt: 0, chapterClockSampleAt: 0, menuLoading: null,
    },
    rop2VmFn: (name) => session[name],
    rop2Host: {
      audio: { resume: () => events.push('audio'), suspend: () => {}, handle: () => {} },
      title: { showNotify: () => {}, flushHostFrameTail: () => {} },
    },
    setRoP2FrameSliceMs: () => {},
    getRoP2FrameSliceMs: () => 50,
    hostCtx: {},
    canvas: { dataset: {} },
    renderer: { present: () => events.push('present'), presentation: { invalidate() {} } },
    rop2OptOverlay: null,
    rop2GameSlice: () => { events.push('guest'); return true; },
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    requestAnimationFrame: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(found.join('\n'), ctx);
  return {
    ctx, reads, events,
    setSamples(samples, last = samples.at(-1)) { values = [...samples]; fallback = last; },
  };
}

test('P2L9-NAT-01 idle resume keeps four clock reads and admits gate == arm+1', async () => {
  const h = harness(true);
  h.ctx.rop2OnAppShow();
  h.setSamples([20000, 20003, 20007, 20008]);
  // rop2Pump's argument is the pre-show sample. timerLoop must not use it.
  const admitted = await h.ctx.rop2FrameOwnerOnce(19999);
  // The admitted frame's after-paint re-arm (@0x68b6c/@0x79bb4) reads the clock again.
  assert.deepEqual(h.reads.slice(0, 4), [20000, 20003, 20007, 20008]);
  assert.equal(h.ctx.rop2.gameplayResumeAt, 20000, 'PlaytimePause(0) @0x42fc8');
  assert.equal(h.ctx.rop2.chapterClockSampleAt, 20003, 'TimerPause(0) @0x430f4');
  assert.equal(admitted, true, 'fresh gate 20008 admits (20018 > 20017)');
  assert.equal(h.ctx.rop2FrameLastSample, 20008, 'the admitted frame starts at the fresh gate sample');
  assert.deepEqual(h.events, ['audio', 'guest', 'present']);
});

test('P2L9-NAT-01 idle arm millisecond rejects, including a later call at that same time', async () => {
  const h = harness(true);
  h.ctx.rop2OnAppShow();
  h.setSamples([20000, 20003, 20007, 20007]);
  const first = await h.ctx.rop2FrameOwnerOnce(19999);
  assert.equal(h.ctx.rop2FrameDue, 20017);
  assert.equal(first, false, 'gate == arm does not pass now+10 > deadline');
  h.setSamples([20007], 20007);
  const next = await h.ctx.rop2FrameOwnerOnce(20007);
  assert.equal(next, false, 'a second host call at the arm millisecond is still early');
  assert.deepEqual(h.events, ['audio']);
});

test('P2L9-NAT-01 event resume samples the gate after the arm', async () => {
  const h = harness(false);
  h.ctx.rop2OnAppShow();
  h.setSamples([20000, 20007, 20008]);
  const admitted = await h.ctx.rop2FrameOwnerOnce(19999);
  assert.deepEqual(h.reads.slice(0, 3), [20000, 20007, 20008]);
  assert.equal(admitted, true, 'fresh gate 20008 admits; the pre-show 19999 argument does not');
  assert.equal(h.ctx.rop2FrameLastSample, 20008, 'the admitted frame starts at the fresh gate sample');
  assert.deepEqual(h.events, ['audio', 'guest', 'present']);
});

test('P2L9-NAT-01 minigame-loading show waits for the next host frame', async () => {
  const h = harness(false);
  const ctx = h.ctx;
  ctx.rop2AppHidden = false;
  ctx.rop2.miniMounting = true;
  ctx.rop2.session.wait = 'minigame';
  ctx.rop2FrameBusy = true;
  h.setSamples([], 1000);
  ctx.rop2OnAppHide();
  ctx.rop2OnAppShow();
  assert.deepEqual(Array.from(ctx.rop2.miniLoadInputs, (item) => item.kind), ['hide', 'show']);
  ctx.rop2Mini = { state: createMiniGame(6, { nowMs: 1000, rng: () => 0 }), clockMs: 1000, slices: 0 };
  ctx.rop2.miniMounting = false;
  h.setSamples([], 1050);
  h.events.length = 0;
  for (const input of ctx.rop2.miniLoadInputs) input.exec();
  assert.equal(ctx.rop2FrameDue, 0, 'loading-frame tail does not arm MyTimer');
  assert.equal(ctx.rop2.resumeShowPending, true, 'show stays parked');
  assert.deepEqual(h.events, [], 'audio stays stopped on the loading frame');
  ctx.rop2FrameBusy = false;
  h.setSamples([], 1060);
  const admitted = await ctx.rop2FrameOwnerOnce(1060);
  assert.equal(admitted, false, 'show-frame gate equals the arm and rejects');
  assert.equal(ctx.rop2FrameDue, 1070, 'deadline is the next frame arm plus 10 ms');
  assert.deepEqual(h.events, ['audio']);
});
