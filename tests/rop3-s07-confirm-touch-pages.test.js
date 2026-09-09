/** S07-09: Start confirmations use page 5/6/8 layouts instead of unused page 0.
 *
 * Native evidence:
 * - RestartMenu_OnMsgOpen @ 0x8c57c selects page 5 (Restart confirmation).
 * - ContinueMenu_OnMsgOpen @ 0x8c458 selects page 8 (Continue confirmation).
 * - GameInit_OnMsgOpen @ 0x8c3dc selects page 8 (Initialize confirmation).
 * - RestartQ_OnMsgOpen @ 0x8c50c selects page 6 (RestartQ confirmation).
 * - StartMenuCommon_checkTouchPoint @ 0x8c268:
 *   handles 15000 as cancel (-16), 15001 as Yes (side 0), 15002 as No (side 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { yesNoSideFromTap } from '../src/ui/rop3/popup.js';

function getLayouts() {
  const file = new URL('../public/assets3/shell-records.json', import.meta.url);
  return loadTouchLayouts(JSON.parse(fs.readFileSync(file, 'utf8')));
}

test('S07-09: yesNoSideFromTap handles pages 5, 6, 8 with act 15000 cancel and 15001/15002 yes/no', () => {
  const layouts = getLayouts();
  const td = layouts['td/T_D_MM'];
  assert.ok(td, 'td/T_D_MM must exist');

  const p5 = td.pages[5];
  const p6 = td.pages[6];
  const p8 = td.pages[8];

  // Act 15000 upper-right cancellation zone at (220, 110)
  assert.equal(yesNoSideFromTap(p5, 220, 110), 'cancel', 'page 5 at (220,110) must hit cancel zone');
  assert.equal(yesNoSideFromTap(p6, 220, 110), 'cancel', 'page 6 at (220,110) must hit cancel zone');
  assert.equal(yesNoSideFromTap(p8, 220, 110), 'cancel', 'page 8 at (220,110) must hit cancel zone');

  // RestartQ (page 6) Yes zone at (60, 260) - within [40, 99) x [254, 287)
  assert.equal(yesNoSideFromTap(p6, 60, 260), 0, 'page 6 at (60,260) must hit Yes (side 0)');
  assert.equal(yesNoSideFromTap(p6, 160, 260), 1, 'page 6 at (160,260) must hit No (side 1)');

  // Legacy page 0 has NO cancel zone at (220, 110) and misses (60, 260)
  const p0 = td.pages[0];
  assert.equal(yesNoSideFromTap(p0, 220, 110), -1, 'page 0 misses (220,110)');
  assert.equal(yesNoSideFromTap(p0, 60, 260), -1, 'page 0 misses (60,260)');
});

test('S07-09: Title adapter confirmation pointer uses pages 5, 6, 8 by confirm kind', () => {
  const layouts = getLayouts();
  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: {
      titleOnPhase: () => {},
      titleHasSave: () => true,
    },
    touch: () => layouts,
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  title.openMainMenu();
  title.handleKey('OK'); // start menu
  title.handleKey('OK'); // continue confirm (page 8)

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'continue', 'confirm kind must be continue');

  // Tap upper-right cancel zone (220, 110) on Continue confirm (page 8)
  // S07-R2-01: handlePointer latches to render tail, paint() consumes it
  const cancelRes = title.handlePointer(220, 110);
  assert.equal(cancelRes, 'touch-pending', 'tapping cancel zone on Continue confirm latches touch');
  title.paint();
  assert.equal(title.status().phase, 'start', 'render tail consumes touch and returns to start menu');

  // Open RestartQ confirm:
  // Navigate start menu: curSel 0 is restart (New Game)
  title.handleKey('up'); // curSel 1 -> 0 (New Game / Restart)
  title.handleKey('OK'); // opens restart confirm
  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'restart', 'confirm kind must be restart');

  // Restart confirm uses page 5: tap cancel zone (220, 110)
  const restartCancel = title.handlePointer(220, 110);
  assert.equal(restartCancel, 'touch-pending', 'tapping cancel zone on Restart confirm latches touch');
  title.paint();
  assert.equal(title.status().phase, 'start', 'render tail consumes touch and returns to start');

  // Now open restart confirm again, choose Yes to advance to RestartQ
  title.handleKey('OK'); // opens restart confirm
  title.handleKey('left'); // select Yes
  title.handleKey('OK'); // resolve Yes -> advances to restartQ
  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');
  assert.equal(title.status().confirmKind, 'restartQ', 'confirm kind must be restartQ');

  // Tap (60, 260) on RestartQ confirm (page 6 Yes zone)
  const qYes = title.handlePointer(60, 260);
  assert.notEqual(qYes, 'none', 'tapping (60,260) on RestartQ must hit Yes, not be dropped as none');
});
