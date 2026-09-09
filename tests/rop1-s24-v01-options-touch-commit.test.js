/**
 * S24-V01: the APK options screen has no OK touch control. Its only touch exit
 * is the cancel icon: OptionMenu_checkTouchPoint 0x5a814 ->
 * MainFrame_checkPointCancel 0x4dc94 sends key -16 -> OptionMenu_KeyPressed
 * 0x5b160 jump-table entry 0 (0x5b180) -> OptionMenu_SaveFile 0x5b0bc with the
 * live _iOptionSel, then MenuFrame_SetElementFunc 0x51ee4. The mounted
 * 'options back and commit' control (label/action options-back) is a real
 * pointer over that same zone, so a click there must keep the edits exactly
 * like the canvas touch. The cancel KEYS still restore _iOptBefSel
 * (Approved ROP1-B104).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { followupBrowser } from './helpers/s08-followup-browser.js';

const PROFILE_KEY = 'roomofprey.profile';
const OPTIONS = '[data-menu="native-options-menu"]';

function idle(page) {
  return page.waitForFunction(() => {
    const st = globalThis.s08Menus?.state();
    return st && !st.busy && st.point === null;
  });
}

function settled(page) {
  return page.waitForFunction(() => !globalThis.s08Menus.state().busy);
}

function optionValues(page) {
  return page.evaluate(sel => [...globalThis.document.querySelectorAll(`${sel} button[data-row]`)]
    .map(button => Number(button.getAttribute('data-value'))), OPTIONS);
}

function storedOptions(page) {
  return page.evaluate(([key]) => {
    const raw = globalThis.localStorage.getItem(key);
    return raw ? JSON.parse(raw).options : null;
  }, [PROFILE_KEY]);
}

function centerOf(page, selector) {
  return page.evaluate(sel => {
    const button = globalThis.document.querySelector(sel);
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, selector);
}

async function openOptionsFromMain(page) {
  await page.keyboard.press('5'); // main menu row 1 = 환경설정
  await page.waitForFunction(() => globalThis.s08Menus.state().secondary === 'options' && !globalThis.s08Menus.state().busy);
  await page.waitForFunction(sel => globalThis.document.querySelector(`${sel} button[data-row="0"]`), OPTIONS);
}

test('S24-V01: the mounted options-back pointer commits the edited values', async () => {
  await followupBrowser(async (page, errors) => {
    await page.waitForFunction(() => globalThis.s08Menus.state().screen === 'title' && !globalThis.s08Menus.state().busy);
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.view === 'main' && !globalThis.s08Menus.state().busy);
    await page.keyboard.press('ArrowDown');
    await openOptionsFromMain(page);

    const entry = [5, 0, 0, 3, 0];
    assert.deepEqual(await optionValues(page), entry);
    assert.deepEqual(await storedOptions(page), entry);

    // Row taps are ordinary OptionMenu touch changes (each one already saves).
    // Row 0 is selected: tap cycles 5 -> 0. Rows 1 and 4: first tap selects,
    // second tap cycles 0 -> 1.
    for (const row of [0, 1, 1, 4, 4]) {
      const point = await centerOf(page, `${OPTIONS} button[data-row="${row}"]`);
      assert.ok(point, `option row ${row} control exists`);
      await page.mouse.click(point.x, point.y);
      await idle(page);
    }
    const edited = [0, 1, 0, 3, 1];
    assert.deepEqual(await optionValues(page), edited);
    assert.deepEqual(await storedOptions(page), edited);

    // MainFrame_checkPointCancel 0x4dc94 is the only touch exit; the mounted
    // options-back control is that same zone (option menu mounts no OK control).
    const back = await centerOf(page, `${OPTIONS} button[data-action="options-back"]`);
    assert.ok(back, 'options-back control exists');
    await page.mouse.click(back.x, back.y);
    await page.waitForFunction(() => globalThis.s08Menus.state().secondary === null && !globalThis.s08Menus.state().busy);
    assert.deepEqual(await storedOptions(page), edited, 'the cancel-icon touch stores the edited values');

    // Reopening shows the committed values, not the entry snapshot.
    await openOptionsFromMain(page);
    assert.deepEqual(await optionValues(page), edited);
    assert.deepEqual(await storedOptions(page), edited);

    // The cancel KEY (Escape -> -16) still restores the snapshot taken on open
    // (Approved ROP1-B104; unchanged).
    await page.keyboard.press('ArrowRight'); // 0 -> 5 on row 0
    await settled(page);
    assert.deepEqual(await optionValues(page), [5, 1, 0, 3, 1]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => globalThis.s08Menus.state().secondary === null && !globalThis.s08Menus.state().busy);
    assert.deepEqual(await storedOptions(page), edited, 'the Escape key restores the opened snapshot');
    await openOptionsFromMain(page);
    assert.deepEqual(await optionValues(page), edited);

    assert.deepEqual(errors, []);
  }, { width: 393, height: 873 });
});
