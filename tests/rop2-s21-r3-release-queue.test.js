/** S21-03 (round 3) — a key pressed AND released while a room loader owns the
 *  frame must arrive at the guest in that order and leave NO held direction.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec locks the MIDAS mutex
 *     at 0x7ce04, runs timerLoop @0x7ce10 and updateScreen @0x7ce18, and
 *     unlocks at 0x7ce24; nativeKeyHandleEvent @0x7ce84 takes the same mutex
 *     at 0x7cea8. A key event therefore cannot overtake the synchronous loader
 *     frame, and DOWN/UP are delivered in queue order.
 *   - GameFrame_KeyPressed @0x43430 stores the code only into the EMPTY latch
 *     (`cmp r2,r3` against 0xFFFFD8F1 = -9999 at 0x43460, store at 0x43478,
 *     press stamps at 0x43484).
 *   - GameFrame_KeyReleased @0x45068 zeroes the press stamps (0x450a8) and
 *     writes -9999 into the latch (0x450cc / 0x450e8).
 *  So a queued DOWN followed by UP leaves the latch empty after the loader and
 *  the cursor never starts moving.
 *
 *  The port's browser load is asynchronous, so accepted inputs wait in
 *  rop2DeferredInputs (src/app.js). These tests execute the REAL document
 *  keydown/keyup listeners, the real deferral FIFO and the real key latch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import {
  createRoP2KeyLatch,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyReleased,
  ROP2_NOKEY,
} from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent, ROP2_KEY } from '../src/ui/rop2/keys.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

/** The arrow body of `document.addEventListener(type, (event) => {...}, true)`
 *  starting at `at` (the pack-2 listeners; app.js also registers pack-1
 *  document listeners earlier). */
function extractListenerAt(src, at, type) {
  assert.ok(at >= 0, `${type} listener present in src/app.js`);
  const arrow = src.indexOf('(event) => {', at);
  const brace = src.indexOf('{', arrow);
  let depth = 1;
  let i = brace + 1;
  while (depth > 0 && i < src.length) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') depth -= 1;
    i += 1;
  }
  return src.slice(arrow, i);
}

const FN_NAMES = [
  'rop2DeferInput',
  'rop2PendingLoadGate',
  'rop2FlushDeferredInputs',
  'rop2KeyReleaseRoute',
  'rop2GameFrameOwnsKeys',
];
const DECLS = extractDeclarations(appSrc, FN_NAMES);
// The pack-2 keydown listener is the one that opens with the lambda188 note;
// its keyup partner is the next document keyup registration after it.
const PACK2_KEYDOWN_AT = appSrc.lastIndexOf(
  "document.addEventListener('keydown'",
  appSrc.indexOf('// v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is'),
);
const PACK2_KEYUP_AT = appSrc.indexOf("document.addEventListener('keyup'", PACK2_KEYDOWN_AT);
const KEYDOWN = extractListenerAt(appSrc, PACK2_KEYDOWN_AT, 'keydown');
const KEYUP = extractListenerAt(appSrc, PACK2_KEYUP_AT, 'keyup');

function createHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const listeners = { keydown: [], keyup: [] };
  const document = {
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    dispatchEvent(evt) {
      for (const fn of listeners[evt.type] ?? []) fn(evt);
      return true;
    },
    getElementById: () => null,
  };
  const delivered = [];
  const session = {
    funcQueue: [],
    snapshot: () => ({ wait: null, queue: [], error: null }),
  };
  // A browser does have KeyboardEvent; the replay in rop2FlushDeferredInputs
  // builds one, and without the constructor the fallback event would not even
  // reach the registered listener (the test must observe the real replay).
  class KeyboardEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.key = init.key;
      this.bubbles = init.bubbles === true;
      this.cancelable = init.cancelable === true;
      this.target = null;
      this.defaultPrevented = false;
    }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() {}
  }
  let scenePaintPending = true;
  const rop2 = {
    session,
    menuLoading: null,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => scenePaintPending,
    roomCursorVisual: () => null,
  };
  const sandbox = {
    gate: { isCurrent: () => true },
    token: 1,
    GAME_PACK: { id: 2 },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    document,
    canvas,
    KeyboardEvent,
    rop2KeyLatch: keyLatch,
    rop2,
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldNav: null,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS: new Set([-16, 0x30, 0x31, 0x33, 0x2a, 0x37, 0x39]),
    rop2GameFrameKeyPressed: (...args) => {
      delivered.push(['press', args[1]]);
      return rop2GameFrameKeyPressed(...args);
    },
    rop2GameFrameKeyReleased: (...args) => {
      delivered.push(['release']);
      return rop2GameFrameKeyReleased(...args);
    },
    rop2PublishRoomCursor: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(),
    rop2DeferredInputs: [],
    rop2InDeferredReplay: false,
    rop2DeferredRedeferred: false,
    // Unreached branches of the real listeners (the loader gate returns first).
    rop2WorldQuikSave: () => 'quicksave',
    rop2IdleCursorReset: () => 'reset',
    rop2OpenQuickMenu: () => 'quickmenu',
    openRoP2ShortMenu: () => Promise.resolve('short'),
    rop2IdleSituEvent: () => Promise.resolve('situ'),
    rop2MovieSkipArm: () => Promise.resolve('skip'),
    routeRoP2LogicalTap: async () => 'tap',
    rop2Host: { audio: { noteGesture: () => {} } },
    rop2WorldInputOpenAtIdle: () => false,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${FN_NAMES.map((n) => DECLS.get(n)).join('\n\n')}\n`
    + `document.addEventListener('keydown', ${KEYDOWN}, true);\n`
    + `document.addEventListener('keyup', ${KEYUP}, true);\n`, sandbox);
  return {
    sandbox,
    canvas,
    keyLatch,
    delivered,
    setScenePaintPending: (v) => { scenePaintPending = v; },
    key(type, key) {
      const evt = {
        type,
        key,
        target: null,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
      };
      document.dispatchEvent(evt);
      return evt;
    },
  };
}

test('S21-03 ELF words: GameFrame_KeyPressed only fills the empty latch and KeyReleased empties it', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_KeyPressed @0x43430
  assert.equal(u32(0x43450), 0xe3e03c27, '0x43450: mvn r3, #0x2700');
  assert.equal(u32(0x43458), 0xe243300e, '0x43458: sub r3, r3, #0xe (-9999)');
  assert.equal(u32(0x4345c), 0xe5952000, '0x4345c: ldr r2, [r5] (the key latch)');
  assert.equal(u32(0x43460), 0xe1520003, '0x43460: cmp r2, r3 (empty latch only)');
  assert.equal(u32(0x43478), 0xe5856000, '0x43478: str r6, [r5] (store the press)');
  // GameFrame_KeyReleased @0x45068
  assert.equal(u32(0x450a8), 0xe1c300f0, '0x450a8: strd r0, r1, [r3] (zero press stamps)');
  assert.equal(u32(0x450cc), 0xe5823000, '0x450cc: str r3, [r2] (-9999 into the latch)');
  // nativeLoop / nativeKeyHandleEvent share one MIDAS mutex.
  assert.equal(u32(0x7ce04), 0xebfe820b, '0x7ce04: bl MIDAS mutex lock (nativeLoop)');
  assert.equal(u32(0x7cea8), 0xebfe81e2, '0x7cea8: bl MIDAS mutex lock (nativeKeyHandleEvent)');
});

test('S21-03: a DOWN+UP queued behind the room loader replays in order and leaves no held key', async () => {
  const h = createHarness();
  const down = h.key('keydown', 'ArrowRight');
  assert.equal(down.defaultPrevented, true, 'the loader gate consumes the DOWN');
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'nothing is latched while the deferred DOWN waits');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:ArrowRight:defer-loading');

  const up = h.key('keyup', 'ArrowRight');
  const upPrevented = up.defaultPrevented;
  assert.equal(h.keyLatch.code, ROP2_NOKEY);

  h.setScenePaintPending(false);
  h.sandbox.rop2FlushDeferredInputs();
  await Promise.resolve();

  assert.equal(h.keyLatch.code, ROP2_NOKEY,
    'a released direction is NOT left latched (GameFrame_KeyReleased @0x450cc writes -9999)');
  assert.deepEqual(h.delivered, [['press', ROP2_KEY.RIGHT], ['release']],
    'the press is delivered first and its release second');
  assert.equal(upPrevented, true, 'the matching UP is consumed by the same loader queue');
});

test('S21-03: an UP alone during the loader is still delivered after the frame', async () => {
  const h = createHarness();
  // A direction held from BEFORE the loader: the latch stands, then the player
  // releases it while the loader frame owns input.
  h.sandbox.rop2GameFrameKeyPressed(h.keyLatch, ROP2_KEY.LEFT, 1, 1);
  h.delivered.length = 0;
  const up = h.key('keyup', 'ArrowLeft');
  const upPrevented = up.defaultPrevented;
  assert.equal(h.keyLatch.code, ROP2_KEY.LEFT, 'the release also waits for the frame (native queue order)');

  h.setScenePaintPending(false);
  h.sandbox.rop2FlushDeferredInputs();
  await Promise.resolve();

  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'the queued release empties the latch when it is delivered');
  assert.deepEqual(h.delivered, [['release']], 'only the queued UP replays');
  assert.equal(upPrevented, true);
});
