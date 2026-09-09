/** Pack 2 round-2 surface S05 — input that arrives behind a loader frame
 * (S05-09).
 *
 * NATIVE: MainActivity$GameSurface.queueKey (classes.dex code_item 0x3d1d4)
 * and queueTouch (0x3d1f8) only wrap the input in GLSurfaceView.queueEvent;
 * the runnable cannot run until the current GL frame returns (onDrawFrame
 * calls NativeBridge.frame synchronously at 0x3cfb2), and the lambdas check
 * only started/failed/guestPaused — never a resource load. EventMgr's opcode
 * 38 (EventMgr_setTextScript @0x3e3fc) calls EventMgr_loadImage @0x3e4f8
 * (GM_LoadImage @0x3e3a8, synchronous) BEFORE installing the textbox at
 * 0x3e51c, so a key or touch that arrives during the load is delivered to the
 * owner installed after that frame — for a dialogue close-up, the normal
 * SKIP arm (EventMgr_checkTouchPoint @0x39b04 -> MainFrame_checkPointSoftKey
 * @0x5bb2c posts '#' -> EventMgr_KeyPressed @0x3d378-0x3d398 sets skip).
 *
 * The port's art load is asynchronous; this test drives the production
 * routeRoP2LogicalTap + rop2KeydownHandler and the pack-2 input queue
 * (rop2DeferInput / rop2FlushDeferredInputs) over the shipped scene-0
 * close-up with its PNG held pending.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, ROP2_NOKEY, ROP2_GF_DEFERRED_KEYS } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return APP_SOURCE.slice(found.start, found.end);
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

async function bootToCloseUp() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const cuRecord = manifestJson.records.find((r) => r.name === 'ic/IMG_CU_01');
  const cuSrcs = new Set((cuRecord?.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      if (cuSrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.dispatchEvent(1, 13); // scene-0 vending machine: function 16 op38 ic/IMG_CU_01
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && Number.isInteger(s.dialogue?.closeupId)) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.ok(Number.isInteger(s.dialogue?.closeupId), 'event 13 reaches its opcode 38 close-up line');
  return { boot, s, held };
}

/** The production document keydown listener body as an arrow expression. */
function keydownListenerCode() {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(APP_SOURCE.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  assert.ok(handler, 'the pack-2 keydown listener exists');
  return handler;
}

/** The production input queue + router/keydown handlers in one scope. */
function inputHarness(boot, latch) {
  const rec = { skip: 0, touched: [], notes: 0 };
  const dataset = {};
  const scope = {
    gate: { isCurrent: () => true },
    token: 's05',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture: () => { rec.notes += 1; }, handle() {} }, acquisition: { handleKey: () => 'none' } },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2MenuArt: null,
    rop2QuickMenuArtBlocked: () => false,
    rop2QuickMenuTap: () => false,
    rop2QmPublish: () => {},
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2KeyReleaseRoute: () => 'null-key',
    rop2WorldSaveModalInput: () => false,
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
    rop2MovieSkipArm: async () => { rec.skip += 1; return 'start-skip'; },
    rop2GameFrameOwnsKeys: () => false,
    rop2EventOwnsTouch: () => true,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS,
    rop2Hud: { eventZones: { left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 } } },
    document: { getElementById: () => null, dispatchEvent: () => {} },
    KeyboardEvent: class KeyboardEvent {
      constructor(type, init = {}) { this.type = type; this.key = init.key; this.bubbles = init.bubbles; }
      preventDefault() {}
      stopPropagation() {}
    },
    canvas: { width: 240, height: 400, dataset },
    rop2: {
      session: boot.session,
      dialogueInputBlocked: boot.dialogueInputBlocked,
      isScenePaintPending: () => false,
    },
  };
  const body = [
    hostFunction('rop2DeferInput'),
    hostFunction('rop2PendingLoadGate'),
    hostFunction('rop2FlushDeferredInputs'),
    hostFunction('routeRoP2LogicalTap'),
  ].join('\n');
  const factory = new Function('scope', `with (scope) {
    let rop2DeferredInputs = [];
    let rop2InDeferredReplay = false;
    let rop2DeferredRedeferred = false;
    const rop2KeydownListener = ${keydownListenerCode()};
    ${body}
    return {
      flush: rop2FlushDeferredInputs,
      keydown: rop2KeydownListener,
      tap: routeRoP2LogicalTap,
      queued: () => rop2DeferredInputs.map((e) => e.kind),
      queuedEntries: () => rop2DeferredInputs.map((e) => ({ kind: e.kind, x: e.x, y: e.y })),
    };
  }`);
  const api = factory(scope);
  // The queued key re-enters the real listener through a fresh DOM event.
  scope.document.dispatchEvent = (event) => api.keydown(event);
  return { ...api, rec, dataset, latch };
}

