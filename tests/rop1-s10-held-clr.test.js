import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { hostContext, loadFunctions, listenerSource } from './helpers/host-input-source.js';
import { resolveMenuAction } from '../src/ui/native-menu.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';

// Execute src/app.js's actual keydown, entry/return owners, menu controller,
// choice controller and VM; only browser painting/audio are omitted.
function choiceHost(pack = 1, { realChrome = false } = {}) {
  const h = makeS05TouchHost({ choice: true, pack }), c = h.c;
  const chrome = [];
  Object.assign(c, {
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    resaveRecoveryModalOwnsInput: () => false, menuAcquireQueue: [], isOrdinaryPopupAckEvent,
    resolveMenuAction, tickDialogueReveal: () => false, focusCanvas() {},
    isNativeActivatableTarget,
    renderer: { invalidate() {} }, closeSecondary() {}, clearMenuDrafts() {},
    MENU_CADENCE_MS: 50, gameTickMs: 33, lastTick: 0,
    ...(realChrome ? {} : {
      toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
    }),
  });
  loadFunctions(c, ['keyActionFor', 'isEditableKeyTarget',
    'keyContextAllows', 'skipEntryAllows', 'handleChoiceKey', 'handleMenuEffect', 'closeNativeMenu',
    'combineInstructionHashKeyRoute']);
  if (realChrome) {
    // Real host chrome seams with observable browser state: the sound
    // toggle flips the hidden button text/aria-pressed and mutes the audio
    // owner; fullscreen issues exactly one requestFullscreen call.
    vm.runInContext(`var muted = false; var playingBgmKey = null; var bgmPlayOk = true;
      var soundBtn = { textContent: '소리 켜짐', attrs: {},
        setAttribute(name, value) { this.attrs[name] = value; } };
      var audioOwner = { setMuted(value) { this.muted = value; },
        snapshot() { return { bgmKey: null, ok: true }; } };
      var fullRequests = 0;
      var document = { fullscreenElement: null, fullscreenEnabled: true,
        documentElement: { requestFullscreen() { fullRequests += 1; return Promise.resolve(); } } };`, c);
    loadFunctions(c, ['toggleSoundMuted', 'toggleFullscreen']);
  }
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`, c);
  return { ...h, chrome, key(extra = {}) {
    const event = { key: 'Escape', code: 'Escape', repeat: false, target: { tagName: 'BODY' },
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  } };
}

test('S10-01 original guest delivers held CLR and alternates the phase9 owners', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 's10-native-input.py'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.deepEqual(native.repeats, ['notebook', 'choice', 'notebook', 'choice', 'notebook']
    .map((owner, repeat) => ({ repeat, owner, phase: 9 })));
  assert.deepEqual(native.closing, [{ phase: 8, owner: true }, { phase: 1, owner: true }]);
});

// onHandleEvent 0x56974..0x56990 forwards each event2 regardless of r2.
// EventMgr_KeyPressed 0x37a2c..0x37a34 opens tab1 and GMenuFrame_KeyPressed
// 0x3b1e4..0x3b1f4 restores the unchanged choice on the next CLR.
test('S10-01 held Escape alternates notebook and unchanged, uncommitted choice', () => {
  const h = choiceHost(), before = h.session.snapshot(), owners = [], prevented = [];
  for (let repeat = 0; repeat < 5; repeat++) {
    const event = h.key({ repeat: repeat > 0 });
    prevented.push(event.defaultPrevented === true);
    owners.push(h.menu.isOpen() ? 'notebook' : 'choice');
    if (h.menu.isOpen()) {
      assert.equal(h.menu.snapshot().tab, 1);
      assert.equal(h.menu.snapshot().choiceRef, true);
    }
    assert.equal(h.session.select.id, before.select.id);
    assert.equal(h.session.select.confirmed, false);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, 9);
    assert.deepEqual(h.session.snapshot().switches, before.switches);
  }
  assert.deepEqual(owners, ['notebook', 'choice', 'notebook', 'choice', 'notebook']);
  assert.deepEqual(prevented, [true, true, true, true, true]);
});

test('S10-01 confirmed phases8..1 and protected host targets still reject CLR', () => {
  for (const phase of [8, 1]) {
    const h = choiceHost(); h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.key({ repeat: true });
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
  }
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true },
    { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const h = choiceHost(); h.key(); h.key({ repeat: true, ...extra });
    assert.equal(h.menu.isOpen(), true);
  }
  const h = choiceHost(); h.key(); h.c.paused = true; h.key({ repeat: true });
  assert.equal(h.menu.isOpen(), true);
});

test('S10-01 notebook repeats retain S11 delivery for pack1 and other-pack guards', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const h = choiceHost(pack); h.menu.open(1, { choiceRef: pack !== 1 });
    h.key({ repeat: true });
    // S11-R2-01 admits pack1 CLR to this fixture's ordinary menu controller;
    // onHandleEvent 0x5698c does not filter it using the repeat count.
    assert.equal(h.menu.isOpen(), pack !== 1);
  }
  const h = choiceHost(); h.key();
  for (const [key, code] of [['m', 'KeyM'], ['f', 'KeyF']]) h.key({ key, code, repeat: true });
  assert.deepEqual(h.chrome, []);
});

// MainActivity.toWipiKey (classes.dex code@0x3d634) returns 0 for
// KEYCODE_M(41)/KEYCODE_F(34); dispatchKeyEvent code@0x3d574 queues only a
// nonzero result, so neither reaches the guest. They are web-shell chrome
// and stay live in every host owner, including the displayed blocking
// choice. The choice itself must not move, confirm, cancel or re-enter a
// notebook.
test('S10-01 pending choice keeps host sound/fullscreen chrome live without touching the choice', () => {
  const h = choiceHost(1, { realChrome: true });
  const before = h.session.snapshot();
  const phaseBefore = h.c.choiceOwner.controller.snapshot().phase;
  h.key({ key: 'm', code: 'KeyM' });
  assert.equal(h.c.soundBtn.textContent, '소리 꺼짐');
  assert.equal(h.c.soundBtn.attrs['aria-pressed'], 'false');
  assert.equal(h.c.audioOwner.muted, true);
  h.key({ key: 'f', code: 'KeyF' });
  assert.equal(h.c.fullRequests, 1, 'one requestFullscreen call');
  const after = h.session.snapshot();
  assert.equal(after.wait, 'select');
  assert.equal(after.select.id, before.select.id);
  assert.equal(after.select.selected, before.select.selected);
  assert.equal(after.select.confirmed, false);
  assert.deepEqual(after.switches, before.switches);
  assert.equal(h.c.choiceOwner.controller.snapshot().selection, before.select.selected);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, phaseBefore);
  assert.equal(h.menu.isOpen(), false, 'M/F never open the reference notebook');
  assert.deepEqual(h.paints, []);
});

test('S10-01 confirmed choice phases 8..1 keep host chrome live and the phase unchanged', () => {
  for (const phase of [8, 4, 1]) {
    const h = choiceHost();
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    const choiceBefore = h.session.snapshot().select;
    h.key({ key: 'm', code: 'KeyM' });
    h.key({ key: 'f', code: 'KeyF' });
    assert.deepEqual(h.chrome, ['sound', 'fullscreen'], `phase ${phase}`);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
    assert.equal(h.session.snapshot().select.id, choiceBefore.id);
    assert.equal(h.session.snapshot().select.confirmedIndex, choiceBefore.confirmedIndex);
  }
});

test('S10-01 packs 2-6 keep their pending-choice M/F behaviour', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = choiceHost(pack);
    const before = h.session.snapshot();
    h.key({ key: 'm', code: 'KeyM' });
    h.key({ key: 'f', code: 'KeyF' });
    assert.deepEqual(h.chrome, [], `pack ${pack}`);
    assert.equal(h.session.snapshot().select.id, before.select.id);
    assert.equal(h.session.snapshot().select.confirmed, false);
  }
});

test('S10-01 title-page M/F chrome control still toggles only the host', () => {
  const chrome = [];
  const context = hostContext(1, {
    screen: 'title', session: null, titleMenu: { state: { view: 'main' } }, splash: null,
    appHidden: false, paused: false, halt: null,
    nativeTitleReturnOwnsInput: () => false, deleteNoticeBodyKeyRoute: () => null,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    minimapController: { isOpen: () => false },
    toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget']);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`, context);
  for (const [key, code] of [['m', 'KeyM'], ['f', 'KeyF']]) {
    keydown({ key, code, repeat: false, target: { tagName: 'BODY' }, preventDefault() {} });
  }
  assert.deepEqual(chrome, ['sound', 'fullscreen']);
  assert.equal(context.titleMenu.state.view, 'main', 'chrome keys never move the title menu');
});

// GMenuFrame_Initialize 0x3b260 selects the menu rate; reference cancel at
// GMenuFrame_KeyPressed 0x3b1f4 reinstalls EventMgr without restoring it in the APK.
test('ROP1-B82: actual choice notebook entry and CLR return restore every selected game period', () => {
  for (const period of [45, 55, 71, 100, 166]) {
    const h = choiceHost(), c = h.c, choice = h.session.select;
    c.gameTickMs = period;
    c.frameLoop = Object.assign(() => {}, { nativeTimer: { period, deadline: 1234 } });
    h.key();
    assert.equal(h.menu.snapshot().choiceRef, true);
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    h.key();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(c.frameLoop.nativeTimer.period, period, `choice return/${period}`);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1234);
    assert.equal(h.session.select, choice);
    assert.equal(choice.confirmed, false);
  }
});
