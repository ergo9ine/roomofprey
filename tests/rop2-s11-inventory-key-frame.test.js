/** S11-06 — inventory keys update state immediately but their visible
 *  repaint waits for the next native timer frame.
 *
 *  Native: `onHandleEvent @0x2e644` forwards a key straight to
 *  `MainFrame_KeyPressed @0x5b834` (no draw). `ItemMenu_KeyPressed @0x58a4c`
 *  changes the selection/popup state through the menu helpers and returns;
 *  the display is only redrawn by `timerCB @0x68c60`, which calls
 *  `MainFrame_Process @0x68c80` and `MainFrame_Render @0x68c84` and flushes
 *  the frame at 0x68cb0. The port called renderRoP2MenuFrame({scheduled:false})
 *  from the DOM key callback, painting an in-between frame; the pump already
 *  owns a per-frame menu repaint.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/** The in-game notebook keydown listener (the one that queues menu keys). */
function menuKeyListenerSource() {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
      && (node.arguments?.[1]?.type === 'ArrowFunctionExpression' || node.arguments?.[1]?.type === 'FunctionExpression')) {
      const src = SOURCE.slice(node.arguments[1].start, node.arguments[1].end);
      if (src.includes('rop2MenuTapQueue.push')) found = src;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error('menu keydown listener not found in src/app.js');
  return found;
}

function makeEnv() {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [0, 1] }), getRoster: () => [], getContent: () => ({}) });
  menu.open(0); // ITEM leaf
  const calls = { renders: 0 };
  const queue = [];
  const scope = {
    rop2InputLive: () => true,
    rop2SoftkeyStarted: true,
    rop2Menu: menu,
    rop2MenuKeyConsumed: false,
    rop2BrowserKeyIntent: (key) => (key === 'ArrowRight' ? 'right' : key === 'Escape' ? 'CLR' : null),
    rop2MenuTapQueue: queue,
    drainRoP2MenuTapQueue: async () => { while (queue.length > 0) await queue.shift()(); },
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2GameStarted: true,
    rop2: { session: { snapshot: () => ({ inventory: [0, 1], mapId: 0 }) } },
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate() {},
    renderRoP2MenuFrame: async () => { calls.renders += 1; },
    rop2MenuLastResolvedCell: null,
    canvas: { dataset: {} },
  };
  const listener = new Function('scope', 'event', `with (scope) { return (${menuKeyListenerSource()})(event); }`);
  const press = async (key) => {
    const event = { key, preventDefault() {}, stopPropagation() {} };
    listener(scope, event);
    // The listener pushes one async task and drains it; wait for completion.
    for (let i = 0; i < 4; i += 1) await Promise.resolve();
  };
  return { calls, menu, press };
}

test('guest words: item keys do not draw; timerCB owns Process/Render/flush', () => {
  assert.equal(branchTarget(0x68c80), 0x5bf9c, 'timerCB -> MainFrame_Process');
  assert.equal(branchTarget(0x68c84), 0x5b80c, 'timerCB -> MainFrame_Render');
  assert.equal(u32(0x5b824), 0xe593f000, 'render dispatches the installed callback exactly once');
});

test('S11-06: a RIGHT key on the item leaf does not paint an unscheduled frame', async () => {
  const env = makeEnv();
  await env.press('ArrowRight');
  assert.equal(env.menu.snapshot().sel, 1, 'the selection changed immediately (ItemMenu_KeyPressed @0x58a4c)');
  assert.equal(env.calls.renders, 0, 'no unscheduled ItemMenu paint between native timer frames');
});

test('S11-06 / S12-02: CLR from the item leaf to root and the root close both defer paint until timerCB', async () => {
  const env = makeEnv();
  await env.press('Escape');
  assert.equal(env.menu.snapshot().overview, true, 'CLR returned to the GameMenu root (ItemMenu_keyPressed_SelectItem @0x57c8c -> GameMenu_isBackGameMenuTab @0x47414 -> GameMenu_SetElementFunc @0x45ce4)');
  assert.equal(env.calls.renders, 0, 'no unscheduled GameMenu root paint before the next timerCB (@0x68c84)');
  await env.press('Escape');
  assert.equal(env.menu.isOpen(), false, 'second CLR on the GameMenu root closes the notebook (GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close @0x49940)');
  // GameMenu_Close @0x49940 only installs the room owner
  // (GameFrame_SetElementFunc @0x432f4 at 0x4997c); onHandleEvent @0x2e644 ->
  // MainFrame_KeyPressed @0x5b834 never renders, so the last notebook frame
  // stands until the next timerCB. The room paint on that timerCB is asserted
  // in tests/rop2-s12-r3-menu-render-phase.test.js.
  assert.equal(env.calls.renders, 0, 'closing the notebook paints nothing in the key callback');
});
