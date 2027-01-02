// WEB-03 / QA-11 regression suite: Pack 1 dryer clock supply and the
// mini-lifecycle audit's v6 pause-flush reference.
// Pure Node (`node:test` + `node:assert/strict`); no browser or Playwright.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  createPatchPolicy,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  auditDexBridge,
  createDexBridgeFactory,
  forwardBridgePauseTouches,
} from '../../../tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs';
import { readPack1Dex } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { NativeSteamClock } from '../../../tools/rop-audit/rop1-steam-clock-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const scheduler = { requestFrame: () => 1, cancelFrame() {} };

/** Replace Date.now / performance.now with two independently driven clocks. */
function installClocks(startWall = 10000, startMono = 5000) {
  let wall = startWall;
  let mono = startMono;
  const dateNow = Date.now;
  const perfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => mono },
  });
  Date.now = () => wall;
  return {
    advance(dw = 0, dp = 0) { wall += dw; mono += dp; },
    setWall(value) { wall = value; },
    setMono(value) { mono = value; },
    restore() {
      Date.now = dateNow;
      if (perfDescriptor) Object.defineProperty(globalThis, 'performance', perfDescriptor);
    },
  };
}

function makeDryer(policy, { now } = {}) {
  const session = new MiniGameSession({ id: 1, patchPolicy: policy });
  session.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(session, {
    patchPolicy: policy,
    nativeDryerInput: true,
    autoStart: false,
    scheduler,
    ...(now ? { now } : {}),
  });
  return { session, ctl };
}

test('WEB-03: default dryer clock follows monotonic time patched and wall time strict (phase skew)', () => {
  const clocks = installClocks();
  try {
    // [wall delta, monotonic delta, patched heat, strict heat]
    for (const [dw, dp, patchedHeat, strictHeat] of [
      [550, 550, 550, 550],
      [150, 550, 550, 0],
      [1150, 150, 0, 1150],
    ]) {
      for (const [policy, expected] of [[DEFAULT_PATCH_POLICY, patchedHeat], [STRICT_ORIGINAL_POLICY, strictHeat]]) {
        clocks.setWall(10000);
        clocks.setMono(5000);
        const { session, ctl } = makeDryer(policy);
        try {
          ctl.press(0);
          clocks.advance(dw, dp);
          ctl.step();
          assert.equal(session.heat[0], expected,
            `${policy.mode}: wall +${dw}ms / mono +${dp}ms`);
        } finally { ctl.destroy(); }
      }
    }
  } finally { clocks.restore(); }
});

