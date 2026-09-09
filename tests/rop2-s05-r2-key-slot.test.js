/** Pack 2 round-2 surface S05 — the shared _iKeyCode slot.
 *
 * S05-07: GameFrame_KeyPressed @0x43430 latches a phone key only while
 * _iKeyCode is the empty sentinel -9999 (@0x43454-@0x43468) and does nothing
 * else for a non-direction key (GameFrame_isDirectionKey @0x42a18 is false, so
 * only _iBKeyCode/_lBeforClickTime are stamped at @0x434b0-@0x434c4). The
 * '#' (35) row is GameFrame_KeyProc's default arm (table index 51 @0x44e68 →
 * 0x44ef8); it and its tail (`str NOKEY,[_iKeyCode]` @0x44f3c) run only on the
 * NEXT GameFrame_Process key step. Until then '#' occupies the slot and every
 * later press — a direction included — is refused by @0x43468.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, ROP2_NOKEY, ROP2_GF_DEFERRED_KEYS } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { ROP2_KEY } from '../src/ui/rop2/keys.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/** The production document keydown callback as a function expression. Works
 *  for the inline arrow form and for a named declaration the listener
 *  references. */
function keydownHandlerExpression() {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const candidates = [];
  const decls = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      if (node.arguments[1]) candidates.push(node.arguments[1]);
    }
    if (node.type === 'FunctionDeclaration' && node.id?.name) decls.set(node.id.name, node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const arg of candidates) {
    if (arg.type === 'Identifier') {
      const decl = decls.get(arg.name);
      if (!decl) continue;
      const text = APP_SOURCE.slice(decl.start, decl.end);
      if (!text.includes('rop2GameFrameKeyPressed')) continue;
      return `(${text.replace(/^function\s+[A-Za-z0-9_$]+\s*/, 'function ')})`;
    }
    const text = APP_SOURCE.slice(arg.start, arg.end);
    if (text.includes('rop2GameFrameKeyPressed')) return `(${text})`;
  }
  throw new Error('the pack-2 keydown listener was not found');
}

/** Execute the production keydown handler with the real latch routines. */
function keydownHarness(latch) {
  const dataset = {};
  const scope = {
    gate: { isCurrent: () => true },
    token: 's05',
    rop2InputLive: () => true,
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: {
        wait: null,
        snapshot: () => ({ error: null, wait: null, queue: [], skipping: false }),
      },
    },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2KeyLatch: latch,
    rop2GameFrameOwnsKeys: () => true,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_KEY,
    ROP2_NOKEY,
    rop2WorldInputOpenAtIdle: () => true,
    rop2KeyReleaseRoute: () => 'gameframe',
    rop2MovieSkipArm: async () => 'start-skip',
    rop2QuickMenuArtBlocked: () => false,
    rop2QmNativeKeyForEvent: () => null,
    rop2QmKey: async () => '',
    rop2IdleCursorReset: () => 'world:cursor-reset',
    rop2OpenQuickMenu: () => 'quickmenu:open',
    rop2IdleSituEvent: async () => 'world:situ',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
    rop2SituOn: () => false,
    rop2AdvanceDialogueTap: () => 'advance',
    rop2RepaintAfterTap: async () => {},
    canvas: { dataset },
  };
  const handler = new Function('scope', `with (scope) { return ${keydownHandlerExpression()}; }`)(scope);
  const press = (key) => {
    let prevented = 0;
    handler({ key, target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
    return { prevented, tap: dataset.rop2SoftkeyTap };
  };
  return { press, dataset };
}

test('S05-07: the # key keeps the shared key slot until the next GameFrame KeyProc', () => {
  const latch = createRoP2KeyLatch(); // steady empty slot
  const host = keydownHarness(latch);

  const hash = host.press('#');
  assert.equal(latch.code, 0x23, 'GameFrame_KeyPressed @0x43478 stores # and does not spend it');
  assert.equal(hash.tap, 'key:#:world:latched', 'the key is only latched');
  assert.equal(hash.prevented, 1, 'the phone key is consumed');

  // GameFrame_KeyPressed @0x43460-@0x43468 refuses every later press while
  // the slot is occupied — the direction does not even latch.
  const right = host.press('ArrowRight');
  assert.equal(right.tap, 'key:right:latch-busy', 'the direction press is refused');
  assert.equal(latch.code, 0x23, 'the slot still holds #');

  // The next GameFrame_KeyProc runs the default row and its tail
  // (@0x44ef8 → @0x44f3c `str NOKEY`).
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'the # row is spent by the frame');
  assert.equal(latch.code, ROP2_NOKEY, 'the slot is empty again after the frame');

  const again = host.press('ArrowRight');
  assert.equal(again.tap, 'key:right:world:latched', 'the next direction latches normally');
  assert.equal(latch.code, ROP2_KEY.RIGHT, 'the direction now occupies the slot');
});

test('S05-08: a fresh process latch starts with the APK occupied zero slot', () => {
  // GameFrame_extern_init @0x42938 is called once from AndroidInit_initGlobal
  // @0x2e5c8; @0x429c4/@0x429cc store 0 into _iKeyCode. 0 is not -9999, so
  // the first press is refused until the first GameFrame_KeyProc spends it.
  const latch = createRoP2KeyLatch({ processStart: true });
  assert.equal(latch.code, 0, 'the process slot starts at 0, not the -9999 sentinel');
  assert.match(APP_SOURCE, /createRoP2KeyLatch\(\{ processStart: true \}\)/, 'startRoP2 mounts the process-start latch');

  const host = keydownHarness(latch);
  const refused = host.press('ArrowRight');
  assert.equal(refused.tap, 'key:right:latch-busy', 'GameFrame_KeyPressed @0x43460 refuses while the slot holds 0');
  assert.equal(latch.code, 0, 'the refused press does not overwrite the slot');

  // The first GameFrame_KeyProc runs the zero through its default row: the
  // arm never matches a key, and the tail stores -9999 (@0x44f3c).
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'the default row is spent by the first process');
  assert.equal(latch.code, ROP2_NOKEY, 'the slot becomes the empty sentinel');

  const accepted = host.press('ArrowRight');
  assert.equal(accepted.tap, 'key:right:world:latched', 'later presses latch normally');
  assert.equal(latch.code, ROP2_KEY.RIGHT, 'the direction occupies the slot');
});
