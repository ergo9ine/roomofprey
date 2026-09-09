// S21-V01: A quick UP then Enter in QuitMenu must confirm row 3 on the live
// QuitMenu owner instead of focusing/activating the covered notebook tab 4.
//
// Native ARM (libroomofprey1.arm32):
// - QuitMenu_OnMsgMenu 0x5b80c: setMenu(_quitMenu, 4, 1, 4) at 0x5b8a8 resets
//   selection to row 0, 0x5b878 loads QuitMenu_KeyPressed 0x5bc00 and 0x5b884
//   installs it via MainFrame_ElementAt 0x4da70; covered GMenuFrame controls
//   no longer own keys.
// - QuitMenu_KeyPressed 0x5bc00: 0x5bc08 QuitMenu_KeyPressForSave 0x5ba1c,
//   0x5bc24 GMenuFrame_isBackGameMenuTab 0x3afbc, 0x5bc34 isOkKey 0x51628.
//   UP (-1) branches at 0x5bc50 to key_UpDown 0x515f0 -> shiftCurSel 0x51570,
//   wrapping [_quitMenu+3] from 0 to 3. OK (-5 / '5') reads [_quitMenu+3] at
//   0x5bc5c and tail-calls QuitMenu_Select 0x5b958 at 0x5bc64.
// - QuitMenu_Select 0x5b958: row 3 jump-table entry 0x5b97c -> 0x5b9a0 calls
//   MX_FSADSetCB 0x696ac (0x5b9ac) and MX_FSADRequest 0x69740 (0x5b9b0), moves
//   5 into r0 at 0x5b9b4, and tail-calls LoadFrame_setLoadWhat 0x4d548 at
//   0x5b9bc (LoadFrame_SetElementFunc 0x4d4ec installs MainFrame_NullKey).

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as secondaryModel from '../src/ui/native-secondary-menu.js';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource } from './helpers/host-input-source.js';
import { followupBrowser } from './helpers/s08-followup-browser.js';

const EXTRA_FNS_SOURCE = [
  'openSecondary',
  'closeSecondary',
  'secondarySignature',
  'syncSecondaryLayer',
  'secondaryKeyCode',
  'secondaryKey',
  'runSecondaryEffect',
  'secondaryCloseReason',
  'secondaryQuitAction',
  'secondaryTouchAt',
  'syncNativeMenuLayer',
  'syncFrameErrorOwnership',
  'handleNativeMenuPointer',
].map((name) => fnSource(name)).join('\n');

