/**
 * S09-07 — Input-only redraws must not advance the dialogue typewriter or face animation.
 *
 * Native:
 * - EventMgr_KeyPressed @0x4964c: Selection up/down (0x32, 0x38, -1, -2) at
 *   0x496b0-0x49724 calls changeCMCursorEff(0,8) @0x496e4 and tails to
 *   MenuFrame_keyUpDown @0x49724. It does not call tickTextBox @0x48384 or
 *   drawNormalFace @0x48494.
 * - EventMgr_tickMovie @0x49d48: Choice arm @0x4a0a8-0x4a0b8 ticks the select
 *   prompt once per scheduled EventMgr_Render frame; ordinary talk @0x49fdc-0x49ff4
 *   likewise advances once per scheduled Render.
 * - Keys between scheduled timer frames must add zero typewriter ticks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const EXTRACT_NAMES = new Set(['rop3RenderRoomWithBand', 'rop3GameSlice']);
const EXTRACTED_FNS = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT_NAMES.has(node.id?.name)) {
    EXTRACTED_FNS.set(node.id.name, APP_SOURCE.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function createSinkRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {}, fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

test('S09-07: input-only repaints do not advance typewriter cursor between scheduled frames', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const host = createRoP3RepaintHost(boot);

  // Load opening scene and advance to spoken typing text 6 ("고맙다는 인사를 해야겠어.")
  boot.enterScene(0);
  const s = boot.session;
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue' && s.dialogue.rawText.includes('고맙다는')) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else s.tick();
  }
  assert.equal(s.wait, 'dialogue', 'reached opening dialogue wait');
  const text = s.dialogue.rawText;

  // Frame 1 (first render, untyped cursor 0 against stale pageLen):
  s._hostFrameSeq = 1;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  assert.equal(boot.dialogueRevealState().cursor, 0, 'frame 1 renders untyped (cursor 0)');

  // Frame 2 (first scheduled tickMovie step advances 2 bytes):
  s._hostFrameSeq = 2;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  const cursorAfterFrame2 = boot.dialogueRevealState().cursor;
  assert.equal(cursorAfterFrame2, 2, 'frame 2 advances cursor via tickTextBox to 2');

  // Input-only redraw (e.g. key pressed between scheduled frames, animate: false):
  // EventMgr_KeyPressed does not call tickTextBox @0x48384.
  await host.rop3PaintRoomAndDialogue(text, { animate: false });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'input-only repaint with animate:false must not advance typewriter cursor',
  );

  // Repeated input redraw within the same scheduled frame:
  await host.rop3PaintRoomAndDialogue(text, { animate: false });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'second input-only repaint must still keep cursor unchanged',
  );

  // Frame 3 (next scheduled timer frame):
  s._hostFrameSeq = 3;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2 + 2,
    'scheduled frame 3 advances cursor by exactly one step (2 bytes)',
  );
});

test('S09-07: scheduled frame consuming queued touch unpauses and advances typewriter cursor', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  boot.enterScene(16);
  const s = boot.session;
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [];
  s.skipping = false;

  const maps = readJson(path.join(A3, 'maps.json'));
  const scene16 = maps.scenes.find((sc) => sc.id === 16);
  let chosen = null;
  for (const f of scene16.functions.chunks) {
    for (const o of s.decodeFunction(s.mapsById.get(16), f.id)) {
      if ([49, 50, 56].includes(o.opcode) && o.operands.at(-1) === 3) {
        chosen = { function: f.id, ...o };
        break;
      }
    }
    if (chosen) break;
  }
  assert.ok(chosen, 'found shipped text 3 instruction in scene 16');
  s.execute({ id: chosen.function, pc: 0 }, chosen);

  const host = createRoP3RepaintHost(boot);
  // Extract production rop3GameSlice from src/app.js
  const c = host.context;
  Object.assign(c, {
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null },
    rop3Mini: null,
    rop3Host: { audio: { poll() {} }, saves: {} },
    syncRoP3SelectMount() {},
    drainRoP3Audio() {},
    rop3PublishWorld3Dispatch() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3Fx: {},
    rop3PaintWaitOverlays() {},
  });
  const funcs = vm.runInNewContext(
    `${EXTRACTED_FNS.get('rop3RenderRoomWithBand')}\n${EXTRACTED_FNS.get('rop3GameSlice')}\n;({ rop3GameSlice });`,
    c,
  );
  const fullHost = { ...host, ...funcs };

  // Step typewriter until paused at the backtick pause (cursor 27):
  for (let i = 0; i < 80 && !boot.dialogueRevealState().paused; i += 1) {
    await fullHost.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  }
  const stateBeforeTouch = boot.dialogueRevealState();
  assert.equal(stateBeforeTouch.cursor, 27, 'text reached backtick pause at cursor 27');
  assert.equal(stateBeforeTouch.paused, true, 'dialogue is paused');

  // Input-only repaint while paused: cursor must stay 27:
  await fullHost.rop3PaintRoomAndDialogue(s.dialogue.rawText, { animate: false });
  assert.equal(boot.dialogueRevealState().cursor, 27, 'input repaint keeps cursor 27');

  // Queue a touch for the upcoming scheduled frame:
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  boot.dialogueTouchPending = { lx: 120, ly: 200 };

  // Scheduled frame consumes the touch during EventMgr_Proc (0x49948-0x49958)
  // and advances the typewriter during EventMgr_Render (0x49fdc -> 0x48384 -> 0x4823c)
  await fullHost.rop3GameSlice();
  const stateAfterTouch = boot.dialogueRevealState();
  assert.equal(stateAfterTouch.paused, false, 'touch unpauses the dialogue box');
  assert.equal(
    stateAfterTouch.cursor,
    29,
    'scheduled frame consuming queued touch advances cursor 27 -> 29 on the release frame',
  );

  // Next scheduled frame advances by another step:
  s._hostFrameSeq += 1;
  await fullHost.rop3GameSlice();
  assert.equal(boot.dialogueRevealState().cursor, 31, 'following frame advances cursor 29 -> 31');
});
