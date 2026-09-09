import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import { appSource } from './helpers/s07-host.js';

// classes.dex onWindowFocusChanged code_item0x3dacc: invoke-super at
//0x3dadc, if-eqz at0x3dae2, enterImmersiveMode at0x3dae6, return0x3daec.
// Neither visible focus change calls the guest's ShowNotify.
test('S21-07: visible focus gain leaves Continue C0 clock ownership untouched', () => {
  const point = appSource.indexOf('let bgmHiddenLive = false;');
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && n.start < point && n.end > point);
  assert.ok(block);
  const windowListeners = new Map(), receipt = {};
  const c = { GAME_PACK: { id: 1 }, screen: 'game', lastSnap: { wait: 'dialogue' },
    retainedNativePlaytimePaused: true, retainedNativePlaytimeAnchor: 1000,
    pendingCheckpointPlaytimeResume: receipt, lastPlaytimeTick: 1000,
    document: { hidden: false, addEventListener() {} },
    window: { addEventListener: (type, fn) => windowListeners.set(type, fn) },
    shouldSkipVisibleBlurForFocusLoss: () => true, gameTouchClock: () => 2000,
    resumeTimerAfterAppShow() {}, mg: null, paused: false,
  };
  vm.runInNewContext(appSource.slice(block.start, block.end), c);
  windowListeners.get('focus')();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.pendingCheckpointPlaytimeResume, receipt);
  assert.equal(c.lastPlaytimeTick, 1000);
});
