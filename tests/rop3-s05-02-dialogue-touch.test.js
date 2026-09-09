/** S05-02 — Event-owner touch presses must not reveal and then close dialogue within one guest frame.
 *
 *  Native:
 *    MainFrame_setTouchPoint @0x6e0f4: keeps the first press coordinate while
 *    X > 0 (0x6e118-0x6e124). It performs no textbox action at DOWN.
 *    EventMgr_Proc @0x49924: 0x49948-0x49958 processes one pending point during
 *    the next Process phase through EventMgr_checkTouchPoint @0x49878.
 *    checkTouchPoint: non-select, non-skip touch calls EventMgr_KeyPressed(-5)
 *    at 0x49900-0x49904, then clears the point at 0x498a8.
 *    Multiple DOWNs between Process calls cannot execute multiple OKs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { STAGED, SKIP_NATIVE, word, bootPack3 } from './helpers/rop3-s04-boot.js';
import { rop3DialogueAdvance } from '../src/game/rop3/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractFunction(name) {
  const re = new RegExp('^( *)(?:async )?function ' + name + '\\(', 'm');
  const m = appSource.match(re);
  if (!m) throw new Error('missing function ' + name);
  const end = appSource.indexOf('\n' + m[1] + '}', m.index);
  return appSource.slice(m.index + m[1].length, end + 1 + m[1].length + 1);
}

function createDialogueTouchHost(boot) {
  const context = {
    rop3: boot,
    canvas: { dataset: {} },
    rop3DialoguePaging: { key: null, pageIndex: 0 },
    rop3DialogueAdvance,
    syncRoP3DialoguePaging: () => ({ hasMore: false }),
    rop3Host: {
      audio: { noteGesture() {} },
      menu: { status: () => ({ popup: false }) },
      saves: {},
    },
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    isRoP3SkipPoint: () => false,
    rop3RepaintAfterTap: async () => {},
    rop3PaintRoomAndDialogue: async () => {},
    publishRoP3VmState: () => {},
    console,
    Math,
    Number,
  };
  const c = vm.createContext(context);
  for (const name of ['rop3AdvanceDialogueTap', 'routeRoP3LogicalTap']) {
    const src = extractFunction(name);
    vm.runInContext('var ' + name + ' = (' + src + ');', c, { filename: 'src/app.js:' + name });
  }
  return c;
}

test('S05-02 native words: MainFrame_setTouchPoint and EventMgr_checkTouchPoint', { skip: SKIP_NATIVE }, () => {
  // MainFrame_setTouchPoint @0x6e0f4 keeps first coordinate while X > 0 (ldr r3, [pc, #60])
  assert.equal(word(0x6e0f4), 0xe59f303c, 'MainFrame_setTouchPoint @0x6e0f4');
  // EventMgr_Proc @0x49948 -> bl EventMgr_checkTouchPoint @0x49878
  assert.equal(word(0x49948), 0xeb009212, 'EventMgr_Proc @0x49948 bl EventMgr_checkTouchPoint');
});

test('S05-02: two touch presses within one guest frame latch first point and do not close dialogue', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until reaching dialogue text 6
  for (let i = 0; i < 3000; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'reached dialogue text 6');
  assert.equal(S.dialogue?.textId, 6);

  // Textbox is typing
  boot.tickDialogueReveal();
  boot.tickDialogueReveal();
  const stBefore = boot.dialogueRevealState();
  assert.equal(stBefore.complete, false, 'textbox is actively typing');

  const host = createDialogueTouchHost(boot);

  // First touch press at (120, 200) inside the frame
  await host.routeRoP3LogicalTap(120, 200);
  assert.equal(host.canvas.dataset.rop3SoftkeyTap, '120,200:dialogue:latched', 'first touch latches coordinate');
  assert.equal(S.wait, 'dialogue', 'first touch does not synchronously advance VM');
  assert.equal(boot.dialogueRevealState().complete, false, 'first touch does not synchronously mutate textbox');

  // Second touch press at (130, 200) inside the SAME frame interval
  await host.routeRoP3LogicalTap(130, 200);
  assert.equal(host.canvas.dataset.rop3SoftkeyTap, '130,200:dialogue:busy', 'second touch is rejected while first is pending');
  assert.equal(S.wait, 'dialogue', 'second touch does not close dialogue');
  assert.equal(boot.dialogueRevealState().complete, false, 'dialogue remains actively typing');

  // Next guest frame slice processes the pending touch point:
  // EventMgr_Proc delivers ONE KeyPressed(-5), completing the typing reveal
  assert.ok(boot.dialogueTouchPending, 'pending point is latched on boot');
  boot.dialogueTouchPending = null;
  const step = host.rop3AdvanceDialogueTap();
  assert.equal(step, 'reveal', 'delivering pending point completes reveal');
  assert.equal(S.wait, 'dialogue', 'dialogue remains open after reveal');
  assert.equal(boot.dialogueRevealState().complete, true, 'page is now fully revealed');
});
