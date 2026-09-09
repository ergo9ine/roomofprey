/** S07-R2-03: Pending pre-game paints admit extra MainFrame ticks and change animation cadence.
 *
 * Native evidence:
 * - timerCB @ 0x7ea48:
 *   0x7ea64 stamps frame start, 0x7ea68 calls MainFrame_Process once (counter = old + 1),
 *   0x7ea6c synchronously calls MainFrame_Render, 0x7ea98 flushes, and only the tail
 *   0x7eaa4..0x7eaac re-arms through MyTimer_setTimerAfterPaint based on actual completion.
 *   No second Process is admitted while a resource load/paint is still executing.
 * - Title_Render @ 0x3ff88:
 *   0x401b8..0x401e8 reads that frame's MainFrame counter and advances both cells only on even counters.
 *   Consequently the first two title draws paint cell 0, with stored cells 0 then 1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('S07-R2-03: Title_Render advances cells only on even counters; pre-game slice busy prevents extra Process ticks', async () => {
  const base = path.join(ROOT, 'public', 'assets3');
  assert.ok(fs.existsSync(path.join(base, 'manifest.json')), 'assets3 must be staged');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));

  let delayTitleImages = false;
  let resolveDelayedImages = null;
  const delayedPromise = new Promise((resolve) => { resolveDelayedImages = resolve; });

  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = {
    ctx,
    ops: [],
    createBitmapFont() { return null; },
    getCanvas() { return ctx; },
    async loadImage(src) {
      if (delayTitleImages && src.includes('MGR_TITLE')) {
        await delayedPromise;
      }
      const d = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };

  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', splash: true,
  });

  // Fast-forward through splash
  while (boot.splashPhase() !== null) {
    boot.stepMainFrame();
    await boot.paintTitle();
  }

  // Now at the boundary into the first Title frame.
  // In native, EAFrame_Finalize @0x4095c zeroes the counter, and the first timerCB
  // stepMainFrame increments it to 1.
  assert.equal(boot.splashPhase(), null, 'splash complete');

  // Enable delay on title image load to simulate cold-cache decode latency
  delayTitleImages = true;

  // Frame 1: start the slice
  // In native order: stepMainFrame() advances counter 0 -> 1.
  const c1 = boot.stepMainFrame();
  assert.equal(c1, 1, 'first title frame counter is 1');

  // Start painting the title (which will await delayed images)
  const paintPromise1 = boot.paintTitle();

  // Simulate a host slice controller enforcing rop3SliceBusy:
  // If an asset load is pending, a subsequent tick MUST NOT advance the counter
  // or corrupt the captured frame counter.
  // With the fix, boot.paintTitle captured frameNo = 1 at entry!
  assert.equal(boot.titleStatus().titleCell, 0, 'cell before load resolves is 0');

  // Resolve the delayed image load
  resolveDelayedImages();
  await paintPromise1;

  // After the first title frame (counter 1, odd):
  // MainFrame counter was 1 (odd).
  // Title_Render @0x401b8..0x401e8 only increments stored cell on EVEN counter (`tst counter, #1`).
  // So stored cell must still be 0!
  assert.equal(boot.titleStatus().titleCell, 0, 'first title paint (counter 1, odd) stores cell 0');

  // Frame 2: second slice (counter 1 -> 2, even)
  const c2 = boot.stepMainFrame();
  assert.equal(c2, 2, 'second title frame counter is 2');
  await boot.paintTitle();

  // On second title frame:
  // MainFrame counter is 2 (even).
  // Title_Render drew cell 0 (because stored was 0), and then stepped stored cell 0 -> 1!
  assert.equal(boot.titleStatus().titleCell, 1, 'second title paint (counter 2, even) steps stored cell to 1');

  // Frame 3: third slice (counter 2 -> 3, odd)
  const c3 = boot.stepMainFrame();
  assert.equal(c3, 3, 'third title frame counter is 3');
  await boot.paintTitle();

  // On third title frame:
  // Drew cell 1, stored cell remains 1 (odd counter).
  assert.equal(boot.titleStatus().titleCell, 1, 'third title paint (counter 3, odd) keeps stored cell 1');
});

test('S07-R2-03: rop3GameSlice sets rop3SliceBusy during pre-game paints, preventing duplicate stepMainFrame and audio polls', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const sliceMatch = appSrc.match(/async function rop3GameSlice\(\) \{([\s\S]*?)\n    \}/);
  assert.ok(sliceMatch, 'rop3GameSlice found in src/app.js');

  let finishPaint = null;
  let pollCount = 0;
  let mainFrameSteps = 0;

  const mockBoot = {
    stepMainFrame() {
      mainFrameSteps += 1;
      return mainFrameSteps;
    },
  };

  let tickStarted = 0;
  const mockTitleAdapter = {
    tick() {
      tickStarted += 1;
      return new Promise((resolve) => {
        finishPaint = resolve;
      });
    },
  };

  const mockAudio = {
    poll() {
      pollCount += 1;
    },
  };

  const canvas = { dataset: {} };
  const ctx = {
    rop3SliceBusy: false,
    rop3: { stepMainFrame: () => mockBoot.stepMainFrame() },
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3Host: {
      title: mockTitleAdapter,
      audio: mockAudio,
    },
    canvas,
  };

  // Construct rop3GameSlice in mock context
  const runSlice = new Function(
    'ctx',
    `with (ctx) {
      return async function rop3GameSlice() {
        ${sliceMatch[1]}
      };
    }`
  )(ctx);

  // First call to rop3GameSlice begins pre-game tick
  const p1 = runSlice();
  assert.equal(ctx.rop3SliceBusy, true, 'rop3SliceBusy must be true while pre-game slice is in flight');
  assert.equal(mainFrameSteps, 1, 'stepMainFrame ran once');
  assert.equal(tickStarted, 1, 'title tick started');

  // Second call while first is in-flight: must be rejected by rop3SliceBusy
  const p2 = runSlice();
  assert.equal(mainFrameSteps, 1, 'stepMainFrame must NOT run again while slice is busy');
  assert.equal(tickStarted, 1, 'title tick must NOT run again');

  // Finish the in-flight paint
  finishPaint();
  await Promise.all([p1, p2]);

  assert.equal(ctx.rop3SliceBusy, false, 'rop3SliceBusy reset after slice finishes');
  assert.equal(pollCount, 1, 'audio.poll ran exactly once, not duplicated');
  assert.equal(mainFrameSteps, 1, 'stepMainFrame remained 1');
});

function productionPumpSource() {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const extract = (name, isAsync) => {
    const body = appSrc.match(new RegExp(`${isAsync ? 'async ' : ''}function ${name}\\([^]*?\\n    \\}`));
    assert.ok(body, `${name} is present in src/app.js`);
    return body[0];
  };
  // timerCB @0x7ea48 and MyTimer_setTimerAfterPaint @0x7e94c, as the host pump.
  return `${extract('rop3GameSlice', true)}\n${extract('rop3Pump', false)}`;
}

function hostPump() {
  let wall = 1000;
  let releasePaint = null;
  const pending = new Promise((resolve) => { releasePaint = resolve; });
  const counts = { steps: 0, polls: 0, pops: 0, menus: 0, saves: 0 };
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: { session: { _hostPumpDeadline: 1001 }, stepMainFrame: () => { counts.steps += 1; return counts.steps; } },
    rop3SliceBusy: false,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: {
        quickSavePopup: { deferred: false },
        advanceSave() { counts.saves += 1; },
        consumePendingTouch() {},
      },
      title: { tick: () => pending },
      audio: { poll: () => { counts.polls += 1; } },
    },
    rop3Mini: null,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => { counts.menus += 1; },
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => { counts.pops += 1; },
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => { c.rop3FramePeriodMs = 100; },
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  return {
    c,
    counts,
    setWall(ms) { wall = ms; },
    releasePaint,
  };
}

test('S07-R2-03: production rop3Pump serializes timerCB and arms from the completion clock (0x7ea48, 0x7e94c)', async () => {
  const host = hostPump();
  host.c.rop3Pump(1000);
  assert.equal(host.counts.steps, 1, 'one MainFrame_Process');
  assert.equal(host.counts.pops, 0, 'MissionData_drawPop waits for owner paint (S17-V01)');
  assert.equal(host.counts.menus, 1, 'one menu slice');
  assert.equal(host.counts.saves, 1, 'one ProcessSave');
  assert.equal(host.counts.polls, 0, 'poll waits for the paint');
  assert.equal(host.c.rop3.session._hostFrameSeq, 1);
  assert.equal(host.c.rop3.session._hostPumpDeadline, 1001, 'deadline stays until the callback returns');

  host.setWall(1050);
  host.c.rop3Pump(1050);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.c.rop3.session._hostFrameSeq, 1, 'a poll during the paint is not another timerCB');
  assert.equal(host.counts.pops, 0, 'MissionPopSlice still waits while owner paint is in flight');
  assert.equal(host.counts.menus, 1);
  assert.equal(host.counts.saves, 1);
  assert.equal(host.counts.steps, 1);
  assert.equal(host.counts.polls, 0);

  // The completing callback reads the period SetElementFunc stored during Render.
  host.setWall(1200);
  host.releasePaint();
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(host.counts.polls, 1, 'the post-flush poll runs once, after the paint');
  assert.equal(host.counts.pops, 1, 'one MissionData_drawPop after owner paint completes');
  assert.equal(host.counts.steps, 1);
  assert.equal(host.c.rop3.session._hostFrameSeq, 1);
  // frameStart 1000, completion 1200, elapsed 200; period updated to 100.
  // delay = max(100, 200 + 10) = 210, deadline = 1210. MyTimer_setTimerAfterPaint @0x7e978/@0x7e9b0.
  assert.equal(host.c.rop3.session._hostPumpDeadline, 1210);
  assert.equal(host.c.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-03: QuitMenu tick returns the owner paint promise (QuitMenu_Render @0x6f8fc)', async () => {
  let releasePaint = null;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => ({}),
    content: () => ({}),
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      // paint+key select the native owner; QuitMenu_Render is paintQuit.
      paint: async () => 'title',
      key: () => 'menu',
      paintQuit: () => new Promise((resolve) => { releasePaint = () => resolve({ audit: [] }); }),
      openQuit: () => {},
    },
    session: { titleOnPhase: () => {} },
  });
  adapter.openMainMenu();
  assert.equal(adapter.handleKey('CLR'), 'quit-menu');
  const first = adapter.tick(50);
  assert.equal(typeof first?.then, 'function', 'the host awaits paintQuit');
  assert.equal(adapter.tick(50), first, 'a re-entered tick keeps the same paint');
  await Promise.resolve();
  releasePaint();
  assert.equal(await first, 1);
});

test('S07-R2-03: pump deadline isolates frameStart clock domain from completion clock domain (0x7ea48, 0x7e94c)', async () => {
  let wall = 2766;
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: { session: { _hostPumpDeadline: 151 }, stepMainFrame: () => 1 },
    rop3SliceBusy: false,
    rop3GameStarted: false,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: { quickSavePopup: null },
      title: { tick: () => null },
      audio: { poll() {} },
    },
    rop3Mini: null,
    rop3PumpLastTs: 100,
    rop3PumpWallLastMs: 100,
    rop3PumpPerfLastMs: 100,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => {},
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  // Delivery with synthetic rAF ts 150 while native wall clock (MC_knlCurrentTime,
  // S18-02) is 2766: frameStart and completion both stay in the wall domain, so
  // elapsed is 0 and deadline is 2766 + 50 = 2816 (never subtracting ts 150).
  c.rop3Pump(150);
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(c.rop3.session._hostPumpDeadline, 2816, 'wall-clock pump keeps frameStart and completion in wall domain (2766 + 50)');

  // Fallback harness without rop3WallNow: frameStart uses rAF ts (150) and
  // sampleCompletionClock pairs performance.now (150) instead of Date.now (2766).
  let perf = 150;
  c.performance = { now: () => perf };
  c.rop3WallNow = undefined;
  c.rop3.session._hostPumpDeadline = 151;
  c.rop3Pump(150);
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(c.rop3.session._hostPumpDeadline, 200, 'deadline must be 200, not corrupted by completion clock');
});

function hostGameOverPump(renderMs) {
  // Production rop3GameSlice + rop3Pump with the GameOver owner, whose paint is
  // synchronous. tick() advances the wall clock by renderMs while the slice is
  // still on the stack; the completion sample must see that duration.
  let wall = 1000;
  const counts = { paints: 0, polls: 0 };
  const c = vm.createContext({
    performance: { now: () => wall },
    Date: { now: () => wall },
    Number,
    Math,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3: {
      session: {
        _hostPumpDeadline: 1001,
        stepMainFrame: () => 1,
        snapshot: () => ({ wait: 'gameover', error: null }),
        clearPopupAckFrame() {},
        retireAckedPopup() {},
        mapId: 1,
        game: {},
      },
    },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      saves: { quickSavePopup: null },
      gameover: {
        tick() { wall += renderMs; },
        status: () => ({ mounted: true, running: true, freed: false }),
        paint() { counts.paints += 1; },
      },
      audio: { poll: () => { counts.polls += 1; } },
    },
    rop3Mini: null,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3RoomWallPendingMs: undefined,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => wall,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3SyncElementFrameRate: () => {},
    ensureRoP3GameOverMount: () => {},
    syncRoP3SelectMount: () => {},
    publishRoP3VmState: () => {},
    requestAnimationFrame: () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(productionPumpSource(), c);
  return { c, counts };
}

test('S07-R2-03: a synchronous slow owner measures paired-clock elapsed too (0x7e954..0x7e9c0)', () => {
  // timerCB @0x7ea64 stores MC_knlCurrentTime; MyTimer_setTimerAfterPaint
  // @0x7e954 samples it again and @0x7e96c subtracts -> elapsed is the real
  // callback duration. @0x7e978 computes period - elapsed and @0x7e9b0/
  // @0x7e9b8 floor it at 10 ms. The owner's paint being synchronous does not
  // skip that measurement.
  const slow = hostGameOverPump(200);
  slow.c.rop3Pump(1000);
  assert.equal(slow.counts.paints, 1, 'the synchronous GameOver paint ran once');
  // frameStart 1000, elapsed 200, period 50: 1000 + max(50, 200 + 10) = 1210.
  assert.equal(slow.c.rop3.session._hostPumpDeadline, 1210,
    'a 200 ms synchronous completion arms the native delay from the measured elapsed');
  assert.equal(slow.c.canvas.dataset.rop3HostError, undefined);

  // The 10 ms floor boundary: elapsed 40 -> max(50, 50) = 50 (1050);
  // elapsed 41 -> max(50, 51) = 51 (1051), exactly the native @0x7e978/@0x7e9b0 split.
  const under = hostGameOverPump(40);
  under.c.rop3Pump(1000);
  assert.equal(under.c.rop3.session._hostPumpDeadline, 1050, 'elapsed 40 keeps the 50 ms period');
  const over = hostGameOverPump(41);
  over.c.rop3Pump(1000);
  assert.equal(over.c.rop3.session._hostPumpDeadline, 1051, 'elapsed 41 outruns period - 10');
});


