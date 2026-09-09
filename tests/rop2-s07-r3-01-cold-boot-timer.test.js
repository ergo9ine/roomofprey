/** Pack-2 S07-01 (Round 3): Cold boot arms the first rating-screen frame for
 *  10 ms (MyTimer_setTimer), then 50 ms for subsequent menu frames.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *  - onStartApp @0x2e68c: calls GameInfo_Initialize @0x2e6f4 (-> 0x38110),
 *    then tail-calls MyTimer_setTimer @0x2e700 (-> 0x68c04).
 *  - MyTimer_setTimer @0x68c04: defines timerCB (@0x68c2c CUSTOM_knlDefTimer),
 *    requests initial delay r2 = 10 ms (@0x68c34 mov r2,#0xa; @0x68c44
 *    CUSTOM_extSetTimer), and only afterwards tail-calls
 *    MyTimer_setFrameRateMenu @0x68c50 (-> 0x68b4c, 20 fps = 50 ms period).
 *  - MIDASKernelManager::timerLoop @0x80a48 (@0x80a98..0x80aa4): admits a
 *    scheduled callback when unsigned now + 10 > deadline.
 *  - timerCB @0x68c60 -> MyTimer_setTimerAfterPaint @0x68b64: re-arms each
 *    subsequent callback with max(10, period - (after - frameStart)).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import {
  getRoP2FrameSliceMs,
  installRoP2MenuFrameRate,
  setRoP2FrameSliceMs,
  setRoP2NetworkCadence,
} from '../src/game/rop2/cadence.js';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function sliceColdBootHost(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const fns = new Map();
  let bootBlock = null;

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name) {
      fns.set(node.id.name, src.slice(node.start, node.end));
    }
    if (node.type === 'BlockStatement' && Array.isArray(node.body)) {
      const hasPump = node.body.some(
        (s) => s.type === 'FunctionDeclaration' && s.id?.name === 'rop2Pump',
      );
      if (hasPump) bootBlock = node;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);

  for (const req of ['rop2GameSlice', 'rop2PaintFrame', 'rop2FrameOwnerOnce', 'rop2Pump']) {
    assert.ok(fns.has(req), `src/app.js must define ${req}`);
  }
  assert.ok(bootBlock, 'located pack-2 boot block in src/app.js');

  const startStmt = bootBlock.body.find(
    (s) => s.type === 'ExpressionStatement'
      && s.expression?.type === 'CallExpression'
      && s.expression.callee?.name === 'installRoP2MenuFrameRate',
  );
  const endStmt = bootBlock.body.find(
    (s) => s.type === 'ExpressionStatement'
      && s.expression?.type === 'CallExpression'
      && s.expression.callee?.name === 'requestAnimationFrame'
      && s.expression.arguments?.[0]?.name === 'rop2Pump',
  );
  assert.ok(startStmt && endStmt && endStmt.end > startStmt.start, 'located cold-boot startup sequence');

  return {
    functions: [
      fns.get('rop2GameSlice'),
      fns.get('rop2PaintFrame'),
      fns.get('rop2FrameOwnerOnce'),
      fns.get('rop2Pump'),
    ].join('\n\n'),
    coldMountCode: src.slice(startStmt.start, endStmt.end),
  };
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 16; i += 1) await Promise.resolve();
};

function makeColdBootHarness({ runMountSequence = true } = {}) {
  setRoP2FrameSliceMs(52);
  setRoP2NetworkCadence(false);

  let clock = 1000;
  let rafScheduled = 0;
  let titlePaints = 0;
  const dataset = {};
  const session = {
    gameFrameCount: 0,
    wait: null,
    effects: [],
    funcQueue: [],
    snapshot: () => ({ wait: null, queue: [], error: null, mapId: 0 }),
    stepMainFrame() {
      this.gameFrameCount = (this.gameFrameCount + 1) % 1002;
      return this.gameFrameCount;
    },
  };

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    gameplayCadence: () => getRoP2FrameSliceMs(),
    now: () => clock,
    assets: () => ({}),
    session: {
      get gameFrameCount() { return session.gameFrameCount; },
      mainFrameCount: () => session.gameFrameCount,
      resetMainFrame: () => { session.gameFrameCount = 0; },
    },
  });
  const origPaint = title.paint.bind(title);
  const wrappedTitle = {
    ...title,
    paint(opts) {
      if (opts?.scheduled === true) titlePaints += 1;
      return origPaint(opts);
    },
  };

  const { functions, coldMountCode } = sliceColdBootHost(appSrc);
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Date: { now: () => clock },
    Math,
    Number,
    Promise,
    Array,
    String,
    canvas: { dataset },
    requestAnimationFrame: () => { rafScheduled += 1; },
    ensureRoP2HostArt: () => Promise.resolve({}),
    bindPackHostInput: () => ({ flush() {} }),
    rop2Gesture: {},
    rop2InputLive: () => true,
    eventLogicalPoint: () => null,
    rop2HostBoundary: null,
    rop2AppHidden: false,
    rop2GameStarted: false,
    rop2Boot: { session },
    rop2: {
      session,
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
    },
    rop2VmFn: (name) => session[name],
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2OptOverlay: null,
    ROP2_DRAW_BACK: { frame: 0, lineFrm: 0, sweepY: 0 },
    rop2DrawBackStep: () => {},
    installRoP2MenuFrameRate,
    getRoP2FrameSliceMs,
    rop2Host: {
      title: wrappedTitle,
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      audio: { handle: () => [] },
    },
    rop2CollectionHub: { status: () => ({ mounted: false, artPending: false }), tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    paintRoP2Overlays: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };

  const api = new Function(
    'scope',
    `with (scope) {\n${functions}\nfunction runColdMount() {\n${coldMountCode}\n}\nreturn { runColdMount, rop2Pump };\n}`,
  )(scope);

  if (runMountSequence) {
    api.runColdMount();
  } else {
    installRoP2MenuFrameRate();
    wrappedTitle.mount({ splash: true });
  }

  return {
    scope,
    title: wrappedTitle,
    session,
    get rafScheduled() { return rafScheduled; },
    get titlePaints() { return titlePaints; },
    async pumpAt(t) {
      clock = t;
      api.rop2Pump();
      await flushMicrotasks();
    },
  };
}

test('S07-01: native ELF words pin onStartApp -> MyTimer_setTimer(10 ms) -> MyTimer_setFrameRateMenu(50 ms)', () => {
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url);
  if (!fs.existsSync(binUrl)) return;
  const bin = fs.readFileSync(binUrl);
  const u32 = (va) => bin.readUInt32LE(va);
  // onStartApp @0x2e6f4 bl GameInfo_Initialize (0x38110); @0x2e700 b MyTimer_setTimer (0x68c04)
  assert.equal(u32(0x2e6f4), 0xeb002685, 'onStartApp @0x2e6f4 calls GameInfo_Initialize');
  assert.equal(u32(0x2e700), 0xea00e93f, 'onStartApp @0x2e700 tail-calls MyTimer_setTimer');
  // MyTimer_setTimer @0x68c34 mov r2, #10; @0x68c44 bl CUSTOM_extSetTimer; @0x68c50 b MyTimer_setFrameRateMenu
  assert.equal(u32(0x68c34), 0xe3a0200a, 'MyTimer_setTimer @0x68c34 sets initial delay r2 = 10 ms');
  assert.equal(u32(0x68c44), 0xebfeeabe, 'MyTimer_setTimer @0x68c44 calls CUSTOM_extSetTimer');
  assert.equal(u32(0x68c50), 0xeaffffbd, 'MyTimer_setTimer @0x68c50 tail-calls MyTimer_setFrameRateMenu (20 fps = 50 ms)');
});

test('S07-01: cold-boot mount arms rop2FrameDue at +10 ms while retaining the 50 ms menu period for subsequent frames', async () => {
  const h = makeColdBootHarness({ runMountSequence: true });
  assert.equal(h.rafScheduled, 1, 'cold-boot mount schedules rop2Pump');
  assert.equal(getRoP2FrameSliceMs(), 50, 'MyTimer_setFrameRateMenu installs 50 ms period');
  assert.equal(h.title.status().phase, 'gameinfo', 'GameInfo_Initialize mounted splash phase');
  assert.equal(h.title.status().splashFrame, 0);
  assert.equal(h.scope.rop2FrameDue, 1010, 'onStartApp -> MyTimer_setTimer arms first deadline at coldBoot + 10 ms');

  // Strict timerLoop gate (now + 10 > deadline): at +0 ms (1000 + 10 == 1010), no frame fires.
  await h.pumpAt(1000);
  assert.equal(h.session.gameFrameCount, 0, 'now + 10 == deadline is not admitted');
  assert.equal(h.title.status().splashFrame, 0);

  // At +1 ms (1001 + 10 > 1010), the first rating-screen frame is admitted (well before +41 ms).
  await h.pumpAt(1001);
  assert.equal(h.session.gameFrameCount, 1, 'first GameInfo frame runs under the 10 ms initial timer');
  assert.equal(h.title.status().phase, 'gameinfo');
  assert.equal(h.title.status().splashFrame, 1);
  assert.equal(h.titlePaints, 1);

  // MyTimer_setTimerAfterPaint @0x68b64 re-arms the 2nd callback with the 50 ms menu period (1001 + 50 = 1051).
  assert.equal(h.scope.rop2FrameDue, 1051, 'subsequent rating-screen frame uses the 50 ms menu period');
  await h.pumpAt(1041); // 1041 + 10 == 1051 (strict >, rejected)
  assert.equal(h.session.gameFrameCount, 1, '40 ms after frame 1 is rejected by strict >');
  await h.pumpAt(1042); // 1042 + 10 == 1052 > 1051 (admitted)
  assert.equal(h.session.gameFrameCount, 2, 'second GameInfo frame admitted under 50 ms menu period');
  assert.equal(h.title.status().splashFrame, 2);
});

test('S07-01: first rop2Pump from an unset timer (rop2FrameDue === 0) also arms +10 ms, not +50 ms', async () => {
  const h = makeColdBootHarness({ runMountSequence: false });
  assert.equal(h.scope.rop2FrameDue, 0);

  await h.pumpAt(1000);
  assert.equal(h.scope.rop2FrameDue, 1010, 'unset timer arms +10 ms (MyTimer_setTimer), not +50 ms');
  assert.equal(h.session.gameFrameCount, 0);

  // Under the old +50 ms bug, t = 1040 (40 ms elapsed) produced zero frames; natively it is admitted.
  await h.pumpAt(1010);
  assert.equal(h.session.gameFrameCount, 1, 'first rating-screen frame runs at +10 ms');
  assert.equal(h.title.status().splashFrame, 1);
  assert.equal(h.scope.rop2FrameDue, 1060, 'second callback re-arms with 50 ms menu period');
});
