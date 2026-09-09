/** S24-07: in element fullscreen Escape reaches the game as CLR.
 * Native MainActivity.dispatchKeyEvent (classes.dex 0x3d574) queues every
 * mapped key (toWipiKey 0x3d634: KEYCODE_BACK -> -16) and MainActivity
 * runs immersive (0x3d830), so BACK is CLR on every press; the room
 * dispatches -16 to GMenuFrame_OnMsgGameMenu(0) (GameFrame_KeyProcess
 * 0x3d784). The browser instead takes Escape to leave fullscreen.
 * The port keeps Escape for the page with Keyboard Lock while fullscreen
 * (navigator.keyboard.lock(['Escape']); a long press still leaves).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const flush = () => new Promise((resolve) => setImmediate(resolve));

function fullscreenFixture({ requestImpl, packId } = {}) {
  const calls = { request: 0, locked: [], notices: [], keyLocks: [], keyUnlocks: 0 };
  const sandbox = {
    __calls: calls,
    notify: (message) => { calls.notices.push(String(message)); },
    orientationLockHeld: false,
    ...(packId !== undefined ? { getActiveGamePack: () => ({ id: packId }) } : {}),
    document: {
      fullscreenElement: null,
      webkitFullscreenElement: undefined,
      fullscreenEnabled: true,
      exitFullscreen: () => Promise.resolve(),
      addEventListener() {},
      documentElement: {
        requestFullscreen: () => {
          calls.request += 1;
          return requestImpl ? requestImpl() : Promise.resolve();
        },
      },
    },
    window: {
      screen: {
        orientation: {
          lock: (mode) => { calls.locked.push(mode); return Promise.resolve(); },
        },
      },
      navigator: {
        keyboard: {
          lock: (codes) => { calls.keyLocks.push([...codes]); return Promise.resolve(); },
          unlock: () => { calls.keyUnlocks += 1; },
        },
      },
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`${fnSource('toggleFullscreen')}\nvar __out = toggleFullscreen();`, context);
  return { calls, context };
}

function unlockListenerFixture(packId) {
  const calls = { keyUnlocks: 0 };
  const sandbox = {
    __calls: calls,
    getActiveGamePack: () => ({ id: packId }),
    document: {
      fullscreenElement: null,
      webkitFullscreenElement: undefined,
    },
    window: {
      navigator: {
        keyboard: {
          unlock: () => { calls.keyUnlocks += 1; },
        },
      },
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`var __onFullscreenChange = ${listenerSource('fullscreenchange', 'kbd.unlock')};`, context);
  return { calls, context };
}

describe('S24-07 Escape in fullscreen via Keyboard Lock', () => {
  it('entering fullscreen locks Escape for the game; failure does not', async () => {
    const ok = fullscreenFixture();
    await ok.context.__out;
    await flush();
    assert.equal(ok.calls.request, 1);
    assert.deepEqual(ok.calls.keyLocks, [['Escape']], 'Escape is locked for the page');
    assert.deepEqual(ok.calls.notices, [], 'no error surface on success');

    const denied = fullscreenFixture({ requestImpl: () => Promise.reject(new Error('denied')) });
    await denied.context.__out.catch(() => {});
    await flush();
    assert.deepEqual(denied.calls.keyLocks, [], 'no lock when entry fails');
    assert.ok(denied.calls.notices.length >= 1, 'explicit failure still hints');
  });

  it('toggleFullscreen and the Escape-unlock listener are pack-1 only (packs 2-6 never call keyboard.lock/unlock)', async () => {
    for (const packId of [2, 3, 4, 5, 6]) {
      const entry = fullscreenFixture({ packId });
      await entry.context.__out;
      await flush();
      assert.equal(entry.calls.request, 1, `pack ${packId} still requests fullscreen`);
      assert.deepEqual(entry.calls.keyLocks, [], `pack ${packId} never locks Escape`);
      assert.deepEqual(entry.calls.notices, [], `pack ${packId} has no error surface`);
      const exit = unlockListenerFixture(packId);
      vm.runInContext('__onFullscreenChange();', exit.context);
      assert.equal(exit.calls.keyUnlocks, 0, `pack ${packId} never unlocks on exit`);
    }
    const packOneEntry = fullscreenFixture({ packId: 1 });
    await packOneEntry.context.__out;
    await flush();
    assert.deepEqual(packOneEntry.calls.keyLocks, [['Escape']], 'pack 1 locks Escape');
    const packOneExit = unlockListenerFixture(1);
    vm.runInContext('__onFullscreenChange();', packOneExit.context);
    assert.equal(packOneExit.calls.keyUnlocks, 1, 'pack 1 unlocks on exit');
  });

  it('no Keyboard Lock API keeps the browser behaviour (no throw)', async () => {
    const calls = { request: 0, notices: [] };
    const sandbox = {
      notify: (message) => { calls.notices.push(String(message)); },
      document: {
        fullscreenElement: null,
        fullscreenEnabled: true,
        exitFullscreen: () => Promise.resolve(),
        addEventListener() {},
        documentElement: {
          requestFullscreen: () => { calls.request += 1; return Promise.resolve(); },
        },
      },
      window: {
        screen: { orientation: { lock: () => Promise.resolve() } },
        navigator: {},
      },
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(`${fnSource('toggleFullscreen')}\nvar __out = toggleFullscreen();`, context);
    await context.__out;
    await flush();
    assert.equal(calls.request, 1);
    assert.deepEqual(calls.notices, []);
  });
});