function createQuitHost({ pack = 1 } = {}) {
  const h = inventoryHost({ pack });
  const { doc } = menuDocument();
  const createEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = createEl(tag);
    el.inert = false;
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter((cb) => cb !== fn);
    };
    el.querySelector = (selector) => {
      const attributes = [...selector.matchAll(/\[([^=]+)="([^"]+)"\]/g)];
      const visit = (node) => {
        for (const child of node.children ?? []) {
          if (child.tagName === 'BUTTON'
            && attributes.every(([, key, value]) => child.attrs[key] === value)) {
            return child;
          }
          const nested = visit(child);
          if (nested) return nested;
        }
        return null;
      };
      return visit(el);
    };
    return el;
  };
  const frameWrap = doc.createElement('div');
  const frameError = doc.createElement('div');
  frameError.hidden = true;
  const nativeLayer = doc.createElement('div');
  const secLayer = doc.createElement('div');
  secLayer.hidden = true;
  doc.body = doc.createElement('body');
  doc.activeElement = doc.body;
  doc.getElementById = (id) => {
    if (id === 'frame-error') return frameError;
    if (id === 'native-menu-layer') return nativeLayer;
    if (id === 'secondary-menu-layer') return secLayer;
    return null;
  };

  h.menu.close();
  h.menu.open(4);

  let backToTitleCalls = 0;
  Object.assign(h.c, {
    ...secondaryModel,
    document: doc,
    frameWrap,
    nativeMenuLayer: nativeLayer,
    secondaryLayer: secLayer,
    secondaryMount: null,
    secondaryMountSig: null,
    pendingNativeTitleReturn: null,
    lastTick: 1000,
    bgmEnabled: false,
    muted: true,
    ensureNativeMenuLayer: () => nativeLayer,
    ensureSecondaryLayer: () => secLayer,
    mountNativeMenuLayer,
    menuRecipients: () => [],
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    // Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
    quitRowLabels: () => ['게임 복귀', '저장하기', '도움말', '게임 종료'],
    secondarySourceIngame: () => ({
      charStates: new Array(25).fill(0),
      keywordStates: new Array(80).fill(0),
      options: [5, 0, 0, 3, 0],
      endings: [0, 0, 0],
    }),
    stopBgmPlayback() {},
    requestTitlePaint() {},
    focusSecondaryLeaf() {},
    closeNativeMenuSilent() { h.menu.close(); },
    backToTitle() { backToTitleCalls += 1; },
    nativeTitleReturnOwnsInput: () => h.c.pendingNativeTitleReturn !== null,
    syncChrome() {
      h.c.syncNativeMenuLayer();
      h.c.syncSecondaryLayer();
    },
    console,
  });

  vm.runInContext(EXTRA_FNS_SOURCE, h.c);
  h.c.syncChrome();

  const pressKey = (key, extra = {}) => {
    const target = extra.target ?? doc.activeElement ?? doc.body;
    const event = h.send(key, false, { target, ...extra });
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
    secLayer,
    pressKey,
    backToTitleCalls: () => backToTitleCalls,
  };
}

for (const key of ['Enter', ' ']) {
  test(`S21-V01: QuitMenu UP then immediate ${JSON.stringify(key)} confirms row 3 instead of reopening covered tab 4`, () => {
    const h = createQuitHost({ pack: 1 });
    const tab4Before = h.nativeLayer.querySelector('button[data-tab="4"]');
    assert.ok(tab4Before, 'overview tab 4 button is mounted while overview owns input');
    assert.equal(h.doc.activeElement, tab4Before, 'overview initially focuses tab 4');

    assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
    const initialOwner = h.c.secondary.owner;
    const initialOwnerId = initialOwner.id;
    assert.equal(h.c.secondary.kind, 'quit');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.nativeLayer.hidden, true, 'covered overview layer is hidden');
    assert.equal(h.nativeLayer.inert, true, 'covered overview layer is inert');
    assert.equal(h.nativeLayer.contains(h.doc.activeElement), false,
      'covered overview layer does not retain or claim focus when QuitMenu opens');

    h.pressKey('ArrowUp');
    assert.equal(h.c.secondary.owner.id, initialOwnerId, 'UP keeps the same QuitMenu owner');
    assert.equal(h.c.secondary.leaf.selectedIndex, 3, 'UP wraps row 0 to row 3');
    assert.equal(h.nativeLayer.hidden, true);
    assert.equal(h.nativeLayer.inert, true);
    assert.equal(h.nativeLayer.contains(h.doc.activeElement), false,
      'remounting covered overview during UP never auto-focuses tab 4');

    const ev = h.pressKey(key);
    assert.equal(ev.defaultPrevented, true, 'QuitMenu consumes confirm key');
    assert.ok(h.c.pendingNativeTitleReturn, 'row 3 reserves native title return (loadWhat=5)');
    assert.equal(h.c.pendingNativeTitleReturn.secondary.owner.id, initialOwnerId,
      'same QuitMenu owner confirmed row 3 without being recreated at row 0');
  });

  test(`S21-V01: pre-paint covered tab button or secondary button focus still routes ${JSON.stringify(key)} to QuitMenu row 3`, () => {
    for (const which of ['covered-tab', 'secondary-row']) {
      const h = createQuitHost({ pack: 1 });
      assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
      const initialOwnerId = h.c.secondary.owner.id;
      h.pressKey('ArrowUp');
      assert.equal(h.c.secondary.leaf.selectedIndex, 3);

      const forcedFocus = which === 'covered-tab'
        ? h.nativeLayer.querySelector('button[data-tab="4"]')
        : h.secLayer.querySelector('button[data-row="0"]');
      assert.ok(forcedFocus, `located ${which} button`);
      h.doc.activeElement = forcedFocus;

      const ev = h.pressKey(key, { target: forcedFocus });
      assert.equal(ev.defaultPrevented, true, `${which}: raw ${JSON.stringify(key)} prevented default click`);
      assert.ok(h.c.pendingNativeTitleReturn, `${which}: QuitMenu row 3 confirmed`);
      assert.equal(h.c.pendingNativeTitleReturn.secondary.owner.id, initialOwnerId,
        `${which}: QuitMenu was not reopened as a new owner at row 0`);
    }
  });
}

