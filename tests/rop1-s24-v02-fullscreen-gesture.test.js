/** S24-V02: fullscreen retries run only inside a user gesture and stay
 * silent in #status. The APK maintains immersive mode natively
 * (MainActivity.enterImmersiveMode 0x3d830) with no browser gesture gate
 * and never overwrites game status text on failure. The port requested
 * fullscreen from visibilitychange/orientationchange (browser gesture
 * warnings) and wrote '전체화면을 사용할 수 없습니다.' over #status on
 * every automatic rejection. Automatic attempts are now gesture-only,
 * silent, and latched after a rejection.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fnSource } from './helpers/host-input-source.js';

const flush = () => new Promise((resolve) => setImmediate(resolve));

function gestureFixture({ fullscreenImpl, packId = 1 } = {}) {
  const listeners = {};
  const winListeners = {};
  const calls = { full: 0, fullArgs: [], unlock: 0, resume: 0, lock: 0 };
  const sandbox = {
    __calls: calls,
    __listeners: listeners,
    __winListeners: winListeners,
    document: {
      addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
      fullscreenElement: null,
      webkitFullscreenElement: undefined,
    },
    window: {
      matchMedia: () => ({ matches: true }),
      addEventListener: (type, fn) => { (winListeners[type] ??= []).push(fn); },
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(
    `${fnSource('installFirstGestureHooks')}
    function toggleFullscreen(opts) { __calls.full += 1; __calls.fullArgs.push(opts); return __impl(); }
    var __impl = () => null;
    function unlockAudio() { __calls.unlock += 1; }
    function lockActiveOrientation() { __calls.lock += 1; return null; }
    function getActiveGamePack() { return { id: __packId }; }
    var __packId = ${JSON.stringify(packId)};
    var __owner = { resumeAudio() { __calls.resume += 1; return true; } };
    var __installed = installFirstGestureHooks(__owner);`,
    context,
  );
  vm.runInContext(
    `__impl = () => (${fullscreenImpl ?? 'null'});`,
    context,
  );
  const fire = (type, event, target = 'doc') => {
    vm.runInContext(
      `(__${target === 'doc' ? 'listeners' : 'winListeners'}[${JSON.stringify(type)}] ?? []).forEach((fn) => fn(__event))`,
      Object.assign(context, { __event: event ?? { isTrusted: true } }),
    );
  };
  return { calls, listeners, winListeners, context, fire };
}

describe('S24-V02 fullscreen retries only inside a user gesture', () => {
  it('visibility/orientation changes never request fullscreen', () => {
    const fix = gestureFixture();
    assert.equal(vm.runInContext('__installed', fix.context), true);
    assert.equal(fix.listeners.orientationchange, undefined, 'no orientationchange immersive retry');
    assert.equal(fix.winListeners.orientationchange, undefined, 'no window orientationchange retry');
    assert.equal(fix.listeners.visibilitychange, undefined, 'no visibilitychange immersive retry');
    fix.fire('visibilitychange', { isTrusted: true });
    fix.fire('orientationchange', { isTrusted: true }, 'window');
    assert.equal(fix.calls.full, 0, 'background transitions make no request');
  });

  it('a gesture requests once and a rejection latches (no retry storm)', async () => {
    const fix = gestureFixture({
      fullscreenImpl: 'Promise.reject(new Error("denied"))',
    });
    assert.equal(vm.runInContext('__installed', fix.context), true);
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1, 'the gesture requests fullscreen');
    assert.equal(fix.calls.fullArgs[0]?.silent, true, 'automatic attempts are silent');
    await flush();
    fix.fire('pointerup', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 1, 'a rejection does not retry on the next tap');
    fix.fire('click', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 1, 'nor on a later click');
  });

  it('leaving fullscreen does not re-request without a gesture (S24-V02)', async () => {
    const fix = gestureFixture({ fullscreenImpl: 'Promise.resolve()' });
    assert.equal(vm.runInContext('__installed', fix.context), true);
    // First gesture grants fullscreen: the page is now in fullscreen.
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1, 'gesture requests fullscreen');
    await flush();
    // Simulate the player leaving fullscreen: the browser fires
    // fullscreenchange with fullscreenElement null, with no user activation.
    vm.runInContext('document.fullscreenElement = null; document.webkitFullscreenElement = undefined;', fix.context);
    fix.fire('fullscreenchange', { isTrusted: false });
    await flush();
    assert.equal(fix.calls.full, 1, 'fullscreenchange does not request fullscreen outside a gesture');
    // The next trusted gesture requests exactly once.
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 2, 'next trusted pointerup requests exactly once');
    await flush();
    fix.fire('pointerup', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 2, 'still latched after the second grant');
  });

  it('fullscreenchange while fullscreen is active does not exit or re-request (re-asserts orientation only)', async () => {
    const fix = gestureFixture({ fullscreenImpl: 'Promise.resolve()' });
    assert.equal(vm.runInContext('__installed', fix.context), true);
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1);
    vm.runInContext('document.fullscreenElement = document.documentElement;', fix.context);
    fix.fire('fullscreenchange', { isTrusted: false });
    await flush();
    assert.equal(fix.calls.full, 1, 'still no extra request while active');
  });

  it('explicit toggleFullscreen still notifies on failure (status kept)', async () => {
    const notices = [];
    const sandbox = {
      notify: (message) => { notices.push(String(message)); },
      console: { warn() {}, error() {} },
      document: {
        fullscreenElement: null,
        fullscreenEnabled: true,
        exitFullscreen: () => Promise.resolve(),
        addEventListener() {},
        documentElement: {
          requestFullscreen: () => Promise.reject(new Error('denied')),
        },
      },
      window: {
        screen: { orientation: { lock: () => Promise.resolve() } },
        navigator: {},
      },
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(`${fnSource('toggleFullscreen')}\nvar __out = toggleFullscreen();`, context);
    await context.__out.catch(() => {});
    await flush();
    assert.ok(notices.length >= 1, 'explicit F failure still hints');

    // Automatic attempt: silent in #status (console only).
    notices.length = 0;
    vm.runInContext(`${fnSource('toggleFullscreen')}\nvar __out2 = toggleFullscreen({ silent: true });`, context);
    await context.__out2.catch(() => {});
    await flush();
    assert.deepEqual(notices, [], 'automatic rejection leaves #status unchanged');
  });

  it('packs 2 and 4 keep the base orientationchange/visibilitychange re-assert listeners', () => {
    for (const packId of [2, 4]) {
      const fix = gestureFixture({ packId });
      assert.equal(vm.runInContext('__installed', fix.context), true);
      assert.equal(fix.winListeners.orientationchange?.length, 1, `pack ${packId} registers window orientationchange`);
      assert.equal(fix.listeners.visibilitychange?.length, 1, `pack ${packId} registers visibilitychange`);
      // The rotation re-assert only re-locks while fullscreen is active; it
      // never requests fullscreen outside a gesture.
      vm.runInContext('document.fullscreenElement = {};', fix.context);
      fix.fire('orientationchange', { isTrusted: true }, 'window');
      assert.equal(fix.calls.lock, 1, `pack ${packId} re-asserts the orientation lock on rotation`);
      assert.equal(fix.calls.full, 0, `pack ${packId} makes no fullscreen request on rotation`);
      fix.fire('visibilitychange', { isTrusted: true });
      assert.equal(fix.calls.lock, 2, `pack ${packId} re-asserts on visibility change too`);
      assert.equal(fix.calls.full, 0, `pack ${packId} makes no fullscreen request on visibility`);
    }
  });

  it('packs 2 and 4 automatic attempts pass no silent flag and retry after a rejection', async () => {
    for (const packId of [2, 4]) {
      const fix = gestureFixture({
        packId,
        fullscreenImpl: 'Promise.reject(new Error("denied"))',
      });
      assert.equal(vm.runInContext('__installed', fix.context), true);
      fix.fire('pointerup', { isTrusted: true });
      assert.equal(fix.calls.full, 1, `pack ${packId} gesture requests fullscreen`);
      assert.equal(fix.calls.fullArgs[0], undefined, `pack ${packId} passes no options (base: failure still notifies)`);
      await flush();
      fix.fire('pointerup', { isTrusted: true });
      await flush();
      assert.equal(fix.calls.full, 2, `pack ${packId} retries on the next tap after a rejection`);
    }
  });
});
