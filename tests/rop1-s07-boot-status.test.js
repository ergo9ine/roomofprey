/** S07-02: enterStartupSplash clears pack-1 #status at native startup.
 * LoadFrame_Render 0x4d574 fills black for load types 2/3 with no text;
 * HandsOnFrame_Render 0x490cc draws two logos with no text; the boot-fetch
 * sentence "자료를 불러오는 중입니다…" exists in neither the ELF nor the VFS.
 * The loading text is a web adaptation only while assets download (S24-08),
 * so the native startup sequence begins with an empty #status. Packs 2-6
 * keep the old text.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fnSource } from './helpers/host-input-source.js';

function runSplash(packId) {
  let removed = 0;
  const bootEl = {
    remove() { removed += 1; },
  };
  const statusEl = { textContent: '자료를 불러오는 중입니다…' };
  const sandbox = {
    document: {
      getElementById: (id) => (id === 'boot-loading' ? bootEl : id === 'status' ? statusEl : null),
    },
    createStartupSplash: () => ({ retired: false }),
    paintStartupLoader: () => {},
    renderer: { invalidate() {} },
    syncChrome: () => {},
    statusEl,
    halt: false,
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`
    var splash = null;
    var splashArt = null;
    var splashTitleReady = false;
    var splashShownThisBoot = false;
    var lastSplashTick = 0;
    var screen = 'loading';
    var titleFrame = 0;
    var titleBlinkTick = 0;
    var lastPanelSig = null;
    var startBtn = { disabled: false };
    var GAME_PACK = { id: ${packId} };
    function gameTouchClock() { return 0; }
    ${fnSource('enterStartupSplash')}
    enterStartupSplash(1);
    var __screen = screen;
  `, context);
  return { removed, status: statusEl.textContent, screen: vm.runInContext('__screen', context) };
}

describe('S07-02 stale boot status', () => {
  it('pack 1: #status is empty when the native splash begins', () => {
    const result = runSplash(1);
    assert.equal(result.removed, 1, 'the boot text is removed');
    assert.equal(result.status, '', 'status line carries nothing the frame shows');
    assert.equal(result.screen, 'splash', 'the splash takes over');
  });

  it('packs 2-6: #status text is kept', () => {
    const result = runSplash(2);
    assert.equal(result.status, '자료를 불러오는 중입니다…', 'packs 2-6 keep the seed text');
  });
});
