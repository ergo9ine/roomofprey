/** S07-V01: the empty #panels shell is no named landmark in pack-1 normal play.
 * No native frame shows "게임 메뉴" (the bytes occur in neither
 * libroomofprey1.arm32 nor data.vfs.mp3); HandsOnFrame_Render 0x490cc draws
 * two logos only, TitleFrame_Render 0x5de7c draws "1.0.0" and the touch
 * prompt only. ?inspect=1 diagnostics and packs 2-6 keep the name.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fnSource } from './helpers/host-input-source.js';

function runChrome({ packId, inspect, bare = false, documentMode = 'undefined' }) {
  const button = () => ({
    hidden: false,
    disabled: false,
    tabIndex: 0,
    setAttribute() {},
  });
  const panelsEl = {
    attrs: { 'aria-label': '게임 메뉴' },
    hidden: false,
    removeAttribute(key) { delete this.attrs[key]; },
    setAttribute(key, value) { this.attrs[key] = value; },
    querySelectorAll() { return []; },
  };
  const liveEl = { textContent: 'old', dataset: {} };
  const stats = { lookups: 0, panelSyncs: 0 };
  const sandbox = {
    screen: 'splash',
    titleMenu: null,
    halt: false,
    paused: false,
    lastSnap: null,
    catalogs: null,
    titleBtn: button(),
    startBtn: button(),
    newcycleBtn: button(),
    pauseBtn: button(),
    bagBtn: button(),
    charsBtn: button(),
    keywordsBtn: button(),
    quicksaveBtn: button(),
    minimapBtn: button(),
    nextBtn: button(),
    soundBtn: button(),
    fullBtn: button(),
    liveEl,
    ...(bare ? {} : { panelsEl }),
    INSPECT: inspect,
    GAME_PACK: { id: packId },
    lastPanelSig: null,
    syncPanels() { stats.panelSyncs++; },
    safePopupModel() { return null; },
    dialogueLayout() { return null; },
    pagesForDialogue() { return []; },
    pageIndex: 0,
    revealShown: 0,
    isRoomIdle() { return false; },
    mapTitleText() { return ''; },
    canLeaveToMenu() { return false; },
    canStartNewCycle() { return false; },
    currentProfileSafe() { return null; },
  };
  if (documentMode === 'null') sandbox.document = null;
  else if (documentMode === 'good') {
    sandbox.document = {
      getElementById(name) {
        stats.lookups++;
        assert.equal(name, 'panels');
        return panelsEl;
      },
    };
  } else if (documentMode === 'strict') {
    sandbox.document = {
      getElementById(name) {
        stats.lookups++;
        throw Error(`Unsupported document lookup: ${name}`);
      },
    };
  }
  const context = vm.createContext(sandbox);
  vm.runInContext(`${fnSource('syncChrome')}\nsyncChrome();`, context);
  panelsEl.__stats = stats;
  return panelsEl;
}

describe('S07-V01 empty game-menu landmark', () => {
  it('pack-1 normal play: no "게임 메뉴" landmark while the shell holds no panel', () => {
    const panelsEl = runChrome({ packId: 1, inspect: false });
    assert.equal(panelsEl.attrs['aria-label'], undefined, 'no named landmark');
    assert.equal(panelsEl.hidden, true, 'empty shell out of the tree');
  });

  it('?inspect=1 keeps the diagnostic name', () => {
    const panelsEl = runChrome({ packId: 1, inspect: true });
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'diagnostics keep the name');
  });

  it('packs 2-6 keep the name', () => {
    const panelsEl = runChrome({ packId: 2, inspect: false });
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'packs 2-6 keep the name');
  });

  // Review 4: the S07-V01 block must be self-contained so an extracted
  // syncChrome (test harnesses without the module scope) never throws.
  it('extracted syncChrome without panelsEl or document never throws', () => {
    assert.doesNotThrow(() => runChrome({ packId: 1, inspect: false, bare: true }));
    assert.doesNotThrow(() => runChrome({ packId: 2, inspect: false, bare: true }));
  });

  // Review 5: resolution stays inside GAME_PACK.id === 1, null-safe and
  // best-effort, so packs 2-6 do zero #panels lookups and an extracted
  // pack 2-6 call still reaches syncPanels().
  it('packs 2-6 do zero fallback #panels lookups and still reach syncPanels', () => {
    let panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'good' });
    assert.equal(panelsEl.__stats.lookups, 0, 'pack 2 must not query #panels');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'packs 2-6 keep the name');

    panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'strict' });
    assert.equal(panelsEl.__stats.lookups, 0, 'strict document never queried for pack 2');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');

    panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'null' });
    assert.equal(panelsEl.__stats.lookups, 0, 'null document never dereferenced for pack 2');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');
  });

  it('pack 1 with null or strict document never throws and still reaches syncPanels', () => {
    let panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'null' });
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'null document is safe');

    panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'strict' });
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'throwing lookup is best-effort');

    panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'good' });
    assert.equal(panelsEl.__stats.lookups, 1, 'pack 1 fallback resolves #panels');
    assert.equal(panelsEl.attrs['aria-label'], undefined, 'fallback target loses the name');
  });
});