test('S05-09: a key and a tap that arrive during the close-up load are delivered after it', async () => {
  const { boot, s, held } = await bootToCloseUp();
  boot.noteDialogueArt({ wait: s.wait, dialogue: s.dialogue });
  assert.equal(boot.dialogueInputBlocked(), true, 'the close-up PNG load owns the frame');
  assert.equal(held.length, 1, 'the production loader started the ic/IMG_CU_01 request');

  const latch = createRoP2KeyLatch();
  const host = inputHarness(boot, latch);

  // The lower-right SKIP softkey tap arrives while the load runs.
  await host.tap(220, 390);
  assert.deepEqual(host.queued(), ['tap'], 'the tap waits behind the load');
  assert.equal(latch.touch, null, 'nothing reached the owner yet');
  assert.equal(host.dataset.rop2SoftkeyTap, '220,390:defer-dialogue-loading');

  // Then the '#' phone key (the same SKIP arm).
  let prevented = 0;
  host.keydown({ key: '#', target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
  assert.equal(prevented, 1);
  assert.deepEqual(host.queued(), ['tap', 'key'], 'FIFO: the tap then the key');
  assert.equal(host.rec.skip, 0, 'skip is not armed during the load');
  assert.equal(host.dataset.rop2SoftkeyTap, 'key:#:defer-dialogue-loading');

  // The image resolves: the gate opens and the queued input is delivered.
  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.dialogueInputBlocked(), false, 'the gate opens once the image is resident');
  assert.equal(host.flush(), true, 'the queued input is replayed');
  assert.deepEqual(host.queued(), [], 'the queue is drained');
  assert.deepEqual(latch.touch, { x: 220, y: 390 }, 'the SKIP tap reached the event owner (stored point)');
  assert.equal(host.rec.skip, 1, 'the # press reached the event owner skip arm');
  // The real gate at the production entry stays closed: re-deferral is not a drop.
  assert.equal(host.flush(), false, 'nothing left to replay');
});

test('S22-V01: the loading FIFO keeps every accepted press (no sixteen-event eviction)', async () => {
  const { boot, s, held } = await bootToCloseUp();
  boot.noteDialogueArt({ wait: s.wait, dialogue: s.dialogue });
  assert.equal(boot.dialogueInputBlocked(), true, 'the close-up PNG load owns the frame');

  const latch = createRoP2KeyLatch();
  const host = inputHarness(boot, latch);
  // MainActivity$GameSurface.queueKey/queueTouch (DEX 0x3d1d4/0x3d1f8) post
  // one runnable per event with no capacity limit; every accepted press waits
  // in order behind the synchronous frame.
  for (let i = 0; i < 17; i += 1) await host.tap(50 + i, 200);
  assert.equal(host.queuedEntries().length, 17, 'all seventeen accepted taps stay queued');
  assert.deepEqual(host.queuedEntries()[0], { kind: 'tap', x: 50, y: 200 },
    'the oldest accepted press is not evicted');

  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(host.flush(), true, 'the queued input is replayed');
  assert.deepEqual(host.queuedEntries(), [], 'the queue is drained');
  assert.deepEqual(latch.touch, { x: 50, y: 200 },
    'FIFO replay reaches the owner with the first accepted point');
});
