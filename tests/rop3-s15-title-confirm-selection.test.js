/** S15-03 — horizontal keys toggle Yes/No selection (MainMenu_KeyYesNoLR).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainMenu_KeyYesNoLR @0x6f4a0-0x6f4f4 (called by ContinueMenu_KeyPressed @0x8f21c,
 *     RestartQ_KeyPressed @0x8f2a0, RestartMenu_KeyPressed @0x8f320, GameInit_KeyPressed @0x8f19c):
 *     0x6f4a4 cmp r0, #0x34
 *     0x6f4a8 cmpne r3, #1 (where r3 = r0 + 4, so r0 == -3 matches)
 *     0x6f4bc bls 0x6f4d0
 *     0x6f4c0 cmp r0, #0x36 (or r0 == -4 matches via r3 = 0 <= 1)
 *     0x6f4c4 beq 0x6f4d0
 *     0x6f4d0 ldrb r2, [r3]       ; r3 = _isYesNoLSel pointer
 *     0x6f4dc cmp r2, #0
 *     0x6f4e0 movne r2, #0
 *     0x6f4e4 moveq r2, #1
 *     0x6f4e8 strb r2, [r3]       ; unconditionally TOGGLES 0 <-> 1
 *     0x6f4ec bl MenuFrame_changeCMCursorEff(0, 0) @0x77258
 *
 *  The port assigned selection by direction (LEFT -> 1, RIGHT -> 0).
 *  Native LEFT from 1 yields 0 and RIGHT twice yields 0, 1;
 *  the port previously yielded 1 and 0, 0 respectively.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createYesNo, keyYesNo } from '../src/ui/rop3/popup.js';
import { ROP3_KEYS } from '../src/ui/rop3/frames.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

test('S15-03 keyYesNo toggles selection on every horizontal key code', () => {
  // MainMenu_KeyYesNoLR @0x6f4a0: LEFT (-3, 0x34) and RIGHT (-4, 0x36) all toggle
  for (const code of [ROP3_KEYS.LEFT, ROP3_KEYS.LEFT_ALT, ROP3_KEYS.RIGHT, ROP3_KEYS.RIGHT_ALT]) {
    const fromLeft = keyYesNo(createYesNo({ isYesNoLSel: 1 }), code);
    assert.equal(fromLeft.consumed, true);
    assert.equal(fromLeft.state.isYesNoLSel, 0, `key ${code} from 1 must toggle to 0`);

    const fromRight = keyYesNo(createYesNo({ isYesNoLSel: 0 }), code);
    assert.equal(fromRight.consumed, true);
    assert.equal(fromRight.state.isYesNoLSel, 1, `key ${code} from 0 must toggle to 1`);
  }
});

test('S15-03 title adapter confirmation toggles on horizontal keys and repeat', async () => {
  const confirmPaints = [];
  let activated = null;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title',
      key: () => 'menu',
      paintMenu: async () => ({}),
      resetMenu: () => {},
      paintStart: async () => ({}),
      openStart: () => {},
      startMoved: () => {},
      startReady: () => true,
      openConfirm: () => {},
      paintConfirm: async (options) => {
        confirmPaints.push(options);
        return { kind: `rop3-start-${options.kind}-native`, audit: [] };
      },
    },
    session: {
      titleHasSave: () => true,
      titleActivate: (target) => { activated = target; return true; },
      titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  // Open start menu, then select continue (mainSel: 0, startSel: 1 -> confirm 'continue')
  adapter.handleKey('OK');
  adapter.handleKey('OK');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'continue');

  // Initial paint has yesNoSel: 1 (ContinueMenu_OnMsgOpen @0x8c458 sets _isYesNoLSel = 1)
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints.length, 1);
  assert.equal(confirmPaints[0].yesNoSel, 1, 'initial continue confirmation opens with selection 1 (예)');

  // Press 'left': native MainMenu_KeyYesNoLR @0x6f4ec toggles 1 -> 0
  const rLeft1 = adapter.handleKey('left');
  assert.equal(rLeft1, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0, 'LEFT from 1 toggles selection to 0 (아니오)');

  // Repeat 'left': toggles 0 -> 1
  const rLeft2 = adapter.handleKey('left');
  assert.equal(rLeft2, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 1, 'repeat LEFT from 0 toggles selection back to 1 (예)');

  // Press 'right': toggles 1 -> 0
  const rRight1 = adapter.handleKey('right');
  assert.equal(rRight1, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0, 'RIGHT from 1 toggles selection to 0 (아니오)');

  // Repeat 'right': toggles 0 -> 1
  const rRight2 = adapter.handleKey('right');
  assert.equal(rRight2, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 1, 'repeat RIGHT from 0 toggles selection back to 1 (예)');

  // Toggle once more to 0 (아니오) and press OK -> choice is 1 ('no' / cancel), returns to start without activating run
  adapter.handleKey('right');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0);

  const rOk = adapter.handleKey('OK');
  assert.equal(rOk, 'confirm-back', 'OK on selection 0 (아니오) cancels back to start');
  assert.equal(activated, null, 'run activation did not trigger');
  assert.equal(adapter.status().phase, 'start');
});
