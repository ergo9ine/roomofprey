/** S21-13 — an on-demand close-up load owns the frame and input.
 *
 * NATIVE EventMgr_setTextScript opcode 38 arm: jump table 0x3e438 ->
 * 0x3e4ec calls EventMgr_loadImage @0x3e4f8 (GM_LoadImage is synchronous,
 * 0x3e3a8) before installing the textbox at 0x3e51c. Java_co_kr_eamobile_
 * CletEntry_nativeLoop @0x7cdec takes the shared mutex at 0x7ce04, runs
 * timerLoop + updateScreen, and unlocks at 0x7ce24; nativeKeyHandleEvent
 * @0x7cea8 takes the same mutex, so no key or later update can pass a
 * running resource load.
 *
 * The test boots the shipped scene-0 vending-machine event 13 (function 16
 * opcode 38 [1,102,45]) with the ic/IMG_CU_01 PNG held unresolved, and runs
 * the boot-owned gate (noteDialogueArt / dialogueInputBlocked) plus the
 * extracted document keydown handler.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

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
    loadImage(src, format) {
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
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  s.dispatchEvent(1, 13);
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && Number.isInteger(s.dialogue?.closeupId)) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.ok(Number.isInteger(s.dialogue?.closeupId), 'event 13 reaches its opcode 38 close-up line');
  return { boot, s, held, renderer };
}

function makeGate(boot) {
  return { fn: { rop2NoteDialogueArt: boot.noteDialogueArt, rop2DialogueInputBlocked: boot.dialogueInputBlocked } };
}

function sliceFunction(name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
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
  return found ? source.slice(found.start, found.end) : null;
}

/** A boot whose ic/IMG_CU_01 load stays pending, so noteDialogueArt arms the
 *  real gate and the renderer request is visible. */
async function createGateBoot() {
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
    loadImage(src, format) {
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
  return { boot, held };
}

function dialogueSession() {
  const s = {
    wait: 'dialogue',
    dialogue: { textId: 44, face: null },
    mapId: 0,
    effects: [],
    funcQueue: [],
    tick() {},
    snapshot() { return { wait: s.wait, dialogue: s.dialogue, queue: [], skipping: false, error: null }; },
    requestDialogueAdvance() { s.dialogue = { textId: 45, closeupId: 1, face: null }; return true; },
  };
  return s;
}

test('S21-13 the close-up art gate holds the event owner until the image resolves', async () => {
  const { boot, s, held } = await bootToCloseUp();
  const { fn } = makeGate(boot);
  const snap = { wait: s.wait, dialogue: s.dialogue };
  fn.rop2NoteDialogueArt(snap);
  assert.equal(fn.rop2DialogueInputBlocked(), true, 'the load owns the frame and input');
  assert.equal(held.length, 1, 'the production loader started the ic/IMG_CU_01 request');
  const frameBefore = s.gameFrameCount;
  for (let i = 0; i < 10; i += 1) {
    // The production pump runs NO slice while the gate is closed.
    if (!fn.rop2DialogueInputBlocked()) s.tick(50);
  }
  assert.equal(s.gameFrameCount, frameBefore, 'no VM frame passes the load');
  assert.equal(s.dialogue, snap.dialogue, 'the textbox state cannot change under the load');
  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(fn.rop2DialogueInputBlocked(), false, 'the gate opens once the image is resident');
});

test('S21-13/S05-09 # is deferred, not dropped, while the close-up art load is in flight', () => {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(source.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handlerCode = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  assert.ok(handlerCode, 'pack-2 keydown handler found');
  const rec = { skipped: 0, prevented: 0, tapped: [], deferred: [] };
  const scope = {
    gate: { isCurrent: () => true },
    token: 's21',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture() {} }, acquisition: { handleKey: () => 'none' } },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2NativeKeyForBrowserKey: () => 0x23,
    rop2MovieSkipArm: () => { rec.skipped += 1; return Promise.resolve('start-skip'); },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyIntent: () => '#',
    rop2KeyLatch: { code: -1 },
    rop2GameFrameOwnsKeys: () => false,
    rop2DeferInput: (entry) => { rec.deferred.push(entry); },
    rop2: {
      isScenePaintPending: () => false,
      dialogueInputBlocked: () => true, // the close-up load owns the frame
      session: { wait: 'dialogue', snapshot: () => ({ error: null, wait: 'dialogue', queue: [], skipping: false }) },
    },
    canvas: { dataset: new Proxy({}, { set(obj, key, value) { rec.tapped.push([key, value]); obj[key] = value; return true; } }) },
  };
  const handler = new Function('scope', `with (scope) { return ${handlerCode}; }`)(scope);
  handler({ key: '#', target: null, preventDefault: () => { rec.prevented += 1; }, stopPropagation: () => {} });
  assert.equal(rec.skipped, 0, 'EventMgr_KeyPressed # skip does not run under the load');
  assert.equal(rec.prevented, 1);
  assert.equal(rec.deferred.length, 1, 'the press waits in the GL-style input queue');
  assert.equal(rec.deferred[0].kind, 'key');
  assert.deepEqual(rec.tapped.at(-1), ['rop2SoftkeyTap', 'key:#:defer-dialogue-loading']);
});

