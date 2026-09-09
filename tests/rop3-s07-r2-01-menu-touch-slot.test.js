/**
 * S07-R2-01: Main/start/confirmation/quit menu taps bypass the native render-tail input slot
 *
 * Native references:
 *   MainFrame_setTouchPoint @0x6e0f4: 0x6e118..0x6e130 retains first point while pointX > 0.
 *   MainFrame_PointPress @0x6e464: stuOnEvent @0x8fc5c before installed PointPress handler.
 *   MainMenu_Render @0x70c4c: tail 0x70edc..0x70efc calls MainMenu_checkTouchPoint @0x70bf0.
 *   StartMenu_Render @0x8ebb8: 0x8ebd8 returns unless paper motion == 0x11; touch tail at 0x8ed54..0x8ed68.
 *   StartMenu_RenderCommon @0x8e9e0: gate @0x8ea00, tail @0x8eae8 branches to StartMenuCommon_checkTouchPoint.
 *   QuitMenu_Render @0x6f8fc: tail @0x6fad8 branches to checkTouchPoint @0x6faec.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { loadShellTexts } from '../src/resources/rop3/texts.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const shell = JSON.parse(fs.readFileSync(SHELL, 'utf8'));
const layouts = loadTouchLayouts(shell);
const texts = loadShellTexts(shell);

test('S07-R2-01: Two taps between main menu frames move row 0 to row 1 once; Help is not opened', async () => {
  const targets = [];
  let currentSel = 0;
  let paintedCount = 0;

  const titleNative = {
    paint: () => {},
    key: () => {},
    paintMenu: (curSel) => {
      paintedCount += 1;
      currentSel = curSel;
      return { painted: true };
    },
    resetMenu: () => {},
  };

  const adapter = createRoP3TitleAdapter({
    publish: () => {},
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: () => {},
      titleHasSave: () => false,
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  adapter.openMainMenu();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);

  // In td/T_D_MM page 3, row 1 (Help) is at (120, 180)
  // Two complete taps before next paint frame
  adapter.handlePointer(120, 180);
  adapter.handlePointer(120, 180);

  // Before the frame is painted, cursor should NOT have moved yet
  assert.equal(adapter.status().menuSel, 0, 'selection should not move before render');
  assert.deepEqual(targets, [], 'help must not be activated before render');

  // Next frame renders
  await adapter.tick();

  // Tail consumes the one stored point: row 0 -> row 1 once
  assert.equal(adapter.status().menuSel, 1, 'first frame tail moves to row 1');
  assert.deepEqual(targets, [], 'Help must not be opened by second tap');
  assert.equal(adapter.status().phase, 'menu');
});

test('S07-R2-01: Tap during opening StartMenu paper motion 15 survives and selects Continue at motion 17', async () => {
  const targets = [];
  let paperMot = 15; // opening paper motion

  const titleNative = {
    paint: () => {},
    key: () => {},
    paintStart: (curSel, mainSel, labels) => ({ painted: true, curSel }),
    openStart: () => {},
    startMoved: () => {},
    startReady: () => paperMot === 17,
  };

  const adapter = createRoP3TitleAdapter({
    publish: () => {},
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: () => {},
      titleHasSave: () => false, // no save -> opens on row 0 (New Game)
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  adapter.openMainMenu();
  // Open start menu
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 0);

  // Now simulate paper opening at motion 15: startReady() returns false
  assert.equal(titleNative.startReady(), false);

  // Tap at (120, 201) in td/T_D_MM page 4 targets row 1 (Continue)
  const verdict = adapter.handlePointer(120, 201);
  assert.equal(verdict, 'touch-pending', 'retains touch-pending while paper opening');

  // Render while paper is still moving
  await adapter.tick();
  assert.equal(adapter.status().startSel, 0, 'selection remains 0 while paper moving');

  // Paper settles to 17
  paperMot = 17;
  assert.equal(titleNative.startReady(), true);

  // Next frame renders with paper settled
  await adapter.tick();

  // Retained tap must now be consumed at the render tail
  assert.equal(adapter.status().startSel, 1, 'retained tap selects Continue at motion 17');
});
