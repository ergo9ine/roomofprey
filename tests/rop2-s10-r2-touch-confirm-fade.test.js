/** Pack-2 S10-02 (round 2): a tap that confirms the choice closes its box on the tap frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (MainFrame[0] += 1,
 *    @0x5bf9c) BEFORE MainFrame_Render @0x68c84.
 *  - EventMgr_Render @0x3fb08 services the stored touch at 0x3fcb8..0x3fcc4
 *    (MainFrame_isTouchState -> EventMgr_checkTouchPoint @0x39b04) before
 *    tickEvent (0x3fb5c) and drawSelect (0x3fc04). A tap on the current row is
 *    the OK key (EventMgr_checkTouchSelect @0x3999c -> @0x39ad4), whose confirm
 *    arm (0x3d3a0-0x3d3dc) tail-calls EventMgr_keyPressedInTextBox; on the typed
 *    last page that reaches EventMgr_initTextBox @0x3a3b8, `str #0,[MainFrame]`
 *    @0x3a410.
 *  - EventMgr_drawSelect @0x3d8fc steps its close phase at the tail
 *    (0x3dbf8-0x3dc20) only when MainFrame[0] & 1 == 0: the tap frame's word is
 *    already 0, so phase 1 -> 2 right on the tap frame. A key confirm lands
 *    between frames, the next Process makes the word 1: phases 1,1,2,2,...
 *    => key 15 frames incl. the closing one, tap 14.
 *
 * The test drives the production host (rop2GameSlice, routeRoP2LogicalTap, the
 * rop2EventTouchFrame head, the app.js select seam), the real select adapter and
 * the real boot/VM select commit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { rop2SelectGeometryFromTexts } from '../src/render/rop2/select.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { APP_SRC, buildHostHarness } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: Process before Render, touch before drawSelect, initTextBox zero, tail parity test', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x68c80, 0xebffccc5, 'timerCB: bl MainFrame_Process'],
    [0x68c84, 0xebffcae0, 'timerCB: bl MainFrame_Render (after Process)'],
    [0x3fcb8, 0xeb0070a8, 'EventMgr_Render: bl MainFrame_isTouchState'],
    [0x3fcc4, 0xebffe78e, 'EventMgr_Render: bl EventMgr_checkTouchPoint'],
    [0x3a410, 0xe5805000, 'initTextBox: str #0,[MainFrame]'],
    [0x3dc00, 0xe3130001, 'drawSelect tail: tst MainFrame[0],#1'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}

/** The production select seam (app.js rop2Session: selectState / selectConfirm / ...), extracted as text. */
function makeSelectSeam(rop2, canvas) {
  const start = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const end = APP_SRC.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select seam text found in app.js');
  const body = `
    const rop2VmFn = (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error('missing ' + name);
      return fn;
    };
    return {
      ${APP_SRC.slice(start, end)}
    };`;
  return new Function('rop2', 'canvas', 'openRoP2SelectMenuOverSelect', body)(rop2, canvas, () => {});
}

/** The opening tutorial choice (op64/65) with the host wired like startRoP2. */
async function bootHostAtSelect({ typed }) {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const session = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && session.wait !== 'select'; n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select', 'the opening tutorial choice');
  boot.tickDialogueReveal(); // arm the body box
  if (typed) {
    for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
    assert.equal(boot.dialogueRevealState().complete, true, 'the question is fully typed');
  }

  const canvas = { dataset: {}, width: 240, height: 400 };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = { eventZones: {
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
  } };
  const factory = buildHostHarness();
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  // The production select adapter over the production app.js select seam.
  const seam = makeSelectSeam(rop2, canvas);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { boot, session, host, rop2KeyLatch, adapter, seam };
}

function rowCenter(seam, row) {
  const sel = seam.selectState();
  const geometry = rop2SelectGeometryFromTexts(sel.options.map((o) => String(o.labelText ?? '')), {
    lcdW: 240, lcdH: 400, showY: seam.selectShowY(),
  });
  const r = geometry.rows[row];
  return { x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) };
}

/** closePhase each slice leaves for the paint, until the choice closes. */
async function fadeFrames(session, host, { first = [] } = {}) {
  const seen = [...first];
  for (let f = 0; f < 24 && session.wait === 'select'; f += 1) {
    host.rop2GameSlice();
    await Promise.resolve();
    seen.push(session.wait === 'select' ? session.select.closePhase : 'closed');
    if (session.wait !== 'select') break;
  }
  return seen;
}

const SKIP = !HAVE_ASSETS2 && 'public/assets2 not staged';
const TOUCH_FADE = [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed'];
const KEY_FADE = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed'];

test('S10-02: tapping the highlighted row of a fully typed question closes in 14 frames (EventMgr_Render @0x3fcb8)', { skip: SKIP }, async () => {
  const { session, host, rop2KeyLatch, seam } = await bootHostAtSelect({ typed: true });
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  assert.deepEqual(rop2KeyLatch.touch, { x: p.x, y: p.y }, 'the press only parks the point');
  assert.equal(session.select.closePhase, 0, 'nothing is committed at input time');
  assert.deepEqual(await fadeFrames(session, host), TOUCH_FADE);
});

test('S10-02: the tap frame itself ends on the reset word, so its drawSelect tail steps 1 -> 2 (@0x3dc00)', { skip: SKIP }, async () => {
  const { session, host, seam } = await bootHostAtSelect({ typed: true });
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  host.rop2GameSlice();
  await Promise.resolve();
  assert.equal(session.select.closePhase, 1, 'the tap frame draws phase 1');
  assert.equal(session.gameFrameCount, 0, 'MainFrame[0] is the initTextBox zero at the end of the tap frame (even)');
  host.rop2GameSlice();
  assert.equal(session.select.closePhase, 2, 'the tap frame tail stepped: the next frame draws phase 2');
  host.rop2GameSlice();
  assert.equal(session.select.closePhase, 2, 'odd word: no step');
});

test('S10-02: a keyboard confirm lands between frames and keeps 15 frames (unchanged)', { skip: SKIP }, async () => {
  const { session, host, adapter } = await bootHostAtSelect({ typed: true });
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.equal(session.gameFrameCount, 0, 'initTextBox zero between frames');
  assert.deepEqual(await fadeFrames(session, host), KEY_FADE.slice(0, 15));
});

test('S10-02: a tap while the question still types does not touch MainFrame (no initTextBox)', { skip: SKIP }, async () => {
  const { session, host, seam } = await bootHostAtSelect({ typed: false });
  const word = session.gameFrameCount;
  const p = rowCenter(seam, session.select.selected);
  await host.routeRoP2LogicalTap(p.x, p.y);
  host.rop2GameSlice();
  await Promise.resolve();
  assert.equal(session.select.closePhase, 1);
  assert.equal(session.gameFrameCount, word + 1, 'only the frame head step: the typed-out box stays up');
});
