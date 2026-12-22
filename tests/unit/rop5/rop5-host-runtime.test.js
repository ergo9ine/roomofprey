/**
 * Pack 5 host runtime on the shared kernel (Wave 1 Step 1B).
 *
 * Real staged assets through `ROP5_PLUGIN` + `createPackRuntime` +
 * `createMockPorts`: surface refusal, the 33 ms deadline loop, page
 * lifecycle, pointer cancel, hidden shell oracles, save-failure reporting,
 * and idempotent teardown.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP5_DESCRIPTOR, ROP5_PLUGIN, bootPack5 } from '../../../src/packs/rop5/index.js';
import { ROP5_PLAY_ENTRY_BLOCK, roP5UnreadCount } from '../../../src/packs/rop5/host/boot.js';
import {
  createRoP5StorageErrorReporter,
  publishRoP5SaveFailure,
} from '../../../src/packs/rop5/host/session.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { createRuntimePorts } from '../../../src/runtime/ports.js';
import { bootRoP5Host, createRoP5HostPorts } from '../../helpers/rop5-host-fixture.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import { installRoP5SaveFixture } from '../../fixtures/rop5-saves/index.mjs';

test('surface refusal: a 0x0 live rect refuses cleanly and releases the shell contract', async () => {
  const { mock, ports } = createRoP5HostPorts({ rect: { width: 0, height: 0 } });
  const runtime = createPackRuntime({
    plugin: ROP5_PLUGIN,
    ports,
    win: mock.win,
    doc: mock.doc,
    options: { now: mock.clock.now, requestFrame: mock.clock.requestFrame, cancelFrame: mock.clock.cancelFrame },
  });
  const handle = await runtime.boot();
  assert.equal(mock.canvas.dataset.rop5State, 'refused');
  assert.match(mock.canvas.dataset.rop5Refusal, /^rop5-surface-size-unknown/);
  assert.equal(mock.getStatuses().includes('회색도시 — 화면 크기를 읽을 수 없습니다.'), true);
  const status = handle.status();
  assert.equal(status.state, 'refused');
  assert.equal(status.refusal, mock.canvas.dataset.rop5Refusal);
  runtime.dispose();
  mock.dispose();
});

test('deadline loop: 33 ms pacing, stall re-anchor, hidden stop, and unpaced resume', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  const originalTick = boot.tick;
  let steps = 0;
  boot.tick = () => {
    steps += 1;
    return originalTick();
  };
  // Wave 2: boot lands in the Logo state (no boot.tick per step); skip it so
  // the pacing assertions measure title ticks again.
  handle.logo()?.skip(true);
  handle.frame();

  mock.clock.flushRaf(1000);
  assert.equal(steps, 1, 'the first rAF initializes the anchor and steps');
  mock.clock.flushRaf(1010);
  assert.equal(steps, 1, 'a sub-period frame does not step');
  mock.clock.flushRaf(1033);
  assert.equal(steps, 2, 'a 33 ms frame steps');
  mock.clock.flushRaf(1066);
  assert.equal(steps, 3, 'the cadence stays phase-locked');
  mock.clock.flushRaf(2000);
  assert.equal(steps, 4, 'a stall re-anchors without catch-up bursts');
  mock.clock.flushRaf(2010);
  assert.equal(steps, 4);

  handle.onHide();
  assert.equal(mock.canvas.dataset.rop5Hidden, '1');
  const hiddenSteps = steps;
  mock.clock.flushRaf(3000);
  assert.equal(steps, hiddenSteps, 'the hidden loop is stopped');

  handle.onShow();
  assert.equal(mock.canvas.dataset.rop5Hidden, '0');
  mock.clock.flushRaf(3000);
  assert.equal(steps, hiddenSteps + 1, 'resume resets the anchor: the next frame is unpaced');
  mock.clock.flushRaf(3010);
  assert.equal(steps, hiddenSteps + 1, 'then the 33 ms gate applies again');
  mock.clock.flushRaf(3033);
  assert.equal(steps, hiddenSteps + 2);

  runtime.dispose();
  mock.dispose();
});

test('deadline loop: 0 ms boot anchor is consumed at boot; resume re-anchors unpaced', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  const originalTick = boot.tick;
  let steps = 0;
  boot.tick = () => {
    steps += 1;
    return originalTick();
  };
  handle.logo()?.skip(true);
  handle.frame();

  // bootSession took the initial step through loop.stepNow() at the 0 ms boot
  // clock, so the first pending rAF must honour the 33 ms deadline instead of
  // re-running the old `lastTs === 0` unpaced branch.
  assert.equal(mock.clock.now(), 0, 'the mock boot clock starts at 0');
  mock.clock.flushRaf(mock.clock.now() + 10);
  assert.equal(steps, 0, 'boot consumed the initial step: +10 ms is sub-period');
  mock.clock.flushRaf(mock.clock.now() + 33);
  assert.equal(steps, 1, '+33 ms from the boot anchor steps exactly once');

  handle.onHide();
  assert.equal(mock.canvas.dataset.rop5Hidden, '1');
  handle.onShow();
  assert.equal(mock.canvas.dataset.rop5Hidden, '0');
  mock.clock.flushRaf(mock.clock.now() + 10);
  assert.equal(steps, 2, 'resume resets the anchor: +10 ms runs unpaced immediately');

  runtime.dispose();
  mock.dispose();
});

test('lifecycle: visible blur is silent, hidden blur suspends once, and a hidden boot probes once', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  let suspends = 0;
  let resumes = 0;
  const originalSuspend = boot.suspend;
  const originalResume = boot.resume;
  boot.suspend = () => { suspends += 1; return originalSuspend(); };
  boot.resume = () => { resumes += 1; return originalResume(); };

  mock.win.dispatch('blur');
  assert.equal(suspends, 0, 'visible blur never suspends Pack 5');
  assert.equal(mock.canvas.dataset.rop5Hidden, undefined);

  mock.setHidden(true);
  assert.equal(suspends, 1);
  assert.equal(mock.canvas.dataset.rop5Hidden, '1');
  mock.doc.dispatch('visibilitychange');
  mock.win.dispatch('pagehide');
  assert.equal(suspends, 1, 'the hidden transition is idempotent');

  mock.setHidden(false);
  assert.equal(resumes, 1);
  assert.equal(mock.canvas.dataset.rop5Hidden, '0');
  mock.win.dispatch('focus');
  assert.equal(resumes, 1, 'a visible focus does not resume twice');

  mock.doc.hidden = true;
  mock.win.dispatch('pageshow');
  assert.equal(resumes, 1, 'a stray pageshow while still hidden never wakes the pack');
  mock.doc.hidden = false;
  runtime.dispose();
  mock.dispose();

  const hiddenBoot = await bootRoP5Host({ hidden: true });
  assert.equal(hiddenBoot.mock.canvas.dataset.rop5Hidden, '1');
  assert.equal(hiddenBoot.handle.boot().status().suspended, true, 'a hidden-tab boot starts suspended');
  hiddenBoot.runtime.dispose();
  hiddenBoot.mock.dispose();
});

test('pointer cancel: releases the last tracked point without stepping; untracked cancels stay silent', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  const queue = () => boot.inputQueue;

  mock.emitPointer('pointerdown', { clientX: 300, clientY: 300 });
  assert.equal(queue().length, 1);
  mock.emitPointer('pointermove', { clientX: 320, clientY: 340, buttons: 1 });
  assert.equal(queue().length, 2);
  const tickBefore = mock.canvas.dataset.rop5Tick;

  mock.emitPointer('pointercancel', { clientX: 999, clientY: 999 });
  assert.equal(queue().length, 3);
  assert.equal(queue()[2].phase, 'cancelled', 'cancel queues a type-2 release');
  assert.equal(mock.canvas.dataset.rop5Tick, tickBefore, 'cancel steps no frame');

  // A fresh tracked contact survives lostpointercapture the same way.
  mock.emitPointer('pointerdown', { clientX: 400, clientY: 400 });
  assert.equal(queue().length, 4);
  mock.emitPointer('lostpointercapture', { clientX: 400, clientY: 400 });
  assert.equal(queue().length, 5);
  assert.equal(queue()[4].phase, 'cancelled');

  // Untracked cancel: after the release the tracking is clear, so silent.
  mock.emitPointer('pointerdown', { clientX: 500, clientY: 500 });
  mock.emitPointer('pointerup', { clientX: 500, clientY: 500 });
  const count = queue().length;
  mock.emitPointer('pointercancel', { clientX: 1, clientY: 1 });
  assert.equal(queue().length, count, 'an untracked cancel adds nothing');

  runtime.dispose();
  mock.dispose();
});

test('hidden shell oracles: the 7 input/state legs return null; the step legs publish held frames', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const fired = handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK);
  assert.equal(fired.status, 'fired');
  handle.onHide();

  assert.equal(handle.tap(480, 320), null);
  assert.equal(handle.key(4), null);
  assert.equal(handle.playTap(480, 320), null);
  assert.equal(handle.playSave(0), null);
  assert.equal(handle.playRestore([0]), null);
  assert.equal(handle.playResume(), null);
  assert.equal(handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK), null);

  const held = handle.frame();
  assert.equal(held.phase, 'scene');
  assert.match(mock.canvas.dataset.rop5Tick, /:held:/, 'the held step publishes without draining input');
  assert.ok(handle.playFrame(1), 'the explicit play step leg stays callable while hidden');

  handle.onShow();
  const live = handle.tap(480, 320);
  assert.ok(live && typeof live.seq === 'number', 'live taps enqueue again after show');

  runtime.dispose();
  mock.dispose();
});

test('save failure: publish + buffered reporter dispatch once, pre-play and after consumption', () => {
  const canvas = { dataset: {} };
  const notices = [];
  publishRoP5SaveFailure(canvas, (message) => notices.push(message), {
    via: 'audit-failure',
    saveType: 0,
    keys: ['roomofprey5.sfa', 'roomofprey5.dg.0'],
    reason: 'quota',
  });
  assert.match(canvas.dataset.rop5PlaySaveFailure, /^audit-failure:0:roomofprey5\.sfa,roomofprey5\.dg\.0:quota$/);
  assert.equal(notices.length, 1);
  assert.match(notices[0], /저장 실패/);

  let play = null;
  const noted = [];
  const reporter = createRoP5StorageErrorReporter({
    isCurrent: () => true,
    canvas,
    notify: (message) => notices.push(message),
    getPlay: () => play,
  });
  reporter.onError({ op: 'put', key: 'roomofprey5.dg.0', reason: 'put:QuotaExceededError' });
  reporter.flushPending();
  assert.equal(noted.length, 0, 'pre-play failures buffer instead of dropping');

  play = { noteSaveFailure: (sf) => noted.push(sf) };
  reporter.flushPending();
  assert.equal(noted.length, 1, 'the buffered failure lands once the loop exists');
  reporter.flushPending();
  assert.equal(noted.length, 1, 'post-consume flush is idempotent');

  reporter.onError({ op: 'get', key: 'roomofprey5.sfa', reason: 'get:Denied' });
  assert.equal(noted.length, 2, 'live failures dispatch immediately');
});

test('dispose: idempotent, aborts the runtime scope, and detaches input listeners', async () => {
  const { runtime, mock, ports, handle } = await bootRoP5Host();
  assert.equal(runtime.scope.signal.aborted, false);
  ports.storage.setItem('k', 'v');
  handle.frame();
  runtime.dispose();
  runtime.dispose();
  assert.equal(runtime.scope.disposed, true);
  assert.equal(runtime.scope.signal.aborted, true);

  const touchBefore = mock.canvas.dataset.rop5Touch;
  mock.emitPointer('pointerdown', { clientX: 10, clientY: 10 });
  assert.equal(mock.canvas.dataset.rop5Touch, touchBefore, 'disposed input bridge no longer enqueues');
  mock.dispose();
});

test('bootPack5: delegates to the runtime, returns the handle, and disposes the runtime once', async () => {
  const { mock, ports } = createRoP5HostPorts();
  const handle = await bootPack5({ ports, win: mock.win, doc: mock.doc });
  // Wave 2: boot lands in State 1 (Logo), not straight on Title.
  assert.equal(mock.canvas.dataset.rop5State, 'logo');
  assert.equal(typeof handle.frame, 'function');
  assert.equal(handle.runtime.descriptor.id, 5);
  handle.dispose();
  handle.dispose();
  assert.equal(handle.runtime.scope.disposed, true);
  mock.dispose();
});

test('browser ports: the pack runtime stamps data-pack="5" before boot', () => {
  const mock = createMockPorts({ descriptor: ROP5_DESCRIPTOR, rect: { width: 960, height: 640 } });
  const runtime = createPackRuntime({
    plugin: ROP5_PLUGIN,
    win: mock.win,
    doc: mock.doc,
    options: { search: '?game=5' },
  });
  assert.equal(mock.doc.documentElement.getAttribute('data-pack'), '5');
  runtime.dispose();
  mock.dispose();
});

test('title Intro: RBB1 answers New Game through the offline menu policy', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  // [P5-G02] Wave 2 flow: Logo -> Title (53) -> RouteMap (43) -> Intro (44);
  // only the RBB1 tap on Form 44 reaches New Game.
  assert.equal(mock.canvas.dataset.rop5Form, 'logo');
  mock.emitPointer('pointerdown', { clientX: 480, clientY: 320 });
  mock.emitPointer('pointerup', { clientX: 480, clientY: 320 });
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, 'logo');
  assert.equal(mock.canvas.dataset.rop5LogoSubstate, '1');
  await Promise.resolve(); // the bridge dedupes identical pointer signatures per microtask
  mock.emitPointer('pointerdown', { clientX: 480, clientY: 320 });
  mock.emitPointer('pointerup', { clientX: 480, clientY: 320 });
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, '53');
  handle.key(13);
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, '43', 'Enter on the pre-title opens the RouteMap');
  const node = handle.router().rowsOf('route').find((r) => r.kind === 'route-node' && r.chapter === 0);
  assert.ok(node, 'EP.1 route node present');
  await Promise.resolve(); // the first node now shares the pre-title tap coordinates
  mock.emitPointer('pointerdown', { clientX: node.rect.x + Math.round(node.rect.w / 2), clientY: node.rect.y + Math.round(node.rect.h / 2) });
  mock.emitPointer('pointerup', { clientX: node.rect.x + Math.round(node.rect.w / 2), clientY: node.rect.y + Math.round(node.rect.h / 2) });
  handle.frame();
  assert.equal(mock.canvas.dataset.rop5Form, '44', 'route node opens Form 44');
  await Promise.resolve(); // the bridge dedupes identical pointer signatures per microtask
  mock.emitPointer('pointerdown', { clientX: 790, clientY: 585 });
  mock.emitPointer('pointerup', { clientX: 790, clientY: 585 });
  handle.frame();
  assert.match(mock.canvas.dataset.rop5NewGame, /^network:0x1e:/, 'RBB1 takes the offline __Proc_NewGame network branch, never the IAP popup');
  assert.equal(typeof handle.play().phaseOf(), 'string', 'the play loop was asked for the New Game handoff');
  runtime.dispose();
  mock.dispose();
});

test('roP5UnreadCount: kind 3 (SET_18) skips -1 sentinel rows; kinds 0..2 and stub sheets count normally', () => {
  const makeSet18Rows = (values, stride = 20) => {
    const bytes = new Uint8Array(values.length * stride);
    const view = new DataView(bytes.buffer);
    values.forEach((value, idx) => view.setInt16(idx * stride, value, true));
    return bytes;
  };
  const gameSwitchOf = (collByKind) => ({
    getSwitchCollData: (kind, idx) => collByKind[kind]?.[idx] ?? 0,
  });

  // Kinds 0..2 count every collData === 1 row: 1 + 2 + 1.
  // Kind 3: sentinel -1 rows (0xffff) with collData === 1 are skipped,
  // valid 0/1/42 rows with collData === 1 count, collData !== 1 is ignored.
  const gameSwitch = gameSwitchOf({
    0: [1, 0],
    1: [1, 1, 2],
    2: [1],
    3: [1, 1, 1, 1, 1, 0],
  });
  const tables = {
    sheets: {
      SET_17: { count: 2 },
      SET_16: { count: 3 },
      SET_19: { count: 1 },
      SET_18: { count: 6, stride: 20, rows: makeSet18Rows([-1, 0, 1, 42, -1, 7]) },
    },
  };
  // 4 from kinds 0..2 + 3 valid kind-3 rows (0, 1, 42); both -1 rows skipped.
  assert.equal(roP5UnreadCount(gameSwitch, tables), 7);

  // A rows view at a non-zero byteOffset must still be read through its own
  // window, not from the start of the underlying buffer.
  const backing = new Uint8Array(4 + 3 * 20);
  const backingView = new DataView(backing.buffer);
  [-1, 5, -1].forEach((value, idx) => backingView.setInt16(4 + idx * 20, value, true));
  const offsetTables = {
    sheets: {
      SET_18: { count: 3, stride: 20, rows: backing.subarray(4, 4 + 3 * 20) },
    },
  };
  const offsetSwitch = gameSwitchOf({ 3: [1, 1, 1] });
  assert.equal(roP5UnreadCount(offsetSwitch, offsetTables), 1, 'offset SET_18 view: only the valid row counts');

  // Stub SET_18 sheets without rows keep the plain collData === 1 behavior
  // and must not throw.
  const stubTables = {
    sheets: {
      SET_17: { count: 1 },
      SET_18: { count: 2 },
    },
  };
  const stubSwitch = gameSwitchOf({ 0: [1], 3: [1, 1] });
  assert.doesNotThrow(() => roP5UnreadCount(stubSwitch, stubTables));
  assert.equal(roP5UnreadCount(stubSwitch, stubTables), 3);
});

async function bootPack5WithSave(fixtureName, opts = {}) {
  const { mock, ports: basePorts } = createRoP5HostPorts(opts);
  const traces = [];
  const ports = createRuntimePorts({
    ...basePorts,
    diag: {
      ...basePorts.diag,
      emitTrace: (ev) => {
        traces.push(ev);
        basePorts.diag.emitTrace?.(ev);
      },
    },
  });
  if (fixtureName) installRoP5SaveFixture(ports.storage, fixtureName);
  const handle = await bootPack5({
    ports,
    win: mock.win,
    doc: mock.doc,
    now: mock.clock.now,
    requestFrame: mock.clock.requestFrame,
    cancelFrame: mock.clock.cancelFrame,
  });
  const stepFrames = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      mock.clock.advance(34);
      handle.frame();
    }
  };
  return { mock, ports, handle, traces, stepFrames };
}

function tapPanel(router, screen, panelName) {
  const row = router.rowsOf(screen).find((r) => r.panel === panelName);
  assert.ok(row, `${panelName} on ${screen}`);
  const x = Math.round(row.rect.x + row.rect.w / 2);
  const y = Math.round(row.rect.y + row.rect.h / 2);
  router.press(x, y);
  router.release(x, y);
}

function openEp1Continue(ctx) {
  ctx.handle.logo().skip(true);
  ctx.stepFrames(1);
  ctx.handle.key(13);
  ctx.stepFrames(2);
  const ep1 = ctx.handle.router().rowsOf('route').find((r) => r.kind === 'route-node' && r.chapter === 0);
  assert.ok(ep1, 'EP.1 node');
  const x = Math.round(ep1.rect.x + ep1.rect.w / 2);
  const y = Math.round(ep1.rect.y + ep1.rect.h / 2);
  ctx.handle.router().press(x, y);
  ctx.handle.router().release(x, y);
  ctx.stepFrames(2);
  ctx.handle.boot().touchPress(790, 585);
  ctx.handle.boot().touchRelease(790, 585);
  ctx.stepFrames(1);
}

test('wave3b host: pos-fallback Continue enters in-game mode 1 and executes saved block (checkpoint_staffroll_72)', async () => {
  const ctx = await bootPack5WithSave('checkpoint_staffroll_72');
  try {
    openEp1Continue(ctx);
    await new Promise((resolve) => setTimeout(resolve, 40));
    ctx.stepFrames(3);
    const st = ctx.handle.playStatus();
    assert.equal(st.world, 'ingame');
    assert.equal(st.block, 72007);
    assert.equal(ctx.handle.play().sessionOf().vmInGameState().mode, 1);
    assert.ok(st.events.includes('126:delay-ms'), 'block 72007 actively executed past map-load mode 3');
  } finally {
    ctx.handle.dispose();
    ctx.mock.dispose();
  }
});

test('wave3b host: RouteMap tick-8 Options syncs persisted OptData immediately and traces canonical UI/option sounds', async () => {
  const ctx = await bootPack5WithSave('options_vib_off');
  try {
    ctx.handle.logo().skip(true);
    ctx.stepFrames(1);
    ctx.handle.key(13);
    ctx.stepFrames(2);
    tapPanel(ctx.handle.router(), 'route', 'OptionBtn');
    ctx.stepFrames(10);
    assert.deepEqual(ctx.handle.router().stackOf().map((f) => f.screen), ['options']);
    const opt = ctx.handle.router().optionStateOf();
    assert.equal(opt.vib, 0);
    assert.deepEqual({ ...opt.vol }, { bg: 0, eff: 0, voice: 0 });
    tapPanel(ctx.handle.router(), 'options', 'SoundBtnA');
    ctx.stepFrames(1);
    tapPanel(ctx.handle.router(), 'options', 'Sound_Line1_RBtn');
    ctx.stepFrames(1);
    const reqs = ctx.traces.filter((t) => t.kind === 'cflUiReq').map((t) => t.req);
    assert.ok(reqs.some((r) => Array.isArray(r) && r[0] === 'ui_sound' && r[1] === 98));
    assert.ok(reqs.some((r) => Array.isArray(r) && r[0] === 'option_sound' && r[1] === 0 && r[2] === 106));
  } finally {
    ctx.handle.dispose();
    ctx.mock.dispose();
  }
});

test('wave3b host: RouteMap wires live collection/extra badges, completion, currencies, and Extra unread', async () => {
  const ctx = await bootPack5WithSave('routemap_keys99plus');
  try {
    ctx.handle.logo().skip(true);
    ctx.stepFrames(1);
    ctx.handle.key(13);
    ctx.stepFrames(2);
    const rs = ctx.handle.router().routeStateOf('route');
    const ep1 = ctx.handle.router().rowsOf('route').find((r) => r.kind === 'route-node' && r.chapter === 0);
    assert.equal(ep1.completion, 57);
    assert.equal(ep1.existDg, false);
    assert.deepEqual(rs.currencies, { film: 9, maxFilm: 9, token: 105, cash: 105 });
    assert.equal(rs.extraCount, 64);
    assert.equal(rs.collectionCount, 186);
  } finally {
    ctx.handle.dispose();
    ctx.mock.dispose();
  }
});

test('wave3b host: Continue into 0-wait live field transitions dataset to play/1 and compact viewport selects Form 54', async () => {
  const ctx = await bootPack5WithSave('checkpoint_map27_minigames');
  try {
    openEp1Continue(ctx);
    await new Promise((resolve) => setTimeout(resolve, 40));
    ctx.stepFrames(5);
    assert.equal(ctx.handle.playStatus().phase, 'done');
    assert.equal(ctx.mock.canvas.dataset.rop5State, 'play');
    assert.equal(ctx.mock.canvas.dataset.rop5Form, '1');
    assert.equal(ctx.handle.gameManager().state, 'play');
  } finally {
    ctx.handle.dispose();
    ctx.mock.dispose();
  }

  const compact = await bootPack5WithSave(null, { rect: { width: 800, height: 480 } });
  try {
    compact.handle.logo().skip(true);
    compact.stepFrames(1);
    assert.equal(compact.mock.canvas.dataset.rop5Form, '54');
    assert.equal(compact.handle.boot().formIdOf(), 54);
  } finally {
    compact.handle.dispose();
    compact.mock.dispose();
  }
});