test('S21-V01: QuitMenu save-done notice still mounts visible/non-inert notice-ok focus, and outside chrome focus is preserved', () => {
  const h = createQuitHost({ pack: 1 });
  assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
  assert.equal(h.nativeLayer.inert, true);

  h.menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  h.c.syncChrome();
  const okBtn = h.nativeLayer.querySelector('button[data-menu-action="notice-ok"]');
  assert.ok(okBtn, 'notice-ok mounted while save-done notice holds input');
  assert.equal(h.nativeLayer.hidden, false, 'notice layer is visible');
  assert.equal(h.nativeLayer.inert, false, 'notice layer is interactive');
  assert.equal(h.doc.activeElement, okBtn, 'notice-ok receives focus');

  // Outside host chrome button (not in nativeMenuLayer or secondaryLayer) keeps native button activation.
  h.menu.confirm();
  h.c.syncChrome();
  h.pressKey('ArrowUp');
  const chromeBtn = h.doc.createElement('button');
  let chromeClicks = 0;
  chromeBtn.addEventListener('click', () => { chromeClicks += 1; });
  h.doc.activeElement = chromeBtn;
  const ev = h.pressKey('Enter', { target: chromeBtn });
  assert.notEqual(ev.defaultPrevented, true, 'outside chrome button is not hijacked');
  assert.equal(chromeClicks, 1);
  assert.equal(h.c.pendingNativeTitleReturn, null);
});

test('S21-V01: packs 2-6 keep existing syncNativeMenuLayer handlers and key routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = createQuitHost({ pack });
    assert.equal(h.c.openSecondary('quit', { phase: 'ingame' }), true);
    assert.notEqual(h.nativeLayer.inert, true, `pack ${pack}: inert is pack-1 only`);
    const tab4 = h.nativeLayer.querySelector('button[data-tab="4"]');
    assert.equal(h.doc.activeElement, tab4, `pack ${pack}: mount behavior unchanged`);
  }
});

