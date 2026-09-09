import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'acorn';
import * as quick from '../src/ui/native-quicksave.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydown = ast.body.find(node => node.type === 'ExpressionStatement'
  && node.expression.type === 'CallExpression'
  && node.expression.callee.type === 'MemberExpression'
  && node.expression.callee.object.name === 'document'
  && node.expression.callee.property.name === 'addEventListener'
  && node.expression.arguments[0]?.value === 'keydown');
assert.ok(keydown, 'the actual top-level gameplay keydown listener exists');
const keydownCallback = keydown.expression.arguments[1];

function fixture(cursorCameraTarget = null) {
  const now = Date.now();
  const snap = { mapId: 7, error: null, wait: null, select: null, cursorCameraTarget };
  const session = { gamePack: { id: 1 }, snapshot: () => snap };
  const timerRun = { running: true, endsAt: now + 600_000, remainingMs: 600_000, minutes: 10 };
  const writes = [];
  const cursorInput = { key: null, queueKey() { return true; } };
  const nativeMenu = { isOpen: () => false };
  const minimapController = { isOpen: () => false };
  const c = vm.createContext({
    ...quick,
    screen: 'game', splash: null, titleMenu: null, session, lastSnap: snap,
    halt: false, paused: false, mg: null, request: 1, timerRun,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    playtimeMs: 0, lastPlaytimeTick: now, retainedNativePlaytimePaused: false,
    // Approved ROP1-B70 (S18-08): processQuickSaveOpen samples the pack-1 playtime clock.
    gameTouchClock: () => Date.now(),
    nativeMenu, minimapController, menuAcquireQueue: [], transferDraft: null,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false, isNativeActivatableTarget: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isRoomIdle: () => true, keyContextAllows: () => true,
    canSaveAt: () => ({ ok: true }), frameErrorOwnsGameplay: () => false,
    currentNativeCursorOwner: () => ({ input: cursorInput }),
    gate: { isCurrent: token => token === 1 }, QUICK_SLOT: 'quick',
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint() {},
    notify() {}, reportError(error) { throw error; },
    canvas: { setAttribute() {} },
    saveGame() { writes.push(true); },
  });
  const hostFunctions = extractHostFunctions(source, [
    'keyActionFor', 'requestQuickSave', 'saveToSlot', 'pendingQuickSaveIsCurrent',
    'processQuickSaveOpen', 'quickSaveOwnsInput', 'pauseTimer', 'timerRemainingMs',
  ]);
  installHostInputState(c);
  vm.runInContext(hostFunctions.source, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(keydownCallback.start, keydownCallback.end)})`, c);
  return {
    c,
    writes,
    key() {
      const event = { key: '0', code: 'Digit0', target: { tagName: 'BODY' }, repeat: false,
        cancelable: true, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event);
      return event;
    },
  };
}

test('actual Digit0 keydown cannot open Pack1 quicksave during a camera glide', () => {
  const gliding = fixture({ x: 120, y: 80 });
  gliding.key();
  assert.equal(gliding.c.pendingNativeQuickSave.keyboard, true);
  assert.equal(gliding.c.processQuickSaveOpen(gliding.c.request), false);
  assert.equal(gliding.c.quickSaveState, null);
  assert.equal(gliding.c.timerRun.running, true);
  assert.deepEqual(gliding.writes, []);

  const idle = fixture();
  idle.key();
  assert.equal(idle.c.processQuickSaveOpen(idle.c.request), true);
  assert.ok(idle.c.quickSaveState);
  assert.equal(idle.c.timerRun.running, false);
});
