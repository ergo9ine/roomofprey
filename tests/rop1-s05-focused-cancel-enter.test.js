// S05-01 / S06-V01: Focused notebook Cancel button must not convert Enter/Space
// from native OK into Cancel.
//
// Native ground truth:
// - MainActivity.dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634 (classes.dex):
//   KEYCODE_ENTER (66) maps through toWipiKey at 0x3d64a..0x3d64e to 0x3d6b4,
//   which returns -5 (native OK). dispatchKeyEvent at 0x3d5ae..0x3d5e2 queues
//   event 2 (key-DOWN) with key -5. There is no DOM focus concept in native APK.
//   Space is the accepted web platform alias for that same OK key.
// - MainFrame_KeyPressed 0x4d924:
//   0x4d934..0x4d93c forwards the unmodified key to the installed callback.
// - GMenuFrame_KeyPressed 0x3b144:
//   0x3b1b8 compares key with -5 (cmn r4, #5 -> 0xe3740005);
//   0x3b1c0..0x3b1d0 reads current tab from _gameMenu+3 (0x3b1c8 -> 0xe1d300d3)
//   and tail-calls GMenuFrame_select 0x3b0a8 (0x3b1d0 -> 0xeaffffb4).
//   Only -16 (0x3b1b0 -> 0xe3740010) branches to the cancel arm at 0x3b1e4..0x3b1fc.
// - GMenuFrame_select 0x3b0a8:
//   Current tab 0 at 0x3b0dc..0x3b0e0 tail-calls ItemMenu_OnMsgOpen(1).
//
// Port rule:
// In Pack 1, when the notebook menu is open and a transparent overlay control
// (such as the overview Cancel button) holds focus, Enter and Space key-DOWN
// must be routed through keyActionFor (nativeMenuConfirm) to deliver the native OK
// to the live menu owner, opening the current tab (for tab 0, entering item leaf)
// and preventing the browser's default button activation (which would otherwise
// click Cancel and close the notebook). Genuine host buttons outside the game
// image retain their own browser button activation.

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { initOverviewPresentation, overviewKeyboardTabChange } from '../src/render/native-menu-overview.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource, loadFunctions } from './helpers/host-input-source.js';
import { followupBrowser } from './helpers/s08-followup-browser.js';

// ARM32 instruction words at GMenuFrame_KeyPressed (0x3b1b0..0x3b1d0):
// 0x3b1b0: cmn r4, #0x10         -> 0xe3740010 (compare with -16 / CLR)
// 0x3b1b4: beq #0x3b1e4          -> 0x0a00000a (branch to cancel handler)
// 0x3b1b8: cmn r4, #5            -> 0xe3740005 (compare with -5 / OK)
// 0x3b1bc: bne #0x3b170          -> 0x1affffeb (branch if not OK)
// 0x3b1c0: ldr r2, [pc, #0x3c]   -> 0xe59f203c (load offset)
// 0x3b1c4: ldr r3, [r3, r2]      -> 0xe7933002 (load _gameMenu base)
// 0x3b1c8: ldrsb r0, [r3, #3]    -> 0xe1d300d3 (load selected tab from _gameMenu+3)
// 0x3b1cc: pop {r4, r5, r6, lr}  -> 0xe8bd4070 (restore registers)
// 0x3b1d0: b #0x3b0a8            -> 0xeaffffb4 (tail-call GMenuFrame_select)
const gmenuKeyBytes = Buffer.from('100074e30a00000a050074e3ebffff1a3c209fe5023093e7d300d3e17040bde8b4ffffea', 'hex');

test('S05-01 native ARM words: GMenuFrame_KeyPressed delivers -5 to GMenuFrame_select with no focus guard', () => {
  assert.equal(gmenuKeyBytes.readUInt32LE(0), 0xe3740010);  // cmn r4, #0x10 (-16)
  assert.equal(gmenuKeyBytes.readUInt32LE(4), 0x0a00000a);  // beq to cancel
  assert.equal(gmenuKeyBytes.readUInt32LE(8), 0xe3740005);  // cmn r4, #5 (-5 / OK)
  assert.equal(gmenuKeyBytes.readUInt32LE(24), 0xe1d300d3); // ldrsb r0, [r3, #3]
  assert.equal(gmenuKeyBytes.readUInt32LE(32), 0xeaffffb4); // b #0x3b0a8 (GMenuFrame_select)
});