const browserProbe = `
  globalThis.s21QuitClicks = { nativeMenu: 0, secondary: 0 };
  globalThis.s21AfterUp = null;
  globalThis.document.addEventListener('click', (event) => {
    const nLayer = globalThis.document.getElementById('native-menu-layer');
    const sLayer = globalThis.document.getElementById('secondary-menu-layer');
    if (nLayer && event.target && nLayer.contains(event.target)) globalThis.s21QuitClicks.nativeMenu += 1;
    if (sLayer && event.target && sLayer.contains(event.target)) globalThis.s21QuitClicks.secondary += 1;
  }, true);
  globalThis.window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' && secondary?.kind === 'quit') {
      globalThis.s21AfterUp = globalThis.s21Quit.state();
    }
  });
  globalThis.s21Quit = {
    state: () => {
      const active = globalThis.document.activeElement;
      const nLayer = globalThis.document.getElementById('native-menu-layer');
      const sLayer = globalThis.document.getElementById('secondary-menu-layer');
      return {
        screen,
        request,
        busy: Boolean(pack1FrameDelivery?.busy || paintOwner?.busy?.()),
        titleView: titleMenu?.state?.view ?? null,
        room: session?.snapshot() ?? null,
        menuOpen: nativeMenu?.isOpen?.() ?? false,
        menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
        secondaryKind: secondary?.kind ?? null,
        ownerId: secondary?.owner?.id ?? null,
        selectedRow: secondary?.leaf?.selectedIndex ?? null,
        pendingTitleReturn: pendingNativeTitleReturn !== null,
        nativeHidden: nLayer?.hidden ?? null,
        nativeInert: Boolean(nLayer?.inert),
        clicks: { ...globalThis.s21QuitClicks },
        afterUp: globalThis.s21AfterUp,
        active: active ? {
          tag: active.tagName,
          ariaLabel: active.getAttribute?.('aria-label') ?? null,
          inNativeMenu: nLayer?.contains?.(active) === true,
          inSecondaryMenu: sLayer?.contains?.(active) === true,
        } : null,
      };
    },
  };
`;

test('S21-V01 browser: shipped opening -> map 0 -> notebook QuitMenu quick UP then Enter returns to title main menu', async () => {
  await followupBrowser(async (page, errors) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const s = await page.evaluate(() => globalThis.s21Quit.state());
      if (s.screen === 'game') break;
      await page.keyboard.press('5');
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => globalThis.s21Quit.state().screen === 'game');
    await page.waitForLoadState('networkidle');

    // Reach ordinary map 0 idle room using native '#' (Shift+Digit3) skip across prologue maps 105 and 106.
    for (let i = 0; i < 160; i += 1) {
      const room = await page.evaluate(() => globalThis.s21Quit.state().room);
      if (room?.mapId === 0 && room.status === 'done' && room.wait === null) break;
      await page.keyboard.press('Shift+Digit3');
      await page.waitForTimeout(80);
    }
    assert.equal(await page.evaluate(() => globalThis.s21Quit.state().room?.mapId), 0);
    assert.equal(await page.evaluate(() => globalThis.s21Quit.state().room?.wait), null);

    // Escape opens notebook; ArrowUp wraps to tab 4 (게임 메뉴); Enter opens QuitMenu.
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.menuOpen === true && !s.busy;
    });
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.menuTab === 4 && !s.busy;
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const s = globalThis.s21Quit.state();
      return s.secondaryKind === 'quit' && !s.busy;
    });

    const opened = await page.evaluate(() => globalThis.s21Quit.state());
    assert.equal(opened.selectedRow, 0);
    assert.equal(opened.nativeHidden, true);
    assert.equal(opened.nativeInert, true);
    assert.equal(opened.active?.inNativeMenu, false,
      'covered notebook button does not hold focus when QuitMenu opens');

    // Deliver real browser ArrowUp then immediate Enter with no 180 ms wait.
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');

    await page.waitForFunction(() => globalThis.s21Quit.state().screen === 'title');
    const returned = await page.evaluate(() => globalThis.s21Quit.state());
    assert.equal(returned.afterUp?.ownerId, opened.ownerId, 'UP keeps the initial QuitMenu owner');
    assert.equal(returned.afterUp?.selectedRow, 3, 'UP selects row 3 (게임종료)');
    assert.equal(returned.afterUp?.active?.inNativeMenu, false,
      'UP remount never focuses the covered notebook button before paint');
    assert.equal(returned.clicks.nativeMenu, opened.clicks.nativeMenu,
      'covered notebook button is never clicked by Enter');
    assert.equal(returned.titleView, 'main', 'QuitMenu row 3 returns to the 5-row title main menu');
    assert.equal(returned.secondaryKind, null);
    assert.equal(returned.request, opened.request + 1);
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});