test('S21-13 production advance (rop2AdvanceDialogueTap) arms the gate for the installed close-up', async () => {
  const { boot, held } = await createGateBoot();
  const session = dialogueSession();
  const body = sliceFunction('rop2AdvanceDialogueTap');
  assert.ok(body, 'rop2AdvanceDialogueTap parses');
  const scope = {
    rop2: {
      session,
      completeDialogueReveal: () => 'none',
      turnDialoguePage: () => 'close',
      dialogueRevealState: () => ({ armed: false, page: 0, pageCount: 1 }),
      primeFrameArt: () => {},
      noteDialogueArt: boot.noteDialogueArt,
      dialogueInputBlocked: boot.dialogueInputBlocked,
    },
    canvas: { dataset: {} },
    syncRoP2DialoguePaging: () => null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2PrevWait: null,
  };
  const run = new Function('scope', `with (scope) {
${body}
return rop2AdvanceDialogueTap;
}`)(scope);
  assert.equal(run(), 'close');
  assert.deepEqual(session.dialogue, { textId: 45, closeupId: 1, face: null });
  assert.equal(boot.dialogueInputBlocked(), true, 'the advance arms the synchronous-load gate');
  assert.equal(held.length, 1, 'the close-up request is in flight before input returns');
});

test('S21-13 production world dispatch (rop2DrainWorldDispatch) arms the gate too', async () => {
  const { boot, held } = await createGateBoot();
  const session = dialogueSession();
  // The dispatched script has already installed its close-up dialogue.
  session.dialogue = { textId: 45, closeupId: 1, face: null };
  const body = sliceFunction('rop2DrainWorldDispatch');
  assert.ok(body, 'rop2DrainWorldDispatch parses');
  const scope = {
    rop2: {
      session,
      primeFrameArt: () => {},
      noteDialogueArt: boot.noteDialogueArt,
      dialogueInputBlocked: boot.dialogueInputBlocked,
      syncSceneFromVm: () => {},
    },
    canvas: { dataset: {} },
    rop2WorldPendingDispatch: null,
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav: () => {},
  };
  const run = new Function('scope', `with (scope) {
${body}
return rop2DrainWorldDispatch;
}`)(scope);
  await run({ verbLabel: 'world:press:hotspot', kind: 'hotspot', trigger: 1, eventId: 13, mapBefore: 0, effectsBefore: 0, dispatched: true, okSeq: 1 });
  assert.equal(boot.dialogueInputBlocked(), true, 'the world-dispatch tail arms the gate');
  assert.equal(held.length, 1, 'the close-up request is in flight before the host consumes input');
});