function createOverviewHost({ pack = 1, tab = 0 } = {}) {
  const h = inventoryHost({ pack });
  const { doc, layer: nativeLayer } = menuDocument();
  nativeLayer.nodeType = 1;

  // Strict DOM Node.prototype.contains behavior: throws TypeError if argument is not a DOM Node
  const originalContains = nativeLayer.contains.bind(nativeLayer);
  nativeLayer.contains = function(node) {
    if (!node || typeof node.nodeType !== 'number') {
      throw new TypeError("Failed to execute 'contains' on 'Node': parameter 1 is not of type 'Node'.");
    }
    return originalContains(node);
  };

  const createEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = createEl(tag);
    el.nodeType = 1;
    return el;
  };

  const hostButton = doc.createElement('button');
  hostButton.setAttribute('id', 'btn-host');

  // Close initial leaf opened by inventoryHost, open requested tab in overview
  h.menu.close();
  h.menu.open(tab);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().leaf, false);
  assert.equal(h.menu.snapshot().tab, tab);

  let secondaryOpened = null;
  Object.assign(h.c, {
    document: doc,
    nativeMenuLayer: nativeLayer,
    ensureNativeMenuLayer: () => nativeLayer,
    syncFrameErrorOwnership() {},
    mountNativeMenuLayer,
    menuRecipients: () => [],
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    overviewPresentation: initOverviewPresentation(),
    overviewKeyboardTabChange,
    openSecondary: (kind) => { secondaryOpened = kind; return true; },
    console,
  });

  loadFunctions(h.c, ['overviewPresentationOnKeyboardTabChange']);
  vm.runInContext([
    fnSource('syncNativeMenuLayer'),
    fnSource('itemMenuRenderPoint'),
    fnSource('handleNativeMenuPointer'),
  ].join('\n'), h.c);

  h.c.syncNativeMenuLayer();

  const cancelBtn = nativeLayer.children.find(c => c.attrs?.['data-menu-action'] === 'cancel');
  assert.ok(cancelBtn, 'Cancel button exists in nativeMenuLayer');

  const pressKey = (key, extra = {}) => {
    const target = extra.target ?? doc.activeElement ?? doc.body;
    const event = h.send(key, false, { target, ...extra });
    // The real browser default button click activation, if keydown did not prevent it
    if (!event.defaultPrevented && target && typeof target.fire === 'function'
      && (key === 'Enter' || key === ' ') && target.tagName === 'BUTTON' && !target.disabled) {
      target.fire('click', { detail: 0 });
    }
    return event;
  };

  return {
    ...h,
    doc,
    nativeLayer,
    cancelBtn,
    hostButton,
    pressKey,
    secondaryOpened: () => secondaryOpened,
  };
}

for (const key of ['Enter', ' ']) {
  test(`S05-01 focused notebook Cancel button delivers native OK on ${JSON.stringify(key)} without converting into Cancel`, () => {
    const h = createOverviewHost({ pack: 1, tab: 0 });
    h.doc.activeElement = h.cancelBtn;

    const ev = h.pressKey(key, { target: h.cancelBtn });

    assert.equal(ev.defaultPrevented, true, `${key} key-DOWN must call preventDefault to stop browser Cancel activation`);
    assert.equal(h.menu.isOpen(), true, 'menu must remain open');
    assert.equal(h.menu.snapshot().leaf, true, 'delivering native OK must open the tab 0 item leaf');
    assert.equal(h.menu.snapshot().tab, 0);
  });

  test(`S05-01 focused notebook Cancel button on tab 1 delivers native OK on ${JSON.stringify(key)} without closing overview`, () => {
    const h = createOverviewHost({ pack: 1, tab: 1 });
    h.doc.activeElement = h.cancelBtn;

    const ev = h.pressKey(key, { target: h.cancelBtn });

    assert.equal(ev.defaultPrevented, true);
    assert.equal(h.menu.isOpen(), true, 'menu must not close on Enter/Space');
    assert.equal(h.secondaryOpened(), 'char', 'tab 1 confirm opens character secondary');
  });
}

test('S05-01 focused notebook Cancel button still allows Escape to cancel cleanly', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  h.doc.activeElement = h.cancelBtn;

  const ev = h.pressKey('Escape', { target: h.cancelBtn });

  assert.equal(ev.defaultPrevented, true);
  assert.equal(h.menu.isOpen(), false, 'native CLR (Escape) closes the notebook');
});

test('S05-01 focused notebook Cancel button allows ArrowDown/ArrowUp to move tab selection', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  h.doc.activeElement = h.cancelBtn;

  h.pressKey('ArrowDown', { target: h.cancelBtn });
  assert.equal(h.menu.snapshot().tab, 1, 'ArrowDown moves selection from tab 0 to tab 1');

  h.pressKey('ArrowUp', { target: h.cancelBtn });
  assert.equal(h.menu.snapshot().tab, 0, 'ArrowUp moves selection from tab 1 back to tab 0');
});