test('WEB-03: production host launch (session policy, no injected now) selects the default dryer clock', () => {
  const clocks = installClocks();
  try {
    // Mirror packs/rop1/host/minigames.js mountMinigame + rop1MountMiniView
    // through minigames/view.js createViewController: the host creates the
    // session with rop1PolicyOf(c), passes that same policy to the
    // controller, and supplies no `now`, so the controller default applies.
    for (const [policy, dw, dp, expected] of [
      [DEFAULT_PATCH_POLICY, 150, 550, 550],
      [STRICT_ORIGINAL_POLICY, 1150, 150, 1150],
    ]) {
      clocks.setWall(10000);
      clocks.setMono(5000);
      const session = new MiniGameSession({ id: 1, patchPolicy: policy });
      session.dispatch({ type: 'confirm' });
      const ctl = createMiniGameController(session, {
        patchPolicy: policy,
        nativeDryerInput: true,
        autoStart: false,
        scheduler,
      });
      try {
        ctl.press(0);
        clocks.advance(dw, dp);
        ctl.step();
        assert.equal(session.heat[0], expected,
          `host launch ${policy.mode}: wall +${dw}ms / mono +${dp}ms`);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('WEB-03: 400ms/401ms hold gate is exact under both default clocks', () => {
  const clocks = installClocks();
  try {
    for (const [policy, dw, dp, expected] of [
      [DEFAULT_PATCH_POLICY, 9999, 400, 0],
      [DEFAULT_PATCH_POLICY, -9999, 401, 401],
      [STRICT_ORIGINAL_POLICY, 400, 9999, 0],
      [STRICT_ORIGINAL_POLICY, 401, -9999, 401],
    ]) {
      clocks.setWall(10000);
      clocks.setMono(5000);
      const { session, ctl } = makeDryer(policy);
      try {
        ctl.press(0);
        clocks.advance(dw, dp);
        ctl.step();
        assert.equal(session.heat[0], expected, `${policy.mode}: wall ${dw} / mono ${dp}`);
        assert.ok(session.holding !== null, 'hold survives the gate');
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('WEB-03: backward time is signed only when ROP1-B70 and ROP1-B83 are both disabled', () => {
  const clocks = installClocks();
  const b83OffB70On = createPatchPolicy({ mode: 'patched', overrides: { 'ROP1-B83': false } });
  const b83OnB70Off = createPatchPolicy({ mode: 'patched', overrides: { 'ROP1-B70': false } });
  try {
    // Strict hold: a backward wall step lowers the written heat (signed write).
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.press(0);
        clocks.advance(1000, 1000); ctl.step();
        assert.equal(session.heat[0], 1000);
        clocks.advance(-500, 1000); ctl.step();
        assert.equal(session.heat[0], 500, 'strict hold writes the signed elapsed');
        assert.equal(ctl.nowMs, 500);
      } finally { ctl.destroy(); }
    }
    // Strict cooling: after the grace pass, a backward span adds heat.
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.press(0);
        clocks.advance(1000, 1000); ctl.step();
        ctl.release();
        clocks.advance(3000, 3000); ctl.step();
        assert.equal(session.decayDelay[0], 0, 'grace expires exactly at 3000ms');
        assert.equal(session.heat[0], 1000);
        clocks.advance(-1000, 1000); ctl.step();
        assert.equal(session.heat[0], 2000, 'strict cooling keeps the signed subtraction');
      } finally { ctl.destroy(); }
    }
    // Patched: backward monotonic samples are excluded from hold and cooling.
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(DEFAULT_PATCH_POLICY);
      try {
        ctl.press(0);
        clocks.advance(1000, 1000); ctl.step();
        ctl.release();
        clocks.advance(3000, 3000); ctl.step();
        clocks.advance(1000, -1000); ctl.step();
        assert.equal(session.heat[0], 1000, 'patched cooling excludes the negative span');
        assert.equal(ctl.nowMs, 4000);
      } finally { ctl.destroy(); }
    }
    // B83 off / B70 on: the wall clock supplies forward jumps, B70 still
    // excludes the backward span.
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(b83OffB70On);
      try {
        ctl.press(0);
        clocks.advance(1150, 0); ctl.step();
        assert.equal(session.heat[0], 1150, 'B83 off: wall forward jump heats');
        ctl.release();
        clocks.advance(3000, 0); ctl.step();
        assert.equal(session.decayDelay[0], 0);
        clocks.advance(-1000, 1000); ctl.step();
        assert.equal(session.heat[0], 1150, 'B70 on: backward span clamped');
        assert.equal(ctl.nowMs, 4150);
      } finally { ctl.destroy(); }
    }
    // B83 on / B70 off: the monotonic clock still supplies elapsed time.
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(b83OnB70Off);
      try {
        ctl.press(0);
        clocks.advance(9999, 1000); ctl.step();
        assert.equal(session.heat[0], 1000, 'B83 on: monotonic elapsed heats, wall ignored');
        ctl.release();
        clocks.advance(0, 3000); ctl.step();
        assert.equal(session.decayDelay[0], 0);
        clocks.advance(1000, -1000); ctl.step();
        assert.equal(session.heat[0], 1000, 'B83 on: backward span clamped');
        assert.equal(ctl.nowMs, 4000);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('WEB-03: an injected clock always wins over both default clocks', () => {
  const clocks = installClocks();
  try {
    const injected = { value: 10000 };
    {
      clocks.setWall(10000); clocks.setMono(5000);
      injected.value = 10000;
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY, { now: () => injected.value });
      try {
        ctl.press(0);
        injected.value += 1150; clocks.advance(150, 150); ctl.step();
        assert.equal(session.heat[0], 1150, 'injected forward span heats in strict mode');
        injected.value -= 650; clocks.advance(0, 1000); ctl.step();
        assert.equal(session.heat[0], 500, 'injected backward span stays signed in strict mode');
      } finally { ctl.destroy(); }
    }
    {
      clocks.setWall(10000); clocks.setMono(5000);
      injected.value = 10000;
      const { session, ctl } = makeDryer(DEFAULT_PATCH_POLICY, { now: () => injected.value });
      try {
        ctl.press(0);
        injected.value += 1150; clocks.advance(-900, -900); ctl.step();
        assert.equal(session.heat[0], 1150, 'injected forward span heats patched');
        ctl.release();
        injected.value += 3000; ctl.step();
        assert.equal(session.decayDelay[0], 0);
        injected.value -= 1000; ctl.step();
        assert.equal(session.heat[0], 1150, 'injected backward span clamped patched');
        assert.equal(ctl.nowMs, 4150);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('WEB-03: pointer-owned and keyboard holds both stamp from the strict wall clock', () => {
  const clocks = installClocks();
  try {
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.press(0, 7);
        assert.equal(ctl._dryerHoldPointerId, 7);
        clocks.advance(1150, 150); ctl.step();
        assert.equal(session.heat[0], 1150, 'pointer hold follows the wall jump');
        ctl.deliverTouchUp(7);
        assert.equal(session.holding, null);
        assert.equal(session.releasedAt[0], 1150);
        assert.equal(session.decayDelay[0], 3000);
      } finally { ctl.destroy(); }
    }
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
        ctl.step();
        assert.ok(session.holding !== null, 'keyboard hold starts');
        assert.equal(ctl._dryerHoldPointerId, null, 'keyboard hold has no pointer owner');
        clocks.advance(1150, 150); ctl.step();
        assert.equal(session.heat[0], 1150, 'keyboard hold follows the wall jump');
        ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
        assert.equal(session.holding, null);
        assert.equal(session.releasedAt[0], 1150);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('QA-11 runtime: app hide flushes a tracked pointer (strict burns hidden cooling, patched B379 pauses it)', () => {
  const clocks = installClocks();
  try {
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.notePointerDown(7, { isPrimary: true });
        ctl.press(0, 7);
        clocks.advance(1000, 1000); ctl.step();
        assert.equal(session.heat[0], 1000);
        ctl.setActive(false, { appNotification: true });
        assert.equal(session.holding, null, 'tracked pointer is flushed on hide');
        assert.equal(session.releasedAt[0], 1000);
        assert.equal(session.decayDelay[0], 3000);
        clocks.advance(10000, 10000);
        ctl.setActive(true, { appNotification: true });
        assert.equal(ctl.nowMs, 11000, 'strict charges the hidden span');
        ctl.step();
        assert.equal(session.heat[0], 1000, 'grace overshoot is discarded, not cooled');
        assert.equal(session.decayDelay[0], 0);
        clocks.advance(1000, 1000); ctl.step();
        assert.equal(session.heat[0], 0);
      } finally { ctl.destroy(); }
    }
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(DEFAULT_PATCH_POLICY);
      try {
        ctl.notePointerDown(7, { isPrimary: true });
        ctl.press(0, 7);
        clocks.advance(1, 1000); ctl.step();
        assert.equal(session.heat[0], 1000);
        ctl.setActive(false, { appNotification: true });
        assert.equal(session.holding, null, 'tracked pointer is flushed on hide');
        clocks.advance(1, 10000);
        ctl.setActive(true, { appNotification: true });
        assert.equal(ctl.nowMs, 1000, 'B379 excludes the hidden span');
        ctl.step();
        assert.equal(session.heat[0], 1000);
        assert.equal(session.decayDelay[0], 3000, 'B379 cooling resumes from the hide value');
        clocks.advance(0, 3000); ctl.step();
        assert.equal(session.decayDelay[0], 0);
        clocks.advance(0, 250); ctl.step();
        assert.equal(session.heat[0], 750);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('QA-11 runtime: keyboard hide behaviour stays distinct (strict ROP1-B113 retains, patched releases)', () => {
  const clocks = installClocks();
  try {
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(STRICT_ORIGINAL_POLICY);
      try {
        ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
        ctl.step();
        clocks.advance(1000, 1000); ctl.step();
        assert.equal(session.heat[0], 1000);
        ctl.setActive(false, { appNotification: true });
        assert.equal(session.holding?.index, 0, 'strict keyboard hold is retained across hide');
        clocks.advance(3000, 3000);
        ctl.setActive(true, { appNotification: true });
        ctl.step();
        assert.equal(session.heat[0], 4000, 'retained hold charges the hidden wall span');
      } finally { ctl.destroy(); }
    }
    {
      clocks.setWall(10000); clocks.setMono(5000);
      const { session, ctl } = makeDryer(DEFAULT_PATCH_POLICY);
      try {
        ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
        ctl.step();
        clocks.advance(1, 1000); ctl.step();
        assert.equal(session.heat[0], 1000);
        ctl.setActive(false, { appNotification: true });
        assert.equal(session.holding, null, 'patched B113 releases the keyboard hold at hide');
        assert.equal(session.releasedAt[0], 1000);
        clocks.advance(1, 10000);
        ctl.setActive(true, { appNotification: true });
        ctl.step();
        assert.equal(session.heat[0], 1000, 'B379 keeps hidden cooling paused');
        assert.equal(session.decayDelay[0], 3000);
      } finally { ctl.destroy(); }
    }
  } finally { clocks.restore(); }
});

test('QA-11: DEX pause emits touch 20 before pause and the audit forwards only that slice', () => {
  const apk = readFileSync(resolve(ROOT, 'roomofprey1_64bit_v6.apk'));
  const dex = readPack1Dex(apk);
  const java = auditDexBridge(dex);
  assert.equal(java.rows.length, 43, 'DEX verification count retained');
  assert.ok(java.rows.every((row) => row.equal), 'all DEX rows match');
  const pauseRow = java.rows.find((row) => row.name === 'pause-cancels-active-touch');
  assert.deepEqual(pauseRow.actual.map((entry) => entry.name), ['touch', 'touch', 'pause', 'surfaceDestroyed']);
  assert.equal(pauseRow.actual[1].args[0], 20);

  const bridge = createDexBridgeFactory(dex)();
  bridge.touch(0);
  const steam = new NativeSteamClock();
  steam.frame(10000);
  steam.press(0, 10000);
  steam.frame(11000);
  assert.equal(steam.heat[0], 1000);
  const from = bridge.native.length;
  bridge.pause();
  const slice = bridge.native.slice(from);
  assert.deepEqual(slice.map((entry) => entry.name), ['touch', 'pause', 'surfaceDestroyed']);
  assert.equal(forwardBridgePauseTouches(slice, steam, 11000), 1);
  assert.equal(steam.held, false, 'emitted touch 20 releases the reference hold');
  assert.equal(steam.release[0], 11000);
  assert.equal(steam.delay[0], 3000);

  // The replay wiring must forward exactly this pause slice, in order.
  const auditSource = readFileSync(
    resolve(ROOT, 'tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs'), 'utf8');
  assert.ok(auditSource.includes('forwardBridgePauseTouches(bridge.native.slice(from),n,h.now())'));
});

test('QA-11 negative controls: no touch 20 before pause means no reference release', () => {
  const heldSteam = () => {
    const steam = new NativeSteamClock();
    steam.frame(10000);
    steam.press(0, 10000);
    return steam;
  };
  // Bare pause (keyboard-style hold / already-released cooling): nothing forwarded.
  {
    const steam = heldSteam();
    assert.equal(forwardBridgePauseTouches([{ name: 'pause', args: [] }], steam, 11000), 0);
    assert.equal(steam.held, true);
  }
  // A touch 19 in the slice is not a release.
  {
    const steam = heldSteam();
    assert.equal(forwardBridgePauseTouches(
      [{ name: 'touch', args: [19, 90, 150, 0] }, { name: 'pause', args: [] }], steam, 11000), 0);
    assert.equal(steam.held, true);
  }
  // Events after pause are never forwarded.
  {
    const steam = heldSteam();
    assert.equal(forwardBridgePauseTouches([
      { name: 'touch', args: [20, 90, 150, 0] },
      { name: 'pause', args: [] },
      { name: 'touch', args: [20, 90, 150, 0] },
    ], steam, 11000), 1);
    assert.equal(steam.held, false);
  }
  // Lock rows pass no steam clock: pause flushes are ignored, never thrown.
  assert.equal(forwardBridgePauseTouches(
    [{ name: 'touch', args: [20, 106, 172, 0] }, { name: 'pause', args: [] }], null, 11000), 0);
});
