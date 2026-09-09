// S23-V01: title row 4 (native index 4, 게임종료) opens the local exit
// adapter. MenuFrame_select 0x51f54 jumps index 4 to 0x51f80 (mov r0,#0x1b;
// b MC_knlExit 0x651b8 -> 0x6626c exitApp): the original leaves the task at
// once and never shows a confirmation. The web adapter cannot close the tab,
// so its local instruction/돌아가기 control must stay visible above the
// WebGL presenter canvas, and the native CLR (-16, MainActivity.toWipiKey
// 0x3d634 / MenuFrame_KeyPressed 0x51fdc) must return exactly like the
// button (MainFrame_ShowNotify 0x4e234 then resumes the title timer).
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS23Browser, framePixels, frameDifference } from './helpers/rop1-s23-exit-browser.js';

let browser;
before(async () => { browser = await createS23Browser(); });
after(async () => { await browser?.close(); });

const EXIT_INSTRUCTION = /브라우저 탭은 그대로 열려 있습니다/;

async function openExitPanel(page) {
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => globalThis.s23.state().exit !== null, null, { timeout: 10000 });
  await page.waitForTimeout(120);
  const state = await page.evaluate(() => globalThis.s23.state());
  assert.equal(state.view, 'main');
  assert.equal(state.mainSelected, 4);
  assert.equal(state.exit.hidden, false);
  return state;
}

async function waitForReturn(page, frozenFrame) {
  await page.waitForFunction(() => globalThis.s23.state().exit === null, null, { timeout: 10000 });
  await page.waitForFunction(frame => globalThis.s23.state().frame > frame, frozenFrame, { timeout: 10000 });
  const state = await page.evaluate(() => globalThis.s23.state());
  assert.equal(state.screen, 'title');
  assert.equal(state.view, 'main');
  assert.equal(state.mainSelected, 4);
  assert.equal(await page.evaluate(() => globalThis.s23.exitStageCount()), 0);
  return state;
}

test('S23-V01: the exit panel paints above the WebGL presenter', async () => {
  const { page, errors } = await browser.title();
  try {
    const beforeFrame = await framePixels(page);
    const state = await openExitPanel(page);
    // The visible game image is the WebGL presenter canvas appended after
    // .frame-wrap; it has z-index auto and pointer-events none.
    const presenter = await page.evaluate(() => globalThis.s23.presenter());
    assert.equal(presenter.length, 2);
    assert.deepEqual(presenter.map(entry => entry.zIndex), ['auto', 'auto']);
    assert.deepEqual(presenter.map(entry => entry.pointerEvents), ['auto', 'none']);
    // #native-exit-layer must join the grouped z-index:10 overlay layers;
    // #frame-error stays at 40 above it.
    assert.equal(state.exit.z, '10');
    assert.match(state.exit.instruction, EXIT_INSTRUCTION);
    assert.equal(state.exit.button, '돌아가기');
    const afterFrame = await framePixels(page);
    const difference = frameDifference(beforeFrame, afterFrame);
    // Draw the frozen menu with no panel: pixels are unchanged. With the
    // panel above the presenter the 88% black stage, its instruction text
    // and the button repaint the frame.
    assert.ok(difference.meanAbsolute > 1,
      `exit panel did not paint over the presenter (mean luminance delta ${difference.meanAbsolute.toFixed(3)})`);
    assert.ok(difference.changedFraction > 0.01,
      `exit panel covered too few pixels (${difference.changedFraction.toFixed(4)})`);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test('S23-V01: 돌아가기 and native CLR both return and resume the title', async () => {
  const { page, errors } = await browser.title();
  try {
    // The explicit adapter control returns locally (no tab close, no save
    // delete) and MainFrame_ShowNotify 0x4e234 rearms a fresh 30ms timer.
    let state = await openExitPanel(page);
    const frozenByButton = state.frame;
    await page.locator('button[data-control="exit-return"]').click();
    state = await waitForReturn(page, frozenByButton);

    // A delivered CLR (-16) takes the same return path: MainActivity
    // dispatchKeyEvent 0x3d574 forwards BACK as the native cancel key.
    state = await openExitPanel(page);
    const frozenByClr = state.frame;
    await page.keyboard.press('Escape');
    await waitForReturn(page, frozenByClr);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});