test('S05-01 genuine host buttons outside the game image keep their own activation', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  let hostClicks = 0;
  h.hostButton.addEventListener('click', () => { hostClicks += 1; });
  h.doc.activeElement = h.hostButton;

  for (const key of ['Enter', ' ']) {
    const ev = h.pressKey(key, { target: h.hostButton });
    assert.notEqual(ev.defaultPrevented, true, `host button ${key} must not be prevented by game`);
    assert.equal(h.menu.isOpen(), true, 'menu remains open');
    assert.equal(h.menu.snapshot().leaf, false, 'overview did not confirm');
  }
  assert.equal(hostClicks, 2, 'host button received both clicks');
});

test('S05-01 non-DOM replay focus sentinel { tagName: "" } is rejected before nativeMenuLayer.contains', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  assert.equal(h.nativeLayer.isConnected, true);

  assert.doesNotThrow(() => {
    h.send('Enter', false, {
      activeElement: { tagName: '' },
      target: h.doc.body,
    });
  });
});

const browserProbe = `
  globalThis.s05OverviewClicks = { cancel: 0, tab: 0 };
  globalThis.document.addEventListener('click', (event) => {
    const nLayer = globalThis.document.getElementById('native-menu-layer');
    if (nLayer && event.target && nLayer.contains(event.target)) {
      const action = event.target.getAttribute?.('data-menu-action');
      if (action === 'cancel') globalThis.s05OverviewClicks.cancel += 1;
      if (action === 'tab') globalThis.s05OverviewClicks.tab += 1;
    }
  }, true);
  globalThis.s05Overview = {
    state: () => {
      const active = globalThis.document.activeElement;
      const nLayer = globalThis.document.getElementById('native-menu-layer');
      return {
        screen,
        request,
        busy: Boolean(pack1FrameDelivery?.busy || paintOwner?.busy?.()),
        room: session?.snapshot() ?? null,
        menuOpen: nativeMenu?.isOpen?.() ?? false,
        menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
        menuLeaf: nativeMenu?.snapshot?.()?.leaf ?? null,
        clicks: { ...globalThis.s05OverviewClicks },
        active: active ? {
          tag: active.tagName,
          action: active.getAttribute?.('data-menu-action') ?? null,
          outline: globalThis.window.getComputedStyle(active).outlineStyle,
          inNativeMenu: nLayer?.contains?.(active) === true,
        } : null,
      };
    },
  };
`;

test('S05-01 browser: shipped opening -> map 0 -> Escape opens notebook -> Tab to Cancel -> Enter opens tab 0 leaf', async () => {
  await followupBrowser(async (page, errors) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const s = await page.evaluate(() => globalThis.s05Overview.state());
      if (s.screen === 'game') break;
      await page.keyboard.press('5');
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => globalThis.s05Overview.state().screen === 'game');
    await page.waitForLoadState('networkidle');

    // Reach ordinary map 0 idle room using native '#' (Shift+Digit3) skip across prologue maps 105 and 106.
    for (let i = 0; i < 160; i += 1) {
      const room = await page.evaluate(() => globalThis.s05Overview.state().room);
      if (room?.mapId === 0 && room.status === 'done' && room.wait === null) break;
      await page.keyboard.press('Shift+Digit3');
      await page.waitForTimeout(80);
    }
    assert.equal(await page.evaluate(() => globalThis.s05Overview.state().room?.mapId), 0);
    assert.equal(await page.evaluate(() => globalThis.s05Overview.state().room?.wait), null);

    // Escape opens notebook overview at tab 0
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const s = globalThis.s05Overview.state();
      return s.menuOpen === true && s.menuLeaf === false && !s.busy;
    });

    const overview = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(overview.menuOpen, true);
    assert.equal(overview.menuTab, 0);
    assert.equal(overview.menuLeaf, false);

    // Press Tab repeatedly until Cancel button is focused
    for (let t = 0; t < 10; t += 1) {
      const act = await page.evaluate(() => globalThis.s05Overview.state().active);
      if (act?.action === 'cancel') break;
      await page.keyboard.press('Tab');
      await page.waitForTimeout(50);
    }

    const cancelFocused = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(cancelFocused.active?.action, 'cancel', 'Cancel button is focused');
    assert.equal(cancelFocused.active?.outline, 'none', 'focused button retains outline:none');

    // Press Enter while Cancel is focused: must open tab 0 leaf, not close menu!
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const s = globalThis.s05Overview.state();
      return s.menuLeaf === true && !s.busy;
    });

    const leafOpened = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(leafOpened.menuOpen, true, 'menu remains open');
    assert.equal(leafOpened.menuTab, 0, 'tab 0 is active');
    assert.equal(leafOpened.menuLeaf, true, 'item leaf is opened');
    assert.equal(leafOpened.clicks.cancel, 0, 'Cancel button was never clicked');
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});
