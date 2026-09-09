import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

// Native timerCB @ 0x7ea48:
// 0x7ea50: bl #0x938e4 (samples current timestamp)
// 0x7ea64: strd r0, r1, [r3] (stores frameStart)
// 0x7ea68: bl Process
// 0x7ea6c: bl Render
// 0x7ea98: bl framebuffer flush
// 0x7ea9c / 0x7eaa0: tail audio/state polls
// 0x7eaac: b #0x7e94c (tail-calls MyTimer_setTimerAfterPaint)
//
// Native MyTimer_setTimerAfterPaint @ 0x7e94c:
// 0x7e954: bl #0x938e4 (samples paintEnd)
// 0x7e96c-0x7e970: subs/sbc elapsed = paintEnd - frameStart
// 0x7e974-0x7e97c: subs/sbc delay = livePeriod - elapsed
// 0x7e9b0-0x7e9bc: if delay < 10, delay = 10 (10 ms minimum floor)
// 0x7e9a4: bl #0x26fe4 (CUSTOM_extSetTimer arms with delay)
// Next deadline = paintEnd + delay = frameStart + Math.max(livePeriod, elapsed + 10).

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const names = new Set(['rop3Pump', 'rop3SyncElementFrameRate', 'rop3SetElementFrameRate']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

test('S04-01: slow frame (80 ms work) arms deadline at completion with 10 ms floor (1080 + 10 = 1090), not at start (1050)', async () => {
  let clock = 1000;
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3: { session: { _hostPumpDeadline: 1000 } },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice: () => {}, rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {},
    rop3Host: { saves: {} },
    rop3GameSlice: () => {
      ctx.rop3SliceBusy = true;
      return new Promise((resolve) => {
        // Async frame paint takes 80 ms, ending at clock = 1080
        clock = 1080;
        setTimeout(() => {
          ctx.rop3SliceBusy = false;
          resolve();
        }, 10);
      });
    },
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    performance: { now: () => clock },
  };

  vm.runInContext([...found.values()].join('\n'), vm.createContext(ctx));

  // Frame start at t = 1000
  ctx.rop3Pump(1000);

  // Wait for the async slice to settle
  await new Promise((resolve) => { setTimeout(resolve, 25); });

  // Native rule (0x7e94c): paintEnd 1080 + max(50 - 80, 10) = 1090
  assert.equal(
    ctx.rop3.session._hostPumpDeadline,
    1090,
    'slow frame ending at 1080 must arm deadline 1090 (paintEnd 1080 + 10 ms floor), not premature start + period (1050)',
  );
});

test('S04-01: intermediate rAF tick during in-flight paint does not start a concurrent frame or re-arm', async () => {
  let clock = 1000;
  let playtimeCalls = 0;
  let resolveSlice;
  const slicePromise = new Promise((resolve) => { resolveSlice = resolve; });

  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3: { session: { _hostPumpDeadline: 1000 } },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice: () => { playtimeCalls += 1; },
    rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {},
    rop3Host: { saves: {} },
    rop3GameSlice: () => {
      ctx.rop3SliceBusy = true;
      return slicePromise;
    },
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    performance: { now: () => clock },
  };

  vm.runInContext([...found.values()].join('\n'), vm.createContext(ctx));

  // Frame 1 starts at t = 1000
  ctx.rop3Pump(1000);
  assert.equal(playtimeCalls, 1, 'frame 1 runs playtime slice');

  // Next rAF arrives at t = 1060 while frame 1 is still in flight
  clock = 1060;
  ctx.rop3Pump(1060);
  assert.equal(playtimeCalls, 1, 'intermediate rAF at 1060 must not run second frame stages while slice is in flight');

  // Frame 1 finishes at t = 1080
  clock = 1080;
  ctx.rop3SliceBusy = false;
  resolveSlice();
  await new Promise((resolve) => { setTimeout(resolve, 15); });

  assert.equal(ctx.rop3.session._hostPumpDeadline, 1090, 'deadline armed after slice completion at 1090');
});
