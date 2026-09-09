/** S15-02 — the title confirmation screens hit-test their OWN td/T_D_MM page.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - ContinueMenu_OnMsgOpen @0x8c44c: stuSetPage(8) at 0x8c4c0 (the B at
 *     0x8c4c0 jumps to stuSetPage @0x90154); GameInit_OnMsgOpen @0x8c3b4
 *     attaches page 8 at 0x8c428.
 *   - RestartMenu_OnMsgOpen @0x8c57c: stuSetPage(5) at 0x8c5f0.
 *   - RestartQ_OnMsgOpen @0x8c4e4: stuSetPage(6) at 0x8c558.
 *   - StartMenuCommon_checkTouchPoint @0x8c268 (called by
 *     StartMenu_RenderCommon @0x8e9e0 after the draw): act 15000 ->
 *     MainFrame_KeyPressed(-16) at 0x8c324-0x8c328 (the back zones); acts
 *     15001/15002 are the LEFT(예)/RIGHT(아니오) sides of the two-state
 *     _isYesNoLSel cursor (0x8c2b0-0x8c31c: same side -> -5, other -> move).
 *  The declared pages are the shipped td/T_D_MM record; the page-0 acts
 *  15000/15001 belong to the SurveyMain prompt, not these cards.
 *
 *  The adapter is driven through its real phase machine (title -> main menu ->
 *  StartMenu -> confirm) with the real decoded td/ bank.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const LAYOUTS = loadTouchLayouts(SHELL);
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));

function title() {
  const seam = [];
  const adapter = createRoP3TitleAdapter({
    touch: () => LAYOUTS,
    content: () => CONTENT,
    publish: () => {},
    session: {
      titleHasSave: () => true,
      titleActivate: (target) => { seam.push(target); },
      titleReadData: () => ({ hasKg: true, floor: 1, roomTitle: 'room', charName: 'char', timeText: '00:00:00' }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  return { adapter, seam };
}
/** Title_Render's exit -> MainMenu_OnMsgOpen(1); row 0 (StartMenu) opens. */
function toStart(adapter) {
  assert.equal(adapter.handleKey('OK'), 'title-to-menu');
  assert.equal(adapter.handleKey('OK'), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
}
function toContinue(adapter) {
  toStart(adapter);
  assert.equal(adapter.status().startSel, 1, 'saved run: StartMenu cursor opens on 불러오기');
  assert.equal(adapter.handleKey('OK'), 'confirm:continue');
}
function toRestart(adapter) {
  toStart(adapter);
  adapter.handleKey('up'); // 1 -> 0 (처음부터); with a save this opens RestartMenu
  assert.equal(adapter.handleKey('OK'), 'confirm:restart');
}
function toGameInit(adapter) {
  toStart(adapter);
  adapter.handleKey('down'); adapter.handleKey('down'); adapter.handleKey('down'); // 1 -> 4 게임 초기화
  assert.equal(adapter.status().startSel, 4);
  assert.equal(adapter.handleKey('OK'), 'confirm:gameinit');
}

test('S15-02 Continue attaches td/T_D_MM page 8: YES resolves, back zones cancel', () => {
  { // page 8 YES = [49,108) x [271,304) (act 15001).
    const { adapter, seam } = title();
    toContinue(adapter);
    assert.equal(adapter.status().confirmKind, 'continue');
    assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
    adapter.paint();
    assert.deepEqual(seam, ['confirm:continue:yes']);
    assert.equal(adapter.status().phase, 'start');
  }
  { // page 8 right softkey back zone [190,90) x [240,130) (act 15000 -> -16).
    const { adapter, seam } = title();
    toContinue(adapter);
    assert.equal(adapter.handlePointer(210, 110), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().phase, 'start');
    assert.equal(adapter.status().confirmKind, null);
    assert.deepEqual(seam, [], 'a back-zone tap is the -16 cancel, never an answer');
  }
  { // page 8 bottom back strip [0,339) x [240,402) (act 15000).
    const { adapter } = title();
    toContinue(adapter);
    assert.equal(adapter.handlePointer(120, 390), 'touch-pending');
    adapter.paint();
  }
});

test('S15-02 page-0 SurveyMain rects no longer leak into the confirmations', () => {
  const { adapter, seam } = title();
  toContinue(adapter);
  // Page 0's NO rect is [131,190) x [273,306); page 8's NO is
  // [130,189) x [271,304). (189,305) is inside the old rect only.
  assert.equal(adapter.handlePointer(189, 305), 'touch-pending');
  adapter.paint();
  assert.deepEqual(seam, []);
  // The same pixel IS a page-0 NO hit: the two-tap cursor rule would have
  // moved the selection (the defect this pins).
  const page0 = LAYOUTS['td/T_D_MM'].pages[0];
  const hit0 = page0.zones.find((z) => 189 - page0.originX >= z.x1 && 189 - page0.originX < z.x2
    && 305 - page0.originY >= z.y1 && 305 - page0.originY < z.y2);
  assert.equal(hit0?.act, 15001, 'fixture sanity: the old page-0 NO rect covers the pixel');
});

test('S15-02 Restart (page 5) and the RestartQ warning (page 6) use their own pages', () => {
  { // RestartMenu_OnMsgOpen @0x8c5f0 page 5; its back zone is act 15000.
    const { adapter } = title();
    toRestart(adapter);
    assert.equal(adapter.handlePointer(210, 110), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().phase, 'start');
  }
  { // page 5 YES [48,107) x [272,305); initial _isYesNoLSel = 0 -> move, then resolve.
    const { adapter, seam } = title();
    toRestart(adapter);
    assert.equal(adapter.handlePointer(80, 280), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.handlePointer(80, 280), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().confirmKind, 'restartQ');
    // RestartQ page 6 YES [40,99) x [254,287) (ignored while page 0 was used).
    assert.equal(adapter.handlePointer(80, 260), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.handlePointer(80, 260), 'touch-pending');
    adapter.paint();
    assert.deepEqual(seam, ['confirm:restart:save']);
  }
});

test('S15-02 GameInit attaches page 8 as well', () => {
  const { adapter, seam } = title();
  toGameInit(adapter);
  // GameInit_OnMsgOpen @0x8c3c0 stores _isYesNoLSel = 0: the first YES tap
  // moves the cursor, the second resolves (page 8 act 15001 @0x8c2f4).
  assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
  adapter.paint();
  assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
  adapter.paint();
  assert.deepEqual(seam, ['confirm:gameinit:save']);
});
