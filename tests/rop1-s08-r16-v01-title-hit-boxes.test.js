/**
 * S08-V01 / Approved ROP1-B136 (S08-01): complete strict upper bounds
 * (x < rx + w, y < ry + h) for Pack-1 title-side menu hit zones in the live
 * browser host (src/app.js -> buildTitleMenu -> mountNativeTitleMenu ->
 * eventLogicalPoint -> drawTitle / commitPaint / beginConfirmRender).
 *
 * Native citations (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db68 & MainFrame_isPointInLine 0x4db1c:
 *   APK includes both upper edges (x <= zx + w, y <= zy + h).
 * - MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
 *   5 rows at (0, 99 + 37*i, 240, 30) from MenuFrame_Initialize 0x52258..0x52264
 *   and MenuFrame_Render 0x5218c..0x52198.
 * - NewGame_checkTouchPoint 0x59e70 -> Menu_ProcessTouchMenuList 0x51c64:
 *   cancel (188, 368, 50, 30) then 3 rows at (0, 136 + 37*i, 240, 30) from
 *   NewGame_SetElementFunc 0x59f08..0x59f14 and NewGame_Render 0x5a410 / 0x5a504..0x5a510.
 * - NewGameSub_checkTouchPoint 0x59744..0x598b0 -> MainFrame_checkPointCancel
 *   0x4dc94, MainFrame_checkPointSelectList 0x4dd04, MainFrame_checkPointSelectTwo
 *   0x4dda0: fresh options (65, 252, 55, 25) and (120, 252, 55, 25) share x=120.
 * - EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30 with
 *   KeywordMenu_OnMsgOpen 0x4cee4..0x4cef4 12x14 cell extent at (65, 120), pitch 22x20.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { followupBrowser, downWhenIdle } from './helpers/s08-followup-browser.js';

async function tapLogical(page, lx, ly, pointerId) {
  const client = await page.evaluate(({ lx, ly }) => {
    const canvas = globalThis.document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((lx + 0.5) * rect.width) / 240,
      y: rect.top + ((ly + 0.5) * rect.height) / 400,
    };
  }, { lx, ly });
  const pressed = await downWhenIdle(page, client.x, client.y, pointerId);
  assert.deepEqual(pressed.point, { x: lx, y: ly });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s08Menus.state();
    return st.frame !== startFrame && !st.busy;
  }, pressed.state.frame);
  const releaseFrame = await page.evaluate(({ x, y, id }) => {
    const frame = globalThis.s08Menus.state().frame;
    globalThis.s08Menus.release(x, y, id);
    return frame;
  }, { x: client.x, y: client.y, id: pointerId });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s08Menus.state();
    return st.frame !== startFrame && !st.busy;
  }, releaseFrame);
  return page.evaluate(() => globalThis.s08Menus.state());
}

test('S08-V01 / Approved ROP1-B136: live Pack-1 title host enforces strict upper bounds across MenuFrame, NewGame, fresh confirm, EndMenu, and cancel zones', async () => {
  await followupBrowser(async (page, errors) => {
    let pid = 101;

    // 1. TitleFrame splash AnyPointOK (0x5e1e8 / 0x4daf0) remains unchanged after gate opens.
    const afterDismiss = await tapLogical(page, 200, 350, pid++);
    if (afterDismiss.title?.view !== 'main') {
      await page.waitForFunction(() => {
        const st = globalThis.s08Menus.state();
        return st.title?.view === 'main' && !st.busy;
      });
    }

    // 2. MenuFrame main row 0 ([0, 99, 240, 30]): y=128 activates row 0 -> 'new'.
    // Approved ROP1-B213 (S05-T06): the selected row 0 paints the frame-12 label
    // down to y134, so y129 now confirms row 0. The native strict upper bound
    // is verified on the unselected row 1 (ends y165).
    let st = await tapLogical(page, 120, 166, pid++);
    assert.equal(st.title?.view, 'main', 'main row 1 rejects old inclusive bottom edge y=166');
    assert.equal(st.title?.mainSelected, 0);

    st = await tapLogical(page, 120, 167, pid++);
    assert.equal(st.title?.view, 'main', 'inter-row gap y=167 stays inert');
    assert.equal(st.title?.mainSelected, 0);

    st = await tapLogical(page, 120, 128, pid++);
    assert.equal(st.title?.view, 'new', 'last interior row y=128 activates main row 0');
    assert.equal(st.title?.newSelected, 0);

    // 3. NewGame row 0 ([0, 136, 240, 30]) & CANCEL_TOUCH_RECT ([188, 368, 50, 30]):
    // Approved ROP1-B213 (S05-T06): the selected new row 0 tail reaches y173, so
    // the strict bound is checked on the unselected row 1 (ends y202); y=165
    // opens fresh confirmation.
    st = await tapLogical(page, 120, 203, pid++);
    assert.equal(st.title?.view, 'new', 'NewGame row 1 rejects old inclusive bottom edge y=203');
    assert.equal(st.title?.newSelected, 0);

    st = await tapLogical(page, 200, 398, pid++);
    assert.equal(st.title?.view, 'new', 'CANCEL_TOUCH_RECT rejects old inclusive bottom edge y=398');

    st = await tapLogical(page, 120, 165, pid++);
    assert.equal(st.title?.view, 'confirm', 'last interior row y=165 opens fresh confirmation');
    assert.equal(st.title?.confirm?.kind, 'fresh');
    assert.equal(st.title?.confirm?.sel, 0);

    // 4. Fresh confirmation ([[65, 252, 55, 25], [120, 252, 55, 25]]):
    // With sel=0 (Yes), shared x=120 belongs to option 1 (No) instead of confirming Yes.
    st = await tapLogical(page, 120, 260, pid++);
    assert.equal(st.screen, 'title', 'shared x=120 does not confirm Yes into loader6');
    assert.equal(st.title?.view, 'confirm');
    assert.equal(st.title?.confirm?.sel, 1, 'shared x=120 selects option 1 (No)');

    st = await tapLogical(page, 119, 260, pid++);
    assert.equal(st.title?.view, 'confirm');
    assert.equal(st.title?.confirm?.sel, 0, 'x=119 still hits option 0 (Yes)');

    st = await tapLogical(page, 237, 397, pid++);
    assert.equal(st.title?.view, 'new', 'last interior pixel (237, 397) of CANCEL_TOUCH_RECT cancels confirm');

    // 5. Open EndMenu via NEW_TOUCH_RECTS[2] ([0, 210, 240, 30]) at last interior row y=239
    // (after verifying y=240 is rejected).
    st = await tapLogical(page, 120, 240, pid++);
    assert.equal(st.title?.newSelected, 0, 'NewGame row 2 rejects y=240');

    st = await tapLogical(page, 120, 239, pid++);
    assert.equal(st.title?.newSelected, 2, 'NewGame row 2 selects at y=239');
    st = await tapLogical(page, 120, 239, pid++);
    assert.equal(st.title?.view, 'endings', 'second tap at y=239 opens EndMenu');
    assert.equal(st.title?.endingSelected, 0);

    // 6. EndMenu cell 1 ([87, 120, 12, 14]): far edges (99, 133) and (87, 134) are rejected;
    // last interior corner (98, 133) selects cell 1; (237, 397) cancels back to 'new'.
    st = await tapLogical(page, 99, 133, pid++);
    assert.equal(st.title?.endingSelected, 0, 'ending cell 1 rejects right edge x=99');

    st = await tapLogical(page, 87, 134, pid++);
    assert.equal(st.title?.endingSelected, 0, 'ending cell 1 rejects bottom edge y=134');

    st = await tapLogical(page, 98, 133, pid++);
    assert.equal(st.title?.endingSelected, 1, 'ending cell 1 accepts last interior corner (98, 133)');

    st = await tapLogical(page, 237, 397, pid++);
    assert.equal(st.title?.view, 'new', 'EndMenu cancel accepts (237, 397)');
    assert.deepEqual(errors, []);
  }, { width: 360, height: 600, dpr: 1 });
});
