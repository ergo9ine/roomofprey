// S08-01 title Options/Help leaf: the first Enter/Space after opening the
// leaf must reach the native owner, not the auto-focused DOM button.
//
// Native: OptionMenu_KeyPressed 0x5b160 jump table 0x5b180 routes key -5
// (OK, index 11) and '5' (0x35, index 69) to 0x5b31c: OptionMenu_SaveFile
// 0x5b0bc then, with _bInGame == 0, tail-call MenuFrame_SetElementFunc
// 0x51ee4 at 0x5b348 (leaf closes). HelpMenu_KeyPressed 0x4a0dc routes
// -5/0x35/-16 to 0x4a13c and, with _bInGame == 0, calls 0x51ee4 at
// 0x4a1b0 (leaf closes); topics move only on -3/-4/'4'/'6'. The Android
// host converts KEYCODE_ENTER to -5 (MainActivity.toWipiKey, dex 0x3d634)
// and has no DOM focus concept, so the first Enter/Space always reaches
// that native handler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { followupBrowser } from './helpers/s08-followup-browser.js';

const probe = `
  // A native OK is delivered as a key; it must never also become the
  // browser's activation click on the auto-focused leaf button.
  globalThis.s08LeafClicks = 0;
  globalThis.document.addEventListener('click', (event) => {
    const layer = globalThis.document.getElementById('secondary-menu-layer');
    if (layer && event.target && layer.contains(event.target)) globalThis.s08LeafClicks += 1;
  }, true);
  globalThis.s08Leaf = {
    state: () => ({
      screen,
      titleView: titleMenu?.state?.view ?? null,
      mainSelected: titleMenu?.state?.mainSelected ?? null,
      secondary: secondary?.kind ?? null,
      phase: secondary?.phase ?? null,
      selectedRow: secondary?.leaf?.selectedRow ?? null,
      values: secondary?.leaf?.values ? [...secondary.leaf.values] : null,
      topic: secondary?.leaf?.topic ?? null,
      options: currentProfileSafe()?.options ? [...currentProfileSafe().options] : null,
      stored: (() => {
        try {
          return JSON.parse(globalThis.localStorage.getItem('roomofprey.profile'))?.options ?? null;
        } catch { return null; }
      })(),
      clicks: globalThis.s08LeafClicks,
      active: globalThis.document.activeElement ? {
        tag: globalThis.document.activeElement.tagName,
        action: globalThis.document.activeElement.getAttribute?.('data-action') ?? null,
        row: globalThis.document.activeElement.getAttribute?.('data-row') ?? null,
        inLayer: globalThis.document.getElementById('secondary-menu-layer')
          ?.contains?.(globalThis.document.activeElement) === true,
      } : null,
    }),
  };
`;

async function toTitleMain(page) {
  await page.waitForFunction(() => globalThis.s08Leaf?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s08Leaf.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(150);
  }
  assert.fail('title did not hand off to the main menu');
}

const cases = [
  { kind: 'options', title: '환경설정', downs: 1 },
  { kind: 'help', title: '도움말', downs: 2 },
];

for (const { kind, title, downs } of cases) {
  test(`S08-01 ${title}: first Enter and Space close the title leaf as native OK`, async () => {
    await followupBrowser(async (page, errors) => {
      await toTitleMain(page);
      for (const key of ['Enter', ' ']) {
        // The leaf close restores the retained main selection; normalize to
        // row 0 through the production arrow keys before opening again.
        for (let guard = 0; guard < 5; guard += 1) {
          const selected = await page.evaluate(() => globalThis.s08Leaf.state().mainSelected);
          if (selected === 0) break;
          await page.keyboard.press('ArrowUp');
        }
        for (let i = 0; i < downs; i += 1) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('5');
        await page.waitForFunction(k => globalThis.s08Leaf.state().secondary === k, kind);
        await page.waitForFunction(() => globalThis.s08Leaf.state().active?.inLayer === true);
        const before = await page.evaluate(() => globalThis.s08Leaf.state());
        assert.equal(before.titleView, 'main');
        assert.equal(before.mainSelected, downs, 'main selection moved to the leaf row');
        assert.equal(before.phase, 'nogame');
        assert.equal(before.active.tag, 'BUTTON', 'the leaf auto-focuses its first control');
        if (kind === 'options') {
          assert.equal(before.selectedRow, 0);
          assert.equal(before.active.row, '0');
        } else {
          assert.equal(before.active.action, 'help-topic-left');
        }
        // Browser keydown on the focused leaf button. Native has no focus;
        // ENTER is -5 and must close (0x5b348 / 0x4a1b0), never click the
        // button (which would cycle Sound / move to the previous topic).
        await page.keyboard.press(key);
        await page.waitForTimeout(600);
        const after = await page.evaluate(() => globalThis.s08Leaf.state());
        assert.equal(after.secondary, null,
          `${title} ${JSON.stringify(key)} closes the leaf; active=${JSON.stringify(after.active)}`);
        assert.equal(after.titleView, 'main');
        assert.equal(after.mainSelected, before.mainSelected);
        assert.deepEqual(after.options, before.options,
          `${title} native OK only saves; it never edits a row`);
        assert.deepEqual(after.stored, before.stored,
          `${title} native OK never persists a row edit (the focused button is not clicked)`);
        assert.equal(after.clicks, before.clicks,
          `${title} ${JSON.stringify(key)} must not activate the focused DOM button`);
        if (kind === 'options') {
          assert.deepEqual(after.options, before.values, 'option values stay exactly as opened');
        }
      }
      assert.deepEqual(errors, []);
    }, { extraProbe: probe });
  });
}
