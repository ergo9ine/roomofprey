// Consolidated unit suite (18 source files): tests/unit/rop3/rop3-slices-s01-12-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import * as W3 from '../../../src/packs/rop3/core/world.js';
import { rop3BattleState } from '../../../src/packs/rop3/render/battle.js';
import { createRoP3FaceState } from '../../../src/packs/rop3/render/faces.js';
import { isMovingPaperMot } from '../../../src/packs/rop3/render/menu.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../../../src/packs/rop3/render/missionpop.js';
import { describeRoP3KeywordNative, nbChangeCmEff, nbCharKey, nbCharOpen, nbCharTap, nbCmEffState, nbKeywordKey, nbKeywordLatchAfterPress, nbKeywordOpen, nbKeywordTap, paintRoP3NotebookOps, rop3NotebookOps, rop3NotebookText } from '../../../src/packs/rop3/render/notebook.js';
import * as NB from '../../../src/packs/rop3/render/notebook.js';
import { layoutRoP3Text } from '../../../src/packs/rop3/render/text.js';
import { ROP3_TALK_SPEED, rop3Cells, rop3DrawWalk, rop3OpenTextBox, rop3TextBoxDrawPlan, rop3TextBoxTick } from '../../../src/packs/rop3/render/textbox.js';
import * as CATNS from '../../../src/packs/rop3/resources/catalogs.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/ui/select.js';
import { makeCanvas } from '../../helpers/rop3-s06-assets.js';
import { reachPregameLeaf } from '../../helpers/rop3-s07-pregame-route.js';
import { bootRoP3, rop3Profile, rop3SaveEnvelope } from '../../helpers/rop3-s12-boot.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path, { resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-s09-keyword-footer-anchor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s09-keyword-footer-anchor", async () => {
/** S09-03: Keyword room/character footer right-anchor matches native HF_DrawItemTextAnchorH2.
 *
 *  KeywordMenu_drawBg @0x6be3c (0x6c454-0x6c46c formats "%s/%s" from keyword room
 *  and character; 0x6c488-0x6c4c0 calls HF_DrawItemTextAnchorH2 @0x670c8 at
 *  CX+106, CY+129 [out-of-game -12], width 212, end strlen-1, right anchor 2).
 *
 *  HF_DrawItemTextAnchorH2 @0x670c8 (0x67168-0x67184) anchor-2 right alignment
 *  measures with HF_GetWidth2 @0x62e3c (which returns 1 + bounded advance sum)
 *  and subtracts its result from anchor x: `r8 = x - w`.
 *
 *  For shipped 감옥/류태현 (11 bytes): pen sum is 62, 1-based native width is 63.
 *  With CX=120, x is 226, so the native origin is 226 - 63 = 163 (not 226 - 62 = 164).
 */


test('S09-03: KeywordMenu footer right anchor subtracts native 1-based bounded width (HF_DrawItemTextAnchorH2 @0x670c8)', () => {
  const st = {
    cat: 0,
    tab: 0,
    mm: { cur: 0, top: 0, count: 1 },
    cm: nbCmEffState(),
    ids: [0],
  };
  const ctx = {
    st,
    inGame: true,
    paperMot: 0xd,
    lcd: { CX: 120, CY: 200, W: 240, H: 400 },
    miniMapIdx: 0,
    keyCnt: 1,
    textWidth: () => 10,
    textLen: (t) => t.length,
    maxFrame: () => 1,
    getSwitchKeyword: () => 2, // read
    roomOf: () => 0,
    charOf: () => 0,
    textOf: (k) => {
      if (k === 'RoomTitle:0') return '감옥';
      if (k === 'CharName:0') return '류태현';
      if (k === 'KeywordSubect:0') return '수기';
      return '';
    },
  };

  const calls = describeRoP3KeywordNative(ctx);
  // Find footer call ['HF_DrawItemTextAnchorH2', 'BUF', 226, 329, 212, 'S:감옥/류태현', 0, 0, 10, 2]
  const footerCall = calls.find((c) => c[0] === 'HF_DrawItemTextAnchorH2' && c[9] === 2);
  assert.ok(footerCall, 'footer call present in describeRoP3KeywordNative');
  assert.equal(footerCall[2], 226, 'footer call anchor x is CX + 106 = 226');

  const ops = rop3NotebookOps([footerCall], { text: (tok) => rop3NotebookText(tok) });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].kind, 'nbpage');
  assert.equal(ops[0].anchor, 2);

  const drawOrigins = [];
  const font = {
    font: {},
    layout: (val, opt) => layoutRoP3Text(val, opt),
    drawPage: (_target, _font, page, originX, originY) => {
      drawOrigins.push({
        text: page.lines[0]?.items?.map((it) => it.char).join(''),
        originX,
        originY,
      });
    },
  };

  paintRoP3NotebookOps({}, ops, { font });
  assert.equal(drawOrigins.length, 1);
  assert.equal(drawOrigins[0].text, '감옥/류태현');
  // Native HF_GetWidth2 is 1 + 5*11 + 7 = 63. Anchor x (226) - 63 = 163.
  assert.equal(drawOrigins[0].originX, 163);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s09-special-ending-control-bytes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s09-special-ending-control-bytes", async () => {
/** S09-05: Special-ending garbled text consumes raw CP949 control bytes.
 *
 *  HF_DrawTextAnchorH2ForPanicR @0x6631c:
 *    - 0x66600 dispatches speed control byte 0x27 ("'").
 *    - 0x669a4 loads the next unsigned raw byte from [r6, #1], subtracts 0x30,
 *      sign-extends, and calls EventMgr_setTextSpeed @0x41818.
 *    - EventMgr_setTextSpeed @0x41818 (0x41828) stores the low byte to em+0x8a.
 *    - EventMgr_setCurLineLength @0x48288-0x482a8 indexes TALK_SPEED @0xa805c
 *      unboundedly by em+0x8a.
 *    - 0x66840 advances two bytes past the control and its operand byte; an
 *      orphan CP949 trail byte >= 0x80 re-enters the Hangul KS-index path
 *      (@0x66604 -> @0x66778 -> @0x669d4).
 *
 *  Shipped SCR_M_131 text 32:
 *    "깜빡 잠이 들었'S'하'보넨fddg'네'seld요"
 *    CP949 bytes for '하 (0xc7, 0xcf) and '네 (0xb3, 0xd7):
 *    - 'S' writes speed 35 (0x53 - 0x30)
 *    - '하 writes speed 151 (0xc7 - 0x30); orphan trail 0xcf swallows "'"
 *    - '네 writes speed 131 (0xb3 - 0x30); orphan trail 0xd7 swallows "'"
 *    TALK_SPEED[131] is 5 (advances 1 glyph / 6 ticks), NOT TALK_SPEED[244] = 49.
 */


test('S09-05: Special-ending garbled text consumes raw CP949 control bytes (HF_DrawTextAnchorH2ForPanicR @0x669a4)', () => {
  const raw = "깜빡 잠이 들었'S'하'보넨fddg'네'seld요";
  const cells = rop3Cells(raw);

  // 1. Direct rop3DrawWalk over the cells
  const walk = rop3DrawWalk(cells, { start: 0, end: cells.length, width: 220, pauseSkip: 0x7f });
  const speedControls = walk.controls.filter((c) => c.kind === 'speed');
  assert.equal(speedControls.length, 3);
  assert.deepEqual(
    speedControls.map((c) => c.value & 0xff),
    [35, 151, 131],
    'speed controls must consume raw CP949 byte operands: [35, 151, 131]'
  );

  // 2. Production rop3OpenTextBox and tick path
  const tb = rop3OpenTextBox({ raw, op: 56, width: 220 });
  // Tick once to measure page length
  rop3TextBoxTick(tb);
  assert.ok(tb.pageLen > 0, 'textbox measured pageLen');

  // Reveal to end of page (like pressing OK during typing)
  tb.cursor = tb.pageLen;
  rop3TextBoxTick(tb);

  assert.equal(tb.speed, 131, 'final speed byte in tb.speed must be 131');
  assert.equal(ROP3_TALK_SPEED[tb.speed], 5, 'TALK_SPEED[131] must be 5');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s09-v01-battle-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s09-v01-battle-skip", async () => {
/**
 * S09-V01 — Skipping battle text desynchronizes the portrait/blink clock by one step.
 *
 * Native:
 * - EventMgr_KeyPressed @0x49760-@0x49868: '#' during battle text (em+0x74 != 0 @0x49764)
 *   runs bl initBattleTextBox @0x48b10 at key time before setting skip=1 (@0x4976c-@0x49774);
 *   talk text sets skip only.
 * - EventMgr_initBattleTextBox @0x48b10: bl MainFrame_Get @0x48b54, str 0,[r0] @0x48b5c zeroes
 *   MainFrame[0] at key time, and clears cursor/page/len/dwell.
 * - EventMgr_movieSkip @0x49964: Classes 44/45 (battle text) branch to @0x49b6c (drawText + return 1,
 *   NO initTextBox); classes 48/54/55/56 branch to @0x49b78 (initTextBox + return 1).
 * - MainFrame_Process @0x6e4d8: MainFrame[0] + 1 every frame, including skip frames.
 * - Clock parity: Clock is 0 at key time, 1 at end of first skip frame, and +1/frame after.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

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

test('S09-V01: battle text skip zeroes clock at key time and steps to 1 on first skip frame', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  s.loadMap(131);

  // Set up an active battle text wait (opcode 45 / battleFace: true)
  s.dialogue = { rawText: 'Battle text line', opcode: 45, battleFace: true, mode: 0 };
  s.wait = 'dialogue';
  s._mainFrameCount = 5;

  // Initial paint so boot dialogueBox is active:
  boot.paintDialogue(s.dialogue.rawText);

  // Press '#' to skip at key time:
  // Native EventMgr_KeyPressed @0x49864 runs initBattleTextBox @0x48b10, zeroing MainFrame[0] at key time
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 0, 'MainFrame count must be zeroed at key time on battle skip');
  assert.equal(boot.evtClockNo(), 0, 'Boot evtClock must be zeroed at key time on battle skip');

  // First skip frame tick:
  // MainFrame_Process @0x6e4d8 steps counter 0 -> 1.
  // EventMgr_movieSkip @0x49b6c for class 45 only draws text and does NOT call initTextBox.
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must step from 0 to 1 on first skip frame');
  assert.equal(boot.evtClockNo(), 1, 'Boot evtClock must step from 0 to 1 on first skip frame');

  // Second skip frame tick:
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 2, 'MainFrame count steps to 2 on second skip frame');
  assert.equal(boot.evtClockNo(), 2, 'Boot evtClock steps to 2 on second skip frame');

  // Normal talk text skip: does not run initBattleTextBox at key time, but runs initTextBox in movieSkip drain
  s.dialogue = { rawText: 'Normal talk text', opcode: 48, battleFace: false, mode: 0 };
  s.wait = 'dialogue';
  s._mainFrameCount = 5;
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 5, 'Normal dialogue does not zero clock at key time');
  s.tick(50);
  assert.equal(s._mainFrameCount, 0, 'Normal dialogue skip calls initTextBox in movieSkip, zeroing clock to 0');
});

test('S09-V01: shipped battle inter-line delay skip zeroes clock at key time and synchronizes on first skip frame', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;

  // Shipped SCR_M_09 F42: active battle with eight op45 lines followed by op13(10) delay at +60
  boot.enterScene(9);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 42, pc: 0, instructions: s.decodeFunction(s.mapsById.get(9), 42) }];
  s.skipping = false;
  s.pump();

  for (let i = 0; i < 1000 && s.wait !== 'delay'; i += 1) {
    if (s.wait === 'dialogue') {
      boot.tickDialogueReveal();
      s.advanceDialogue();
    }
    s.tick(50);
  }
  assert.equal(s.wait, 'delay', 'reached shipped battle delay');
  assert.equal(s.faces3?.bt?.e74, 1, 'battle active flag em+0x74 is set');

  // Step two delay frames with room render:
  for (let i = 0; i < 2; i += 1) {
    s.tick(50);
    boot.stepDialogueSkipClock();
  }
  assert.ok(s._mainFrameCount > 0, 'VM clock is positive before skip');
  assert.ok(boot.evtClockNo() > 0, 'boot clock is positive before skip');

  // Key-time '#' skip during battle delay:
  // Native EventMgr_KeyPressed @0x49760-@0x49768 tests em+0x74 != 0 and calls initBattleTextBox @0x48b10,
  // zeroing MainFrame[0] at key time regardless of opcode/wait.
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 0, 'MainFrame count must be zeroed at key time during battle delay');
  assert.equal(boot.evtClockNo(), 0, 'Boot evtClock must be zeroed at key time during battle delay');

  // First skip frame:
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 1, 'MainFrame count steps to 1 on first skip frame');
  assert.equal(boot.evtClockNo(), 1, 'Boot evtClock steps to 1 on first skip frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-05-choice-nav.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-05-choice-nav", async () => {
/**
 * S10-05 — Choice navigation repaints must not advance the question or check-sprite animation outside the game frame clock.
 *
 * Native:
 * - EventMgr_KeyPressed @0x4964c: UP/DOWN arm 0x496dc-0x49724 calls changeCMCursorEff(0,8)
 *   @0x496e4 and moves cursor via MenuFrame_keyUpDown @0x77970; it never calls tickTextBox
 *   @0x48384 or setCurLineLength @0x4823c.
 * - EventMgr_tickMovie @0x49d48: Choice arm @0x4a0a8-0x4a0b8 calls tickTextBox once during
 *   the scheduled EventMgr_Render frame.
 * - MenuFrame_drawCMEff @0x78a98: Steps the check-sprite cell during EventMgr_Render frames,
 *   never on input events.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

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

test('S10-05: choice navigation repaints keep prompt cursor and check-sprite cell unchanged', { skip: !HAVE }, async () => {
  const renderer = createSinkRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;

  // Set up an op90 timed choice with a question prompt
  s.loadMap(131);
  s.execute({ id: 0, pc: 0 }, { opcode: 90, operands: [10, 1, 10, 11, 12, 1], offset: 0 });
  assert.equal(s.wait, 'select', 'session is waiting on choice');

  // Pre-load check-sprite art
  boot.selectCmEff(8);
  boot.drawSelectCMEff(renderer.ctx, { x: 10, y: 10 });
  await new Promise((resolve) => setTimeout(resolve, 50));

  let lastDrawnCm = null;
  const selectAdapter = createRoP3SelectAdapter({
    session: {
      selectState: () => s.select,
      selectShift: (d) => s.moveSelectCursor(d),
      selectConfirm: (r, id) => s.beginSelectConfirm(r, id),
      selectBack: () => true,
    },
    ctx: renderer.ctx,
    publish: () => {},
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 140,
    selectContentH: () => 100,
    selectCmEff: (action) => boot.selectCmEff(action),
    paintAssets: () => ({
      cmEff: (ctx, op) => {
        lastDrawnCm = boot.drawSelectCMEff?.(ctx, op);
        return lastDrawnCm;
      },
    }),
  });
  selectAdapter.mount();

  // Frame 1: First render of prompt (untyped, cursor 0)
  s._hostFrameSeq = 1;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 1 });
  // Frame 2: Step prompt typing once
  s._hostFrameSeq = 2;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 2 });
  const cursorAfterFrame2 = boot.dialogueRevealState().cursor;
  assert.ok(cursorAfterFrame2 > 0, 'prompt cursor stepped on scheduled frame 2');

  // Input navigation key 1 (DOWN moves none -> row 0):
  selectAdapter.handleKey('down');
  // Input-only repaint 1 (advanceMs = 0):
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: false });
  selectAdapter.paint(0);

  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'DOWN navigation key repaint must not advance question cursor',
  );
  assert.equal(lastDrawnCm?.cell, 0, 'first input repaint draws cell 0');

  // Input-only repaint 2 before scheduled timer frame:
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: false });
  selectAdapter.paint(0);

  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'second input repaint must keep question cursor unchanged',
  );
  assert.equal(
    lastDrawnCm?.cell,
    0,
    'check-sprite cell must remain 0 across multiple input repaints before scheduled frame',
  );

  // Scheduled timer frame arrives (advanceMs = 50, advanceToken = 3):
  s._hostFrameSeq = 3;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 3 });
  selectAdapter.paint(50);

  assert.ok(
    boot.dialogueRevealState().cursor > cursorAfterFrame2,
    'scheduled frame 3 advances question cursor',
  );
  assert.equal(
    lastDrawnCm?.cell,
    0,
    'scheduled frame 3 draws cell 0 then advances to cell 1',
  );

  // Confirm choice on scheduled frame (starts close animation, closePhase > 0):
  selectAdapter.handleKey('OK');
  s._hostFrameSeq = 4;
  selectAdapter.paint(50);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'scheduled close frame 4 draws cell 1',
  );

  // Key pressed during close phase / between scheduled frames:
  // Native MenuFrame_drawCMEff @0x78a98 draws the current cell (0x78b04) and increments
  // for the NEXT frame (0x78b28). EventMgr_KeyPressed @0x496d0-0x496d8 ignores keys during
  // close phase with no draw. A non-advancing host repaint must replay the last drawn cell 1.
  const ignored = selectAdapter.handleKey('up');
  assert.equal(ignored, 'answered', 'key during close phase is ignored');
  selectAdapter.paint(0);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'non-advancing repaint after scheduled close frame must replay last drawn cell 1 (not pre-draw cell 2)',
  );

  // Repeated non-advancing repaint:
  selectAdapter.paint(0);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'repeated non-advancing repaint must continue to replay cell 1',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-01-choice-first-key-interval.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-01-choice-first-key-interval", async () => {
/** S10-01: First keyboard selection loses its key-to-frame countdown interval.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_KeyPressed @0x4964c: UP/DOWN on "none" cursor (0x49848-0x49860) writes cursor 0
 *    (@0x4984c) and calls EventMgr_STimerPause(0) immediately when the clock was paused
 *    (@0x49850-0x49860).
 *  - EventMgr_STimerPause @0x4288c: 0x428c8-0x428d0 stores MC_knlCurrentTime in eventManager+0x440
 *    as the start timestamp.
 *  - EventMgr_drawSTimer @0x48ec0-0x48f18: recomputes elapsed from banked + now - start;
 *    key at 1793650000990 and draw at 1793650001000 count 10 ms and display 9 seconds.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });

let fnSlice = null;
let fnOpenMenu = null;
const selectMethodSnippets = [];

function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) {
      if (p.key?.name && p.key.name.startsWith('select')) {
        selectMethodSnippets.push(appSrc.slice(...p.range));
      }
    }
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') {
    fnSlice = appSrc.slice(...node.range);
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3OpenGameMenu') {
    fnOpenMenu = appSrc.slice(...node.range);
  }
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') walk(v);
  }
}
walk(ast);

test('guest words: KeyPressed starts STimer at key event and stores MC_knlCurrentTime', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49848, 0xe5d23450, 'ldrb r3, [r2, #0x450] (check if timer was paused)'],
    [0x4984c, 0xe1c870b0, 'strh r7, [r8] (cursor row = 0)'],
    [0x49850, 0xe3530000, 'cmp r3, #0'],
    [0x49858, 0xe1a00007, 'mov r0, r7 (r0 = 0 -> pause flag = 0)'],
    [0x49860, 0xeaffe409, 'b #0x4288c <EventMgr_STimerPause>'],
    [0x428c8, 0xeb014405, 'bl MC_knlCurrentTime'],
    [0x428cc, 0xe3a03d11, 'mov r3, #0x440'],
    [0x428d0, 0xe18400f3, 'strd r0, r1, [r4, r3] (store 64-bit start time)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function openTimedSelect(secs = 10) {
  // op90 [secs, style=1, prompt=44, row1=45, row2=46, group=1]
  const hex = `5a${secs.toString(16).padStart(2, '0')}012c2d2e01`;
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, secs);
  return s;
}

function extractProductionRop3Session(session) {
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null },
    rop3OpenGameMenu: () => 'menu',
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`globalThis.sessionSeam = { ${selectMethodSnippets.join(',\n')} };`, ctx);
  return ctx.sessionSeam;
}

test('S10-01: selectState exposes timerPendingStartMs and painter charges only key-to-draw interval', () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  let wallTime = 1793650000990;

  let publishedPlan = null;
  const adapter = createRoP3SelectAdapter({
    publish: (key, val) => {
      if (key === 'rop3SelectPaint' && val) {
        try { publishedPlan = JSON.parse(val); } catch { /* ignore */ }
      }
    },
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  // First DOWN key from none selects row 0 and sets timerPendingStartMs
  assert.equal(adapter.handleKey('down'), 'shift:first');
  const st = sessionSeam.selectState();
  assert.equal(st.timerPendingStartMs, 1793650000990, 'selectState must expose timerPendingStartMs');

  // Draw 10 ms later at 1793650001000
  wallTime = 1793650001000;
  adapter.paint(50);
  assert.ok(publishedPlan, 'paint published a plan');

  // VM tick at the draw timestamp charges 10 ms (1793650001000 - 1793650000990)
  session.tick(50, wallTime);
  assert.equal(session.select.timerElapsedMs, 10, 'key-to-frame countdown interval counted 10 ms');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 10) / 1000) displays 9 s');
});

test('S10-01: rop3GameSlice passes wall timestamp to tick, preserving key-to-draw interval', async () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  let wallTime = 1793650000990;

  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  // DOWN key at epoch timestamp
  adapter.handleKey('down');
  assert.equal(session.select.timerPendingStartMs, 1793650000990);

  // Next frame draw/tick at epoch 1793650001000 (10 ms later).
  // rop3PumpLastTs is rAF timestamp (e.g. 1010).
  wallTime = 1793650001000;
  const noop = () => {};
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: noop },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Fx: {},
    rop3PumpLastTs: 1010, // rAF timestamp from browser
    rop3WallNow: () => wallTime,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
  };

  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);
  await ctx.slice();

  assert.equal(sandbox.canvas.dataset.rop3HostError, undefined, `host error: ${sandbox.canvas.dataset.rop3HostError}`);
  assert.equal(session.select.timerElapsedMs, 10, 'rop3GameSlice counted 10 ms key-to-draw interval');
  assert.equal(session.select.displaySeconds, 9, 'displays 9 seconds');
});

test('S10-01: multi-frame select draw does not corrupt shared pump anchor and preserves full playtime/select interval', async () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  session.select.selected = 0;
  session.startSelectTimerAt(990);

  let wallTime = 1010;
  const noop = () => {};
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wallTime,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();

  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: (ms, now) => adapter.paint(ms, now) },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3Fx: {},
    rop3PumpWallLastMs: 1000,
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallTime,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);

  // First draw at 1010 (sliceWallMs = 50 from pending 50)
  await ctx.slice();
  assert.equal(session.select.timerElapsedMs, 20, 'first draw counts key-to-draw: 1010 - 990 = 20 ms');
  assert.equal(sandbox.rop3PumpWallLastMs, 1000, 'draw does not overwrite shared pump anchor');
  assert.equal(sandbox.rop3PlayWallPendingMs, 0);

  // Next pump callback at 1050 (50 ms since last pump at 1000)
  const secondPump = 1050;
  const wallDt = secondPump - sandbox.rop3PumpWallLastMs;
  sandbox.rop3RoomWallPendingMs = wallDt;
  sandbox.rop3PlayWallPendingMs += wallDt;
  sandbox.rop3PumpWallLastMs = secondPump;

  // Second draw at 1060
  wallTime = 1060;
  await ctx.slice();

  assert.equal(sandbox.rop3PlayWallPendingMs, 50, 'playtime receives full 50 ms wall interval');
  assert.equal(session.select.timerElapsedMs, 70, 'second draw accumulates full 70 ms (matching native EventMgr_drawSTimer 0x48ec0)');
});

// ---- S10-01 round 3: the STimer accrues draw-time intervals from its own
// anchor (EventMgr_drawSTimer @0x48ec0-0x48f18: elapsed = bank + now - start),
// never the pump-to-pump slice interval. Every vector below drives the
// production host slice (rop3GameSlice extracted from src/app.js) and the
// production select adapter/VM verbs with skewed pump/draw instants.

function makeR3Harness(session, sessionSeam, wall) {
  const noop = () => {};
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: noop,
      prepareDialogueFaces: async () => {},
      paintBattleFrame: noop,
      captureGameMenuSnapshot: async () => ({}),
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: (ms, now) => adapter.paint(ms, now) },
      audio: { poll: noop },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3Fx: {},
    rop3PumpWallLastMs: null,
    rop3PumpLastTs: 0,
    rop3WallNow: () => wall.now,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop,
    publishRoP3VmState: noop,
    rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({ changeGmUiState: noop }),
    createPaperMachine: () => ({ changePaperState: noop }),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  assert.ok(fnOpenMenu, 'rop3OpenGameMenu found in app.js');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\n${fnOpenMenu}\nglobalThis.slice = rop3GameSlice; globalThis.openMenu = rop3OpenGameMenu;`, ctx);
  return { adapter, sandbox, ctx };
}

async function driveR3Pumps(h, wall, key, pumps, draws) {
  wall.now = key;
  h.adapter.handleKey('down');
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    h.sandbox.rop3RoomWallPendingMs = wallDt;
    h.sandbox.rop3PlayWallPendingMs += wallDt;
    h.sandbox.rop3PumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await h.ctx.slice();
    assert.equal(h.sandbox.canvas.dataset.rop3HostError, undefined, `host error: ${h.sandbox.canvas.dataset.rop3HostError}`);
  }
}

test('S10-01-R3: growing render tail accrues draw-to-draw intervals (native 20/111 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1050], [1010, 1101]);
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18: 1010 - 990 = 20, then
  // 1101 - 990 = 111. The pump slice (50 ms) is not the STimer interval.
  assert.equal(session.select.timerElapsedMs, 111, 'draws 1010/1101 accrue 20 then 111 ms, not 20/70');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 111) / 1000) = 9');
  assert.equal(session.select.closePhase, 0);
  assert.equal(h.sandbox.rop3PumpWallLastMs, 1050, 'shared pump anchor keeps pump time');
});

test('S10-01-R3: pausing after a slow draw banks the same draw-time value (native 120 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1050], [1010, 1101]);
  wall.now = 1110;
  assert.equal(h.ctx.openMenu(), 'open');
  // Native EventMgr_STimerPause(1) @0x428d8-0x42900: 111 + (1110 - 1101) = 120.
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 120, 'pause banks the draw-anchored tail, not 79 ms');
});

test('S10-01-R3: first draw beyond the pump interval charges the full key-to-draw tail (70 ms)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000], [1060]);
  // Native: 1060 - 990 = 70. The 50 ms pump slice must not clamp the tail.
  assert.equal(session.select.timerElapsedMs, 70, 'key-to-draw 70 ms, not the 50 ms pump slice');
  assert.equal(session.select.displaySeconds, 9);
});

test('S10-01-R3: shrinking render tail does not overcharge (1000 ms, 9 s)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 1990], [1010, 1990]);
  // Native: 1990 - 990 = 1000. A 990 ms pump slice must not add 1010 ms.
  assert.equal(session.select.timerElapsedMs, 1000, 'draws accrue 1000 ms, not 1010');
  assert.equal(session.select.displaySeconds, 9, 'floor((10000 - 1000) / 1000) = 9, not 8');
  assert.equal(session.select.closePhase, 0);
});

test('S10-01-R3: near-expiry draw stays open at 1 s (9000 ms, phase 0)', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 990 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  await driveR3Pumps(h, wall, 990, [1000, 9990], [1010, 9990]);
  // Native: 9990 - 990 = 9000, floor 1 s, still waiting (drawSTimer @0x48e88
  // confirms only at displayed 0). The pump-charged 9010 ms would confirm early.
  assert.equal(session.select.timerElapsedMs, 9000, 'draws accrue 9000 ms, not 9010');
  assert.equal(session.select.displaySeconds, 1);
  assert.equal(session.select.closePhase, 0, 'no premature timeout');
  assert.equal(session.select.confirmed, false);
});

test('S10-01-R3: regular 50 ms frames with one delayed first draw match native display and expiry', async () => {
  const session = openTimedSelect(10);
  const wall = { now: 1000 };
  const h = makeR3Harness(session, extractProductionRop3Session(session), wall);
  const pumps = Array.from({ length: 181 }, (_, i) => 1000 + 50 * i);
  const draws = pumps.map((t, i) => t + (i === 0 ? 10 : 0));
  wall.now = 1000;
  h.adapter.handleKey('down');
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    h.sandbox.rop3RoomWallPendingMs = wallDt;
    h.sandbox.rop3PlayWallPendingMs += wallDt;
    h.sandbox.rop3PumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await h.ctx.slice();
    if (draws[i] === 2000) {
      // Native: 2000 - 1000 = 1000, floor 9 s. Pump charging gives 1010/8 s.
      assert.equal(session.select.timerElapsedMs, 1000);
      assert.equal(session.select.displaySeconds, 9);
    }
  }
  // Native at 10000: 9000 ms, floor 1 s, still waiting. Pump charging gives
  // 9010 ms, 0 s and closePhase 1 (premature confirm).
  assert.equal(session.select.timerElapsedMs, 9000);
  assert.equal(session.select.displaySeconds, 1);
  assert.equal(session.select.closePhase, 0, 'native still waits at 10000 ms');
});

test('S10-01-R3: painter previews the draw-time interval and ignores the pump slice', () => {
  const session = openTimedSelect(10);
  const sessionSeam = extractProductionRop3Session(session);
  const wall = { now: 990 };
  const adapter = createRoP3SelectAdapter({
    publish: () => {},
    session: sessionSeam,
    now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  adapter.handleKey('down');
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20);
  // A slow second draw at 9990 after a 50 ms pump slice: the preview must show
  // the draw-time value (20 + 8980 = 9000, 1 s), not the pump-charged 70 ms.
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18 samples the draw instant.
  const preview = adapter.drawPlan(50, 9990);
  assert.equal(preview.plan.stimer.seconds, 1, 'preview shows 1 s from the draw instant');
  assert.equal(preview.plan.stimer.timeout, false, 'preview does not time out');
  assert.equal(session.select.timerElapsedMs, 20, 'preview banks nothing');
  assert.equal(session.select.displaySeconds, 9, 'stored display untouched by the preview');
  session.tick(50, 9990);
  assert.equal(session.select.timerElapsedMs, 9000, 'tick banks the same draw interval the painter previewed');
  assert.equal(session.select.displaySeconds, 1);
});

test('S10-01-R3: advanceGameTime accrues the draw interval, ignoring the pump delta', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(990);
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20, 'key-to-draw 1010 - 990');
  // The pump reports 50 ms but the draw is 91 ms after the last sample:
  // native EventMgr_drawSTimer @0x48ec0-0x48f18 charges 91 ms.
  session.tick(50, 1101);
  assert.equal(session.select.timerElapsedMs, 111, 'draw-to-draw 1101 - 1010, not the 50 ms pump delta');
  assert.equal(session.select.timerLastSampleMs, 1101, 'the STimer sample travels with the draw');
});

test('S10-01-R3: advanceSelectTimer leaves the draw anchor alone so the returning draw charges the hidden gap once', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(990);
  session.tick(50, 1010);
  assert.equal(session.select.timerElapsedMs, 20);
  // MainFrame_GameShowNotifySM @0x6e534 is audio-only (SM_PlayBg @0x8a564):
  // the show callback never banks the hidden wall interval. The STimer keeps
  // its start (+0x440) and bank (+0x448), so the next drawSTimer
  // @0x48ec0-0x48f18 charges the whole 1010 -> 6050 interval.
  session.advanceSelectTimer(5000);
  assert.equal(session.select.timerElapsedMs, 20, 'show does not bank a hidden gap');
  assert.equal(session.select.timerLastSampleMs, 1010, 'the STimer draw sample is preserved');
  assert.equal(session.select.closePhase, 0, 'show does not confirm');
  // Next draw at 6050: native bank + now - start = 6050 - 990 = 5060, charged
  // once from the preserved sample.
  session.tick(50, 6050);
  assert.equal(session.select.timerElapsedMs, 5060);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-02-choice-menu-pause-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-02-choice-menu-pause-tail", async () => {
/** S10-02: Opening the reference menu discards the running choice clock tail.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_KeyPressed @0x4964c: CLR over a live choice (0x49818-0x4981c) calls
 *    EventMgr_STimerPause(1) before GameMenu_OnMsgOpen @0x59108.
 *  - EventMgr_STimerPause @0x4288c: 0x428d8-0x42900 banks previous elapsed + MC_knlCurrentTime - start
 *    into +0x448 before pausing:
 *    [0x428f0] subs r2, r6, r2  (accum - start)
 *    [0x428f8] adds r2, r2, r0  (+ now => accum + (now - start))
 *    [0x42900] strd r2, r3, [r4, r5] (store into +0x448)
 *  - If already paused (0x428b4 cmp r3, r0 -> beq 0x428d4), returns without banking again.
 *  - Untimed choice (0x428a4 cmp ip, #0 -> ble 0x42908) banks nothing.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });

let fnSlice = null;
let fnOpenMenu = null;
const selectMethodSnippets = [];

function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) {
      if (p.key?.name && p.key.name.startsWith('select')) {
        selectMethodSnippets.push(appSrc.slice(...p.range));
      }
    }
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') {
    fnSlice = appSrc.slice(...node.range);
  }
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3OpenGameMenu') {
    fnOpenMenu = appSrc.slice(...node.range);
  }
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') walk(v);
  }
}
walk(ast);

test('guest words: CLR calls STimerPause(1) and banks (now - start) into accum', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49818, 0xe3a00001, 'mov r0, #1 (pause flag = 1)'],
    [0x4981c, 0xebffe41a, 'bl #0x4288c <EventMgr_STimerPause>'],
    [0x428a4, 0xe35c0000, 'cmp ip, #0 (limit > 0 test)'],
    [0x428b4, 0xe1530000, 'cmp r3, r0 (same-flag test)'],
    [0x428e4, 0xeb0143fe, 'bl MC_knlCurrentTime'],
    [0x428f0, 0xe0562002, 'subs r2, r6, r2 (accum - start)'],
    [0x428f8, 0xe0922000, 'adds r2, r2, r0 (+ now)'],
    [0x42900, 0xe18420f5, 'strd r2, r3, [r4, r5] (store into +0x448)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function openTimedSelect(secs = 10) {
  const hex = `5a${secs.toString(16).padStart(2, '0')}012c2d2e01`;
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S10-02: pauseSelectTimer banks the running clock tail into timerElapsedMs', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;
  session.select.timerLastSampleMs = 1000;

  // Key event arrives 30 ms after the last frame sample
  const keyAt = 1030;
  assert.equal(session.pauseSelectTimer(keyAt), true);
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 2030, 'accum includes the 30 ms tail before the menu');
  assert.equal(session.select.displaySeconds, 7, 'floor((10000 - 2030) / 1000) = 7');

  // Second pause while paused does not charge again (same-flag no-op @0x428b4)
  assert.equal(session.pauseSelectTimer(1060), false);
  assert.equal(session.select.timerElapsedMs, 2030, 'second pause is a no-op');

  // Next frame draw after menu close unpauses without charging menu dwell
  session.advanceGameTime(50, 60000);
  assert.equal(session.select.timerPaused, false);
  assert.equal(session.select.timerElapsedMs, 2030, 'menu dwell excluded');
});

test('S10-02: pauseSelectTimer banks outstanding first-key start interval', () => {
  const session = openTimedSelect(10);
  // DOWN key at 1000
  session.startSelectTimerAt(1000);
  assert.equal(session.select.timerPendingStartMs, 1000);
  assert.equal(session.select.timerPaused, false);

  // CLR pressed at 1025 before any frame tick
  assert.equal(session.pauseSelectTimer(1025), true);
  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 25, 'banks 25 ms from pending start');
  assert.equal(session.select.timerPendingStartMs, null);
});

test('S10-02: rop3OpenGameMenu banks running clock tail into session timerElapsedMs', async () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;

  let wallNow = 1000;
  const sandbox = {
    rop3: {
      session,
      stepMainFrame: () => {},
      prepareDialogueFaces: async () => {},
      paintBattleFrame: () => {},
    },
    canvas: { dataset: {} },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: {
      select: { paint: () => {} },
      audio: { poll: () => {} },
      saves: {},
    },
    rop3SelectFrameNo: 0,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Fx: {},
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3WallNow: () => wallNow,
    rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    // Menu opener mocks
    tabStripHitMap: () => [1, 2, 3, 4, 5],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 0, 0],
    rop3SelectPopupLive: () => true,
  };

  // Run a slice at wall time 1000 to establish last sample
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  assert.ok(fnOpenMenu, 'rop3OpenGameMenu found in app.js');

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\n${fnOpenMenu}\nglobalThis.slice = rop3GameSlice; globalThis.openMenu = rop3OpenGameMenu;`, ctx);
  await ctx.slice();
  assert.equal(session.select.timerElapsedMs, 2050, 'slice at 1000 charged 50 ms');

  // CLR key arrives 30 ms later at 1030
  wallNow = 1030;
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true, 'menu paused choice timer');
  assert.equal(session.select.timerElapsedMs, 2080, 'rop3OpenGameMenu banked the 30 ms tail (2050 + 30)');
});

test('S10-02: rop3OpenGameMenu with intervening browser rAF banks timer sample, not latest pump', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.select.timerPaused = false;
  session.select.timerElapsedMs = 2000;
  session.select.timerLastSampleMs = 1000;

  let wallNow = 1030;
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { select: { paint: () => {} }, audio: { poll: () => {} }, saves: {} },
    rop3GameStarted: true,
    rop3PumpWallLastMs: 1016, // intervening browser callback at 1016
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallNow,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnOpenMenu}\nglobalThis.openMenu = rop3OpenGameMenu;`, ctx);
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 2030, 'banks 30 ms from last timer sample (1000->1030), not 14 ms from rAF');
  assert.equal(sandbox.rop3PumpWallLastMs, 1016, 'shared pump anchor is not overwritten by select pause');
});

test('S10-02: rop3OpenGameMenu before first draw banks pending first-key start, not last pump', () => {
  const session = openTimedSelect(10);
  session.select.selected = 0;
  session.startSelectTimerAt(1040); // first key at 1040

  let wallNow = 1045; // pause at 1045
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { select: { paint: () => {} }, audio: { poll: () => {} }, saves: {} },
    rop3GameStarted: true,
    rop3PumpWallLastMs: 1000, // previous browser pump at 1000
    rop3PumpLastTs: 1000,
    rop3WallNow: () => wallNow,
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    rop3GameMenu: { cur: 0, count: 5 },
    createGmUiMachine: () => ({}),
    createPaperMachine: () => ({}),
    rop3OptionCells: () => Array(10).fill(0),
    rop3SelectPopupLive: () => true,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnOpenMenu}\nglobalThis.openMenu = rop3OpenGameMenu;`, ctx);
  ctx.openMenu();

  assert.equal(session.select.timerPaused, true);
  assert.equal(session.select.timerElapsedMs, 5, 'banks 5 ms from first key (1040->1045), not 45 ms from last pump');
  assert.equal(sandbox.rop3PumpWallLastMs, 1000, 'shared pump anchor is not overwritten by select pause');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-07-battle-select-release-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-07-battle-select-release-frame", async () => {
/** S10-07: Battle-choice portraits and decoration disappear before the native release frame.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_Render @0x4bfe4: 0x4c174-0x4c180 tests [em+0x75] and branches to 0x4c368
 *    (bl drawBattleSelect @0x4949c). It does not call drawSelect first.
 *  - EventMgr_drawBattleSelect @0x4949c: paints character portraits and battle gradation,
 *    then tail-calls drawSelect @0x491e0 (0x49624 b 0x491e0).
 *  - EventMgr_drawSelect @0x491e0: on closePhase === 8 (0x491f8-0x49200), branches to 0x49450
 *    closeEvtPopup, then 0x49454-0x49468 clears [em+0x75].
 *  - Observable behavior: on closePhase 8, drawBattleSelect still paints both character portraits
 *    and battle gradation before drawSelect frees the popup and clears +0x75.
 *    The portraits disappear on the following frame (the script resume frame).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');

test('guest words: Render calls drawBattleSelect which tail-calls drawSelect, clearing +0x75 on phase 8', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x4c178, 0xe5d33075, 'Render: ldrb r3, [r3, #0x75]'],
    [0x4c17c, 0xe3530000, 'Render: cmp r3, #0'],
    [0x4c180, 0x1a000078, 'Render: bne 0x4c368 (drawBattleSelect arm)'],
    [0x4c368, 0xebfff44b, 'Render: bl 0x4949c <EventMgr_drawBattleSelect>'],
    [0x49624, 0xeafffeed, 'drawBattleSelect tail: b 0x491e0 <EventMgr_drawSelect>'],
    [0x491f8, 0xe593201c, 'drawSelect entry: ldr r2, [r3, #0x1c] (close phase)'],
    [0x491fc, 0xe3520008, 'drawSelect entry: cmp r2, #8'],
    [0x49200, 0x0a000092, 'drawSelect entry: beq 0x49450 (close arm)'],
    [0x4945c, 0xe5d32075, 'drawSelect release: ldrb r2, [r3, #0x75]'],
    [0x49468, 0x15c32075, 'drawSelect release: strbne r2, [r3, #0x75] (clear +0x75 after draw)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function fakeRenderer() {
  const noop = () => {};
  const canvas = { width: 240, height: 400 };
  const ctx = {
    canvas,
    save: noop, restore: noop, translate: noop, scale: noop,
    drawImage: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
    beginPath: noop, fill: noop, stroke: noop,
    fillStyle: '', strokeStyle: '', globalAlpha: 1,
  };
  return {
    ctx,
    canvas,
    loadImage: async () => ({ width: 10, height: 10 }),
  };
}

test('S10-07: phase 8 release frame still paints battle-choice portraits and gradation', async () => {
  const readJson = (rel) => JSON.parse(fs.readFileSync(rel, 'utf8'));
  const renderer = fakeRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });

  // Prepare a battle select (op87) with battle-select latch active (+0x75 = 1)
  boot.session.gamePack = ROP3_PACK;
  boot.session.faces3 = createRoP3FaceState();
  const bt = rop3BattleState(boot.session.faces3);
  bt.e74 = 0;
  bt.e75 = 1;
  bt.mode = 0;
  bt.me = 1;
  bt.you = 2;
  boot.session._executeSelect(87, [20, 44, 45, 46, 9], {});
  assert.equal(boot.session.wait, 'select');

  // Phase 7: battle frame paints portraits/gradation
  boot.session.select.closePhase = 7;
  const p7 = boot.paintBattleFrame();
  assert.ok(p7 !== null, 'phase 7 paints battle frame');
  assert.equal(boot.session.faces3.bt.e75, 1, 'phase 7 keeps e75=1');

  // Phase 8: native drawBattleSelect still paints portraits/gradation on the release frame
  boot.session.select.closePhase = 8;
  const p8 = boot.paintBattleFrame();
  assert.ok(p8 !== null, 'phase 8 release frame still paints battle layer');
  assert.equal(boot.session.faces3.bt.e75, 0, 'drawSelect phase 8 clears +0x75 after drawing the release frame');

  // Next: release tick runs advanceGameTime on closePhase 8, which clears faces3.bt.e75
  boot.session.tick(50);
  assert.equal(boot.session.faces3.bt.e75, 0, 'tick on phase 8 clears e75 at release');

  // Frame following release: portraits/gradation are now gone
  const pNext = boot.paintBattleFrame();
  assert.equal(pNext, null, 'subsequent frame draws no battle select layer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-09-choice-suppresses-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-09-choice-suppresses-skip", async () => {
/** S10-09: Question text adds a SKIP button that the native choice suppresses.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_drawTextFrame @0x47444:
 *    0x476ac calls isSelectPopup @0x41a30.
 *    0x476b0-0x476b4: if non-zero, branches to 0x4746c, skipping the footer block (0x476b8-0x4770c).
 *    0x476d4 loads r1 = 0x1b (GUI child 27, the SKIP image).
 *  - EventMgr_isSelectPopup @0x41a30:
 *    0x41a40-0x41a44 tests whether [em+0x18] == 4 (select popup) and returns 1 when active.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');

test('guest words: EventMgr_drawTextFrame skips GUI child 0x1b when isSelectPopup is active', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x476ac, 0xebffe8df, 'drawTextFrame: bl 0x41a30 <EventMgr_isSelectPopup>'],
    [0x476b0, 0xe250b000, 'drawTextFrame: subs fp, r0, #0'],
    [0x476b4, 0x1affff6c, 'drawTextFrame: bne 0x4746c (skip footer/SKIP block)'],
    [0x476d4, 0xe3a0101b, 'drawTextFrame: mov r1, #0x1b (GUI child 27 SKIP image)'],
    [0x41a40, 0xe1d231d8, 'isSelectPopup: ldrsb r3, [r2, #0x18] (popup kind)'],
    [0x41a44, 0xe3530004, 'isSelectPopup: cmp r3, #4 (4 = select popup)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

test('S10-09: rop3TextBoxDrawPlan suppresses skip child 0x1b when selectPopup is true', () => {
  const tb = rop3OpenTextBox({ raw: '그렇다면 어떻게 할 것인가?', mode: 0, width: 220, maxLines: 3 });

  // Normal dialogue (selectPopup: false): mode 0 has skip art at GUI child 0x1b
  const normalPlan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, selectPopup: false });
  assert.notEqual(normalPlan.skip, null, 'normal mode-0 dialogue includes skip art');
  assert.equal(normalPlan.skip.child, 0x1b, 'skip child is 0x1b (27)');

  // Choice question (selectPopup: true): skip art is suppressed
  const choicePlan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, selectPopup: true });
  assert.equal(choicePlan.skip, null, 'live choice suppresses skip child 0x1b');
});

test('S10-09: paintDialogue suppresses SKIP image draw when choice is active', async () => {
  const readJson = (rel) => JSON.parse(fs.readFileSync(rel, 'utf8'));
  const drawnImages = [];
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, translate() {}, scale() {},
      drawImage(img, dx, dy) { drawnImages.push({ child: img?.id ?? null, dx, dy }); },
      fillRect() {}, strokeRect() {}, clearRect() {},
      beginPath() {}, fill() {}, stroke() {},
      fillStyle: '', strokeStyle: '', globalAlpha: 1,
    },
    canvas: { width: 240, height: 400 },
    loadImage: async () => ({ width: 42, height: 18 }),
  };

  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });
  boot.session.gamePack = ROP3_PACK;

  // Dialogue outside choice: plan includes skip
  const view1 = boot.paintDialogue('일반 대화 텍스트', { mode: 0 });
  assert.notEqual(view1.plan.skip, null, 'dialogue without choice has plan.skip');

  // Choice prompt (session.wait = 'select'): plan suppresses skip
  boot.session.wait = 'select';
  boot.session.select = {
    id: 'select:1:1:1',
    options: [{ labelText: '선택 1' }, { labelText: '선택 2' }],
  };
  const view2 = boot.paintDialogue('선택지 질문 텍스트', { mode: 0 });
  assert.equal(view2.plan.skip, null, 'dialogue with active choice suppresses plan.skip');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-10-paper-motion-tap-retained.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-10-paper-motion-tap-retained", async () => {
/** S10-10: Reference-menu taps during paper motion are retained and executed upon settling.
 *
 *  Native citations:
 *  - CharMenu_OnMsgOpen @0x34064: 0x340a8-0x340ac starts opening paper motion 0;
 *    0x34148-0x34174 installs td/T_D_GM pages 3 and 4 before the paper settles.
 *  - MainFrame_PointPress @0x6e464: 0x6e48c-0x6e498 sends the point to stuOnEvent
 *    immediately; stuOnEvent 0x8fd84-0x8fda4 stores the hit act independently of paper motion.
 *  - CharMenu_Render @0x33f34: 0x33fd0-0x33fe4 returns while paper motion != 6,
 *    leaving the stored act untouched; once settled, 0x33fc0-0x33fec consumes it.
 *    CharMenu_checkTouchPoint @0x33c0c posts CLR for act 15004 then clears the point/act
 *    at 0x33cdc-0x33ce0.
 */


const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const functions = new Map();
function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type === 'FunctionDeclaration') functions.set(n.id.name, source.slice(...n.range));
  for (const v of Object.values(n)) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') walk(v);
  }
}
walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createHarness(initialPaperMot = 0) {
  const events = [];
  const menu = {
    tab: 0,
    snapshot: {},
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: initialPaperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const leaf = {
    kind: 'char',
    cursor: 0,
    nb: {
      view: 'char',
      char: nbCharOpen({ ids: [0], inGame: true }),
      charTouchPage: 4,
    },
    touchGen: 0,
    detail: null,
    subLeaf: null,
  };
  const shell = { menu, leaf, titleLeaf: null, collection: null, front: null };

  const nbCode = slice('    /** The native checkTouchPoint of the active notebook view', '    function rop3LeafTap(');
  const tapFn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const sliceCode = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');

  function closeLeaf(via) {
    events.push(`closeLeaf:${via}`);
    shell.leaf = null;
    return 'closed';
  }

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:paper=${menu.paper.paperMot}`);
        return { events: [], state: 5, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3GameStarted: true,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3WallNow: () => performance.now(),
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3CloseLeaf: closeLeaf,
    rop3BankAct: (_bank, _page, lx, ly) => {
      // Act 15004 (character close button) at (220, 120)
      if (lx === 220 && ly === 120) return 15004;
      return -1;
    },
    rop3LeafBankAct: () => ({ act: -1, page: -1 }),
    rop3NbPublish() {},
    nbCharTap,
    nbCharKey,
    rop3NbKey(key, via) {
      events.push(`nbKey:${key}:${via}`);
      if (key === -16) return closeLeaf(`key:${key}`);
      return 'none';
    },
    isMovingPaperMot,
    events,
  });

  const api = vm.runInContext(`
${nbCode}
${tapFn}
${sliceCode}
({
  tap: rop3LeafTap,
  slice: rop3GameMenuSlice,
  shell: rop3Shell,
  getPending: () => rop3ShellPendingTap,
  events,
  canvas,
});
`, context);

  return api;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('S10-10: tap during reference-paper motion is stored and consumed when paper reaches motion 6', async () => {
  const h = createHarness(0); // paperMot 0: moving

  // Tap at character close button (220, 120) during paper motion
  const tapResult = h.tap(220, 120);
  assert.equal(tapResult, 'paper-moving', 'returns paper-moving during motion');
  assert.ok(h.shell.leaf, 'leaf remains open while moving');
  assert.equal(h.getPending()?.act, 15004, 'tap with act 15004 is queued into rop3ShellPendingTap');

  // Frame slice while paper is still moving (paperMot = 1)
  h.shell.menu.paper.paperMot = 1;
  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'leaf remains open during intermediate moving frame');
  assert.equal(h.getPending()?.act, 15004, 'tap remains queued in rop3ShellPendingTap across frame');

  // Next frame slice: paper settles at motion 6 (gate for character tab)
  h.shell.menu.paper.paperMot = 6;
  h.slice();
  await flush();


  assert.equal(h.shell.leaf, null, 'leaf is closed once paper settles at motion 6');
  assert.equal(h.getPending(), null, 'queued tap is consumed and cleared');
  assert.ok(h.events.includes('nbKey:-16:tap:15004'), 'native act 15004 emits key -16');
  assert.ok(h.events.includes('closeLeaf:key:-16'), 'closeLeaf called with key:-16');
});

test('S10-10: miss during paper motion clears queued act slot', async () => {
  const h = createHarness(0);

  // First tap hit close button -> queued
  h.tap(220, 120);
  assert.equal(h.getPending()?.act, 15004);

  // Second tap misses (lx=0, ly=0) during motion
  const missResult = h.tap(0, 0);
  assert.equal(missResult, 'miss', 'miss during paper motion returns miss');
  assert.equal(h.getPending(), null, 'miss clears rop3ShellPendingTap (stuOnEvent @0x8fd74 writes -1 to act slot)');

  // Paper settles at 6
  h.shell.menu.paper.paperMot = 6;
  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'leaf remains open because queued tap was cleared by the miss');
});

test('S10-10: notebook page replacement advances generation and clears queued tap (native KeywordDscMenu_OnMsgOpen 0x6b778 -> stuSetPage 0x9017c clears act)', async () => {
  const kw = nbKeywordOpen({ inGame: true, getSwitchKeyword: (id) => (id === 24 ? 3 : 0), categoryOf: () => 0 });
  const menu = {
    tab: 1,
    snapshot: {},
    ui: { gmUiState: 7, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 13, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const leaf = {
    kind: 'keyword',
    nb: { view: 'keyword', kw, kwTouchPages: [8, 9] },
    touchGen: 0,
  };
  const noop = () => {};
  const c = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf, front: null, collection: null, titleLeaf: null },
    rop3: {
      session: { game: {} },
      paintGameMenuFrame: async () => ({ events: [], state: 7, paperMot: menu.paper.paperMot }),
    },
    rop3NbHold: null,
    rop3ShellPendingTap: null,
    rop3GameMenuBusy: false,
    rop3GameStarted: true,
    rop3NbKwCtx: () => ({ getSwitchKeyword: (id) => (id === 24 ? 3 : 0), categoryOf: () => 0 }),
    rop3NbKwDsc: () => ({ pt: {}, img: -1 }),
    rop3NbPublish: noop,
    rop3NbLeafPlan: () => null,
    rop3BankAct: () => 15004,
    rop3ShellText: () => '',
    rop3CloseGameMenu: noop,
    rop3WallNow: () => 1000,
    performance,
    isMovingPaperMot,
    nbKeywordOpen,
    nbKeywordKey,
    nbKeywordLatchAfterPress,
    nbChangeCmEff,
  });

  const fnNames = ['rop3NbKey', 'rop3NbHoldStep', 'rop3NbSetView', 'rop3NbTap', 'rop3LeafTap', 'rop3DeferShellTap', 'rop3GameMenuSlice'];
  for (const name of fnNames) {
    assert.ok(functions.has(name), `function ${name} found in app.js`);
    vm.runInContext(functions.get(name), c);
  }

  // Hold OK on keyword list (KeyPressed latches action 'dsc' until KeyProc frame)
  c.rop3NbKey(-5, 'key:Enter');
  // Tap close area before next frame: queued into rop3ShellPendingTap with gen 0
  c.rop3DeferShellTap(220, 120);
  assert.equal(c.rop3ShellPendingTap?.act, 15004);
  assert.equal(c.rop3ShellPendingTap?.gen, 0);

  // Dispatch frame: rop3NbHoldStep runs and changes view to keyworddsc (OnMsgOpen)
  c.rop3GameMenuSlice();
  await flush();

  // Page replacement must have advanced generation and dropped pending tap
  assert.equal(leaf.nb.view, 'keyworddsc');
  assert.equal(leaf.touchGen, 1, 'view change advanced touch generation');
  assert.equal(c.rop3ShellPendingTap, null, 'pending tap cleared on page change');

  // Next frame: paper settles at 14 (settled gate for keyworddsc)
  menu.paper.paperMot = 14;
  c.rop3GameMenuSlice();
  await flush();

  // View must remain keyworddsc, NOT return to keyword
  assert.equal(leaf.nb.view, 'keyworddsc', 'description remains open; old tap was dropped');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-11-menu-frame-choice-parity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-11-menu-frame-choice-parity", async () => {
/** S10-11: Reference-menu frames advance the shared MainFrame counter so battle-choice
 *  closing maintains native parity.
 *
 *  Native citations:
 *  - MainFrame_Process @0x6e4d8: 0x6e4dc-0x6e504 increments MainFrame_Get()[0] on every
 *    Process, wrapping at 1000, before dispatching any element.
 *  - EventMgr_drawSelect @0x491e0: 0x493f8-0x4941c tests that counter for even parity
 *    (tst r3, #1 / bne skip) and advances closePhase (1..7) only on even frames.
 *  - GameMenu_Close @0x5671c: 0x56744-0x56748 tail-calls EventMgr_OnMsgEvent without
 *    resetting the shared counter.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createSliceHarness(initialFrameCount = 0) {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });
  session.wait = 'select';
  session.select = {
    options: [{ labelText: 'Option A' }, { labelText: 'Option B' }],
    selected: 0,
    closePhase: 0,
    id: 1,
    opcode: 87, // battle choice opcode
    timerTotalSec: 0,
    timerLimitMs: 0,
    timerElapsedMs: 0,
    timerPaused: false,
  };
  session._mainFrameCount = initialFrameCount;
  session.gameFrameCount = initialFrameCount;

  let mainFrameNo = initialFrameCount;
  const menu = {
    tab: 0,
    snapshot: {},
    ui: { gmUiState: 3, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 6, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const shell = { menu, leaf: null, titleLeaf: null, collection: null, front: null };

  const sliceSource = slice('    async function rop3GameSlice() {', '    let rop3BannerRenderBusy = false;');

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Shell: shell,
    rop3Host: {
      saves: { quickSavePopup: null, status: () => ({}) },
      audio: { poll() {} },
      select: { paint() {} },
    },
    rop3PlayClock: { paused: false },
    rop3: {
      session,
      stepMainFrame: () => {
        mainFrameNo = mainFrameNo > 1000 ? 0 : mainFrameNo + 1;
        return mainFrameNo;
      },
    },
    syncRoP3SelectMount() {},
    publishRoP3VmState() {},
    rop3SelectPopupLive: () => true,
    rop3PaintRoomAndDialogue: async () => {},
    playtimePauseRoP3() {},
    playtimeAdvanceRoP3() {},
    drainRoP3Audio() {},
    publishRoP3WorldGate() {},
    rop3PublishWorld3Dispatch() {},
    rop3SelectFrameNo: 0,
  });

  const api = vm.runInContext(`
let rop3RoomWallPendingMs;
let rop3PlayWallPendingMs;
let rop3RoomWallFracMs = 0;
let rop3ShowRoomAnchorMs = null;
let rop3PumpWallLastMs = null;
${sliceSource}
({
  slice: rop3GameSlice,
  session: rop3.session,
  shell: rop3Shell,
  getMainFrameNo: () => mainFrameNo,
});
`, context);

  return api;
}

test('S10-11: menu frames over parked select advance session._mainFrameCount preserving closePhase parity', async () => {
  // Start with frame 0 on choice mount
  const h = createSliceHarness(0);
  assert.equal(h.session._mainFrameCount, 0);

  // Run 19 menu frames (14 opening/resting + 5 closing)
  for (let f = 0; f < 19; f += 1) {
    await h.slice();
  }

  // Verify session._mainFrameCount advanced through every menu frame (from 0 to 19)
  assert.equal(h.session._mainFrameCount, 19, 'session._mainFrameCount tracks elapsed menu frames (MainFrame_Process @0x6e4d8)');

  // Menu closes: shell.menu becomes null
  h.shell.menu = null;

  // Player confirms selection -> closePhase enters 1
  h.session.select.closePhase = 1;

  // Next confirmed choice frame (frame 20): tick runs
  await h.slice();

  // Frame 20 is even, so drawSelect tail step (0x493f8-0x4941c) advances closePhase from 1 to 2
  assert.equal(h.session._mainFrameCount, 20, 'choice frame reaches count 20');
  assert.equal(h.session.select.closePhase, 2, 'even frame 20 advances closePhase to 2 immediately');
});

test('S10-11: odd menu frame count correctly differentiates parity', async () => {
  // Start with count 1
  const h = createSliceHarness(1);

  // 3 menu frames over select: 1 -> 4
  for (let f = 0; f < 3; f += 1) {
    await h.slice();
  }
  assert.equal(h.session._mainFrameCount, 4);

  // Menu closes
  h.shell.menu = null;
  h.session.select.closePhase = 1;

  // Next frame is frame 5 (odd count): closePhase holds at 1 (odd skips tail-step)
  await h.slice();
  assert.equal(h.session._mainFrameCount, 5);
  assert.equal(h.session.select.closePhase, 1, 'odd frame 5 holds closePhase at 1');

  // Following frame is frame 6 (even count): closePhase advances to 2
  await h.slice();
  assert.equal(h.session._mainFrameCount, 6);
  assert.equal(h.session.select.closePhase, 2, 'even frame 6 advances closePhase to 2');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-12-reference-key-release-clears-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-12-reference-key-release-clears-touch", async () => {
/** S10-12: Keyword and Timeline reference key release clears stored touch act (stuInitActCode).
 *
 *  Native citations:
 *  - KeywordMenu_KeyReleased @0x6b7ec: 0x6b818-0x6b81c clears held key and timestamp,
 *    0x6b824 tail-calls stuInitActCode (0x8fe18), clearing the stored touch act.
 *  - TimeLine_KeyReleased @0x53f2c: 0x53f58-0x53f5c clears held key and timestamp,
 *    0x53f64 tail-calls stuInitActCode (0x8fe18).
 *  - stuInitActCode @0x8fe18: stores -1 into the stu act slot.
 *  - Other notebook owners (e.g. CharMenu) have no KeyReleased routine and preserve the touch.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createHarness(view = 'keyword') {
  const events = [];
  const menu = {
    tab: 1,
    snapshot: {},
    ui: { gmUiState: 3, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 0xd, changePaperState(next) { this.paperMot = next; return next; } },
  };

  const kw = nbKeywordOpen({ inGame: true, total: 20, getSwitchKeyword: () => 1, categoryOf: () => -1 });
  const leaf = {
    kind: view === 'timeline' ? 'timeline' : view === 'char' ? 'char' : 'keyword',
    cursor: 0,
    nb: {
      view,
      kw,
      kwTouchPages: [8, 9],
      char: { mm: { count: 1, cur: 0, curRow: 0, pages: 1, perPage: 7, rows: 0 }, ids: [0], inGame: true },
    },
    touchGen: 0,
    detail: null,
    subLeaf: null,
  };
  const shell = { menu, leaf, titleLeaf: null, collection: null, front: null };

  const nbHoldCode = slice('    function rop3NbHoldStep(nowMs) {', '    function rop3NbKey(');
  const tapFn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const sliceCode = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');

  function closeLeaf(via) {
    events.push(`closeLeaf:${via}`);
    shell.leaf = null;
    return 'closed';
  }

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:paper=${menu.paper.paperMot}`);
        return { events: [], state: 3, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => performance.now(),
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3CloseLeaf: closeLeaf,
    rop3BankAct: (_bank, _page, lx, ly) => {
      // Act 15004 (close button) at (220, 120)
      if (lx === 220 && ly === 120) return 15004;
      return -1;
    },
    rop3LeafBankAct: () => ({ act: -1, page: -1 }),
    rop3NbPublish() {},
    nbKeywordTap,
    rop3NbKwCtx: () => ({ getSwitchKeyword: () => 1 }),
    rop3NbKey(key, via) {
      events.push(`nbKey:${key}:${via}`);
      if (key === -16) return closeLeaf(`key:${key}`);
      return 'none';
    },
    isMovingPaperMot,
    events,
  });

  const api = vm.runInContext(`
let rop3NbHold = null;
${nbHoldCode}
${tapFn}
${sliceCode}
function queueTap(lx, ly, act) {
  rop3ShellPendingTap = { menu: rop3Shell.menu, leaf: rop3Shell.leaf, gen: rop3Shell.leaf?.touchGen ?? 0, act, lx, ly };
}
({
  keyRelease: rop3NbKeyRelease,
  slice: rop3GameMenuSlice,
  shell: rop3Shell,
  queueTap,
  getPending: () => rop3ShellPendingTap,
  events,
  canvas,
});
`, context);

  return api;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('S10-12: keyword key release clears pending touch action (KeywordMenu_KeyReleased @0x6b7ec)', async () => {
  const h = createHarness('keyword');

  // A tap on close button (220, 120) is queued into rop3ShellPendingTap with act 15004
  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'close tap is queued');

  // Physical key release occurs before frame slice
  h.keyRelease();

  // KeywordMenu_KeyReleased tail-calls stuInitActCode, clearing the stored touch act
  assert.equal(h.getPending(), null, 'rop3NbKeyRelease clears rop3ShellPendingTap for keyword view');

  // Next menu frame slice runs
  h.slice();
  await flush();

  // Leaf was NOT closed because the touch was cancelled by key release
  assert.ok(h.shell.leaf, 'keyword leaf remains open');
  assert.equal(h.events.includes('closeLeaf:tap:keyclear'), false, 'no close event emitted');
});

test('S10-12: timeline key release clears pending touch action (TimeLine_KeyReleased @0x53f2c)', async () => {
  const h = createHarness('timeline');

  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'tap is queued');

  h.keyRelease();
  assert.equal(h.getPending(), null, 'rop3NbKeyRelease clears rop3ShellPendingTap for timeline view');

  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'timeline leaf remains open');
});

test('S10-12: char view key release preserves pending touch action (no native CharMenu_KeyReleased)', async () => {
  const h = createHarness('char');

  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'tap is queued');

  h.keyRelease();
  // Native CharMenu has no KeyReleased routine: touch act is not cleared
  assert.equal(h.getPending()?.act, 15004, 'char view preserves queued tap across key release');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s10-r2-13-reference-line-count-quirk.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s10-r2-13-reference-line-count-quirk", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S10-13 (mark-original): MenuFrame_initPageText @0x7820c-0x78220 passes
 *  length+1 to HF_GetLineCount reading one byte beyond the Pascal string payload.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MenuFrame_initPageText @0x781ac (0x7820c-0x78220):
 *       0x7820c: mov r0, r7         (pointer to Pascal string)
 *       0x78210: ldrb r3, [r0], #1  (read Pascal length, advance to text payload)
 *       0x78214: add r3, r3, #1     (compute length + 1)
 *       0x78218: mov r1, r3
 *       0x7821c: str r3, [r6, #8]
 *       0x78220: bl #0x63250        (HF_GetLineCount @0x63250 with len+1)
 *       0x78224: strh r0, [r6]      (store line count in _pageText)
 *   - For ProfileDsc:51 at width 198 (0xc6 passed at CharDscMenu_selectInfo 0x320a0):
 *       Intrinsic lines = 2.
 *       With overlong byte (raw.next = 0x6a from next row), HF_GetLineCount returns 3 lines.
 *   - The port reproduces this native behavior in rop3NativeWrap (notebook.js).
 */


const ROOT = resolve(__TESTS_DIR, '..');

test('S10-13: notebook.js carries ORIGINAL-BUG P3-S10-R2-13 marker comment', () => {
  const nbSrc = readFileSync(resolve(ROOT, 'src/packs/rop3/render/notebook.js'), 'utf8');
  assert.match(
    nbSrc,
    /\/\/\s*ORIGINAL-BUG\s+P3-S10-R2-13:/,
    'notebook.js carries ORIGINAL-BUG P3-S10-R2-13 marker',
  );
});

test('S10-13: MenuFrame_initPageText @0x7820c-0x78220 overlong byte read reproduced in rop3NativeWrap', () => {
  const cat = CATNS.loadRoP3Catalogs(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/catalogs.json'), 'utf8')));
  const raw = NB.rop3CatalogTextBytes(cat, 'ProfileDsc:51');
  assert.ok(raw, 'ProfileDsc:51 exists in catalog');
  assert.equal(raw.next, 0x6a, 'ProfileDsc:51 neighboring byte is 0x6a');

  // Intrinsic length only (without overlong byte) yields 2 lines:
  const intrinsicLines = NB.rop3HfLineCountBytes(raw.bytes, raw.bytes.length, 198);
  assert.equal(intrinsicLines, 2, 'ProfileDsc:51 intrinsic text is 2 lines');

  // rop3NativeWrap reproduces the original bug (reads len + 1 bytes), yielding 3 lines:
  const wrapped = NB.rop3NativeWrap(raw, 198);
  assert.equal(wrapped.pageLineCount, 3, 'rop3NativeWrap returns 3 lines due to reading overlong byte');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s11-03-popup-arrow-blend.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s11-03-popup-arrow-blend", async () => {
/** S11-03 — Acquisition-popup arrows use native blend mode 4 instead of overwriting background.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_drawDnArrow @0x42204:
 *     - reads MainFrame_Get() % 10 (visible while <= 4)
 *     - draws GUI child 0x11 (17) at (x+3, y) and child 0x12 (18) at (x, y)
 *     - calls DM_DrawEffect with blend=4, alpha=255 (0xff), flip=0x10, anchor=9.
 *
 *  The port's paintAcquisition previously called ctx.drawImage (overwriting background
 *  with opaque bounding box), and EventMgr_drawDnArrow in notebook.js pushed gbm ops
 *  without blend or flip.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S11-03 native words: EventMgr_drawDnArrow passes blend=4, flip=0x10, anchor=9', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_drawDnArrow @0x42204
  assert.equal(BIN.readUInt32LE(0x4224c), 0xe3a01011, 'mov r1, #0x11 (child 17) @0x4224c');
  assert.equal(BIN.readUInt32LE(0x42258), 0xe3a0b004, 'mov fp, #4 (blend 4) @0x42258');
  assert.equal(BIN.readUInt32LE(0x4225c), 0xe3a0a010, 'mov sl, #0x10 (flip 0x10) @0x4225c');
  assert.equal(BIN.readUInt32LE(0x42288), 0xe3a03009, 'mov r3, #9 (anchor 9) @0x42288');
  assert.equal(BIN.readUInt32LE(0x4229c), 0xe58db024, 'str fp, [sp, #0x24] (blend 4) @0x4229c');
  assert.equal(BIN.readUInt32LE(0x422a0), 0xe58d1028, 'str r1, [sp, #0x28] (alpha 255) @0x422a0');
});

test('S11-03: rop3NotebookOps emits EventMgr_drawDnArrow with blend 4 and flip 0x10', () => {
  const ops = rop3NotebookOps([['EventMgr_drawDnArrow', 100, 200]], {
    lcd: { CX: 120, CY: 200 },
    frameNo: 0,
  });
  const arrows = ops.filter((op) => op.record === 'i/MGR_GUI' && (op.child === 0x11 || op.child === 0x12));
  assert.equal(arrows.length, 2, 'both arrow cells emitted');
  for (const arrow of arrows) {
    assert.equal(arrow.blend, 4, 'arrow must use blend mode 4');
    assert.equal(arrow.flip, 0x10, 'arrow must use flip 0x10');
    assert.equal(arrow.anchor, 9, 'arrow must use anchor 9');
  }
});

test('S11-03: paintAcquisition rasterizes arrow using blend effect rather than bare drawImage', async () => {
  const drawImageCalls = [];
  const W = 240; const H = 400;
  const ctx = {
    canvas: { width: W, height: H },
    drawImage(...args) { drawImageCalls.push(args); },
    fillRect() {},
    save() {}, restore() {}, translate() {}, scale() {},
    getImageData: () => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage() {
      return { width: 8, height: 8, px: new Uint8ClampedArray(8 * 8 * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const popup = { type: 0, itemId: 1 };
  // First call initiates lazy loading of guiArt
  boot.paintAcquisition(popup, { item: () => 'A', char: () => 'B', keyword: () => 'C', profile: () => 'D', message: () => 'E' }, { frameNo: 0 });
  await new Promise((r) => setTimeout(r, 200));

  drawImageCalls.length = 0;
  boot.paintAcquisition(popup, {
    item: () => 'Test Item',
    char: () => 'Char',
    keyword: () => 'Key',
    profile: () => 'Prof',
    message: () => 'Msg',
  }, { frameNo: 0 });

  // At base: boot.paintAcquisition called ctx.drawImage for the arrow (GUI 17/18).
  // With fix: boot.paintAcquisition uses paintWidePartOp blend mode 4 instead of bare ctx.drawImage.
  // Verify that bare ctx.drawImage was not called for the arrow cells (at y=161 or 160).
  const arrowBareBlits = drawImageCalls.filter((call) => call[2] >= 155 && call[2] <= 170);
  assert.equal(arrowBareBlits.length, 0, 'arrow must not be drawn via bare drawImage');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s11-05-mission-toast-x.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s11-05-mission-toast-x", async () => {
/** S11-05 — Item-related mission toast text is shifted one pixel to the right.
 *
 *  Native re-derivation (guest3.arm32):
 *   - HF_GetWidth2 @0x62e3c:
 *     0x62e64: mov sl, #1 (0xe3a0a001) — initializes measured line width to 1.
 *     Accumulates glyph advances; returns measured width if next > maxW or at end.
 *   - MissionData_drawBase @0x34694:
 *     0x34848: mov r3, #0x6e (maxW = 110 for mission title)
 *     0x3484c: sub r1, fp, #0x1e (x - 30)
 *     0x34854: bl #0x6a3d4 (HF_DrawItemTextAnchorH2, which subtracts HF_GetWidth2 width)
 *     For mission 1 title "분해의 기본", native measured width is 60 (glyph advances 59 + 1),
 *     giving title origin x = 210 - 60 = 150 when popup x = 240.
 *
 *  Port defect:
 *   - paintRoP3MissionPop subtracted `line.width` (59) directly instead of the native
 *     measured width `rop3HfLineWidth(line, 110)` (60), shifting the text 1 pixel
 *     to the right (origin at 151 instead of 150).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-05 native words: HF_GetWidth2 starts width at 1; MissionData_drawBase uses maxW 110 and x-30', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // HF_GetWidth2 @0x62e3c: 0x62e64 mov sl, #1
  assert.equal(BIN.readUInt32LE(0x62e64), 0xe3a0a001, 'mov sl, #1 @0x62e64');
  // MissionData_drawBase @0x34694:
  // 0x34848: mov r3, #0x6e (110)
  assert.equal(BIN.readUInt32LE(0x34848), 0xe3a0306e, 'mov r3, #0x6e @0x34848');
  // 0x3484c: sub r1, fp, #0x1e
  assert.equal(BIN.readUInt32LE(0x3484c), 0xe24b101e, 'sub r1, fp, #0x1e @0x3484c');
  // 0x34854: bl #0x6a3d4
  assert.equal(BIN.readUInt32LE(0x34854), 0xeb00d6de, 'bl HF_DrawItemTextAnchorH2 @0x34854');
});

test('S11-05: mission toast title aligns to x = op.x - rop3HfLineWidth(line, 110)', () => {
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80; // top-left pixel set
  const glyph = { kind: 'korean', index: 0, unicode: '분', bytes, advance: 11 };

  const line = {
    width: 59,
    lineIndex: 0,
    items: [
      { kind: 'glyph', char: '분', x: 0, drawX: 0, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '해', x: 11, drawX: 11, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '의', x: 22, drawX: 22, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: ' ', x: 33, drawX: 33, advance: 4, color: '#a7a090', glyph },
      { kind: 'glyph', char: '기', x: 37, drawX: 37, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '본', x: 48, drawX: 48, advance: 11, color: '#a7a090', glyph },
    ],
  };

  const font = {
    font: { glyphForChar: () => glyph },
    layout: () => ({ pages: [{ lines: [line] }] }),
    drawPage: () => { throw new Error('must use 565 pixel path'); },
  };

  const canvas = makeCanvas(240, 400);
  const frame = { x: 240, y: 8, alpha: 100, alpha2: 100, id: 1 };
  const ops = describeRoP3MissionPopDraw(frame).filter((o) => o.kind === 'text' && o.role === 'title');

  paintRoP3MissionPop(canvas, ops, { font, text: () => '분해의 기본' });

  const wordAt = (x, y) => {
    const d = (y * 240 + x) * 4;
    return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  };

  // Popup x is 240; title dx is -30 -> op.x is 210.
  // Native width is 60 -> text origin is 150, so the first pixel is at (150, 21).
  // At base: subtracted line.width (59) -> text origin was 151, leaving (150, 21) unpainted.
  assert.notEqual(wordAt(150, 21), 0, 'first glyph pixel must be painted at native origin x=150, not shifted to 151');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s11-item-bullet-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s11-item-bullet-bank", async () => {
/** S11-01 — the remaining-ammunition pips draw _cGUIImage, not _cItemImage.
 *
 *  Native re-derivation (guest3.arm32):
 *   - Item_drawBullet @0x69860: `sub r0,r0,#0x36` / `cmp r0,#7` /
 *     `addls pc,pc,r0,lsl #2` @0x69878, table @0x69884: item 0x36 -> mov
 *     r4,#4 @0x699d0, 0x3b -> #3 @0x699c8, 0x3c -> #2 @0x699c0, 0x3d -> #1
 *     @0x698a4.
 *   - @0x698b8 `ldr r1,[pc,#0x128]` reads the literal @0x699e8 = 0x5a4; the
 *     GOT base from @0x69864/@0x69870 + the slot at @0x6991c resolve
 *     GOT[0x5a4] = 0xbcba8 = _cGUIImage (i/MGR_GUI), then Gbm_getGbm(child 4)
 *     @0x69928. The last pip is 100 % (@0x69920 moveq fp,#0x64), the others
 *     60 % (@0x69924 movne fp,#0x3c), at showX+3+9i / showY+3 (@0x698c4,
 *     @0x699ac, @0x69988/@0x69998).
 *   - Item_drawCursorItem's own composite reads _cItemImage at GOT 0xa50
 *     (@0x69a30/@0x69a4c), so the two banks must stay distinct.
 *
 *  The host paint (src/packs/rop3/core/boot.js renderRoom cursor arm) must therefore
 *  resolve the pip child from i/MGR_GUI. This test drives the real boot paint
 *  over the real session/world3 cursor and records which served image the
 *  final (opaque) pip is blitted with.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const manifest = readJson(path.join(A3, 'manifest.json'));
const images = new Map(manifest.images.map((i) => [i.src, i]));
const record = (name) => manifest.records.find((r) => r.name === name);

function recordingCanvas() {
  const calls = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', calls,
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {},
    arc() {}, fill() {}, strokeRect() {}, fillText() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(img, x, y) { calls.push(['drawImage', img?.src ?? null, x, y, img?.width, img?.height]); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {},
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
  };
  return ctx;
}

async function bootWith(heldItem) {
  const ctx = recordingCanvas();
  const renderer = {
    ctx,
    async loadImage(src) {
      const d = images.get(src) ?? { width: 8, height: 8 };
      // px lets the wide-part raster take its node fast path (no temp canvas).
      return { width: d.width, height: d.height, src, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const cur = boot.session.world3.cur;
  W3.__bytes.wr8(cur, W3.CUR.SHOW, 1);
  W3.__bytes.wr8(cur, W3.CUR.TYPE, 1);
  W3.__bytes.wr8(cur, W3.CUR.MOT, 0);
  W3.__bytes.wr16(cur, W3.CUR.ITEM, heldItem);
  W3.__bytes.wr16(cur, W3.CUR.X, 0x20);
  W3.__bytes.wr16(cur, W3.CUR.Y, 0x20);
  const ops = W3.peekDrawMap(boot.session.world3, 1, boot.session.world3Hooks?.drawLists?.() ?? {}, { fgiOption: 1, bgiOption: 1 })
    .filter((o) => o.op === 'cursor');
  const r = await boot.renderRoom({ frameOps: ops, eventTop: false, eventLayers: false });
  return { ctx, ops, r };
}

test('S11-01 native words: Item_drawBullet reads GOT 0x5a4 = _cGUIImage, 4/3/2/1 pips', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x698b8), 0xe59f1128, 'ldr r1,[pc,#0x128] -> literal 0x5a4 (GOT slot)');
  assert.equal(BIN.readUInt32LE(0x699e8), 0x000005a4, 'GOT offset 0x5a4 = _cGUIImage (0xbcba8)');
  assert.equal(BIN.readUInt32LE(0x699d0), 0xe3a04004, 'item 0x36 -> 4 pips');
  assert.equal(BIN.readUInt32LE(0x699c8), 0xe3a04003, 'item 0x3b -> 3 pips');
  assert.equal(BIN.readUInt32LE(0x699c0), 0xe3a04002, 'item 0x3c -> 2 pips');
  assert.equal(BIN.readUInt32LE(0x698a4), 0xe3a04001, 'item 0x3d -> 1 pip');
});

test('S11-01: the pip draw ops name the GUI bank, the cursor composite keeps the item bank', async () => {
  const { ops } = await bootWith(0x36);
  const gbm = ops.filter((o) => o.kind === 'gbm');
  assert.deepEqual(gbm.slice(0, 2).map((o) => [o.bank, o.child]), [['item', 0xab], ['item', 0x47]],
    'Item_drawCursorItem composite still reads _cItemImage');
  const pips = gbm.slice(2);
  assert.equal(pips.length, 4, 'item 0x36 draws four pips');
  for (const p of pips) assert.deepEqual([p.bank, p.child], ['gui', 4], '_cGUIImage child 4');
  assert.deepEqual(pips.map((p) => p.alpha), [153, 153, 153, 255], 'last pip 100 %, others 60 %');
  assert.deepEqual(pips.map((p) => p.x), [3, 12, 21, 30], 'showX+3+9i');
  assert.ok(pips.every((p) => p.y === 3), 'showY+3');
});

test('S11-01: the host blits the opaque pip from i/MGR_GUI[4] for every gun item', async () => {
  const gui4 = images.get(manifest.images.find((i) => i.id === record('i/MGR_GUI').imageIds[4]).src);
  const item4 = images.get(manifest.images.find((i) => i.id === record('i/MGR_I').imageIds[4]).src);
  assert.notEqual(gui4.src, item4.src, 'the two served child-4 images are distinct');
  for (const item of [0x36, 0x3b, 0x3c, 0x3d]) {
    const { ctx } = await bootWith(item);
    const drawn = ctx.calls.filter((c) => c[0] === 'drawImage').map((c) => c[1]);
    assert.ok(drawn.includes(gui4.src), `item 0x${item.toString(16)}: the opaque pip draws i/MGR_GUI[4]`);
    assert.ok(!drawn.includes(item4.src), `item 0x${item.toString(16)}: i/MGR_I[4] is never used as a pip`);
    // The dim pips go through the wide-part raster, so the pip count shows in
    // the world3 op list; the boot paint must not have failed closed.
    assert.ok(!ctx.calls.some((c) => c[0] === 'drawImage' && c[1] === null), 'every blit resolves');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s12-collection-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s12-collection-host", async () => {
// Native ARM32 parity suite: boot with strict-original so the app captures it.
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S12 round-1 — out-of-game collection (CharMenu / KeywordDscMenu) host
 *  parity. Boots the REAL `?game=3` app with a native save envelope whose
 *  `kg_h` banks register ten characters and keyword 24 (the shipped keyword
 *  illustration 0), then drives the production pointer/key seams.
 *
 *  Native anchors:
 *   - CharMenu_Render @0x33f34: drawBg @0x33fbc BEFORE checkTouchPoint @0x33fec
 *     -> a touch changes the selection only after the frame that drew it.
 *   - CharMenu_OnMsgOpen @0x34110-@0x34144: stuSetPage(0x10/0x11) from the
 *     cursor at OPEN; CharMenu_KeyPressed @0x33e38 (keyboard) never repages,
 *     so keyboard paging leaves the attached touch page stale; the ONLY page
 *     moves are the touch arms 15008 -> 0x11 @0x33e0c / 15009 -> 0x10 @0x33d30.
 *   - KeywordDscMenu_KeyPressed @0x6ca9c hides the illustration for CLR/'0'
 *     with no stuSetPage; KeywordDscMenu_checkTouchPoint @0x6ab08 owns the
 *     page: out-of-game touch-open 15003 -> 0xc @0x6ac34, outside-image
 *     15000 -> 0xb @0x6aba4 only while stuGetPage() is still 0xc.
 */


const app = await bootRoP3({
  save: rop3SaveEnvelope(rop3Profile({
    chars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    profiles: [0, 1],
    keywords: [24],
  })),
});
const {
  flushFrames, driveUntil, key, keyup, press, fireTap, tap, ds, zoneOf,
} = app;

const MAINSEL = { x: 120, y: 153 }; // ROP3_MAINMENU_ROWS[0] centre (82,140,76,26)

async function toMenu() {
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) { fireTap(120, 200); await flushFrames(8); }
  assert.equal(ds().rop3TitlePhase, 'menu', 'title reached the main menu');
}

async function openCollection() {
  await toMenu();
  await tap(MAINSEL.x, MAINSEL.y, 12); // MainMenu row 0 -> StartMenu_OnMsgOpen(1)
  await driveUntil(() => ds().rop3TitlePhase === 'start', 40, 'start menu');
  const collectionRow = zoneOf('td/T_D_MM', 4, 15003); // StartMenu row 2 (컬렉션 리스트)
  // With a stored run the StartMenu cursor opens on row 1 (continue), so the
  // first tap moves and the second activates (StartMenuCommon_checkTouchPoint).
  await tap(collectionRow.x, collectionRow.y, 8);
  await tap(collectionRow.x, collectionRow.y, 12);
  await driveUntil(() => ds().rop3CollectionView === 'main', 60, 'CollMain');
}

/* KeywordMenu_KeyPressed @0x6b958 stores CLR/OK/tab in _iKeyCode;
 * KeywordMenu_KeyProc @0x6cdfc (@0x6cff0/@0x6cf6c/@0x6d028) applies it, while
 * KeywordMenu_KeyReleased @0x6b7ec clears _iKeyCode before Proc. Hold keys
 * across Process when KeywordMenu owns the frame. */
async function sustainedPress(k) {
  if (ds().rop3LeafView !== 'keyword' && ds().rop3CollectionView !== 'KeywordMenu') return press(k);
  key(k);
  await flushFrames(2);
  app.doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  return undefined;
}

async function openCharMenu() {
  for (let i = 0; i < 8 && ds().rop3CollectionView !== 'main' && ds().rop3CollectionView !== 'CharMenu'; i += 1) {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  if (ds().rop3CollectionView !== 'main' && ds().rop3CollectionView !== 'CharMenu') {
    throw new Error(`rop3 S12 host: stuck in ${ds().rop3CollectionView} before CharMenu`);
  }
  if (ds().rop3CollectionView === 'CharMenu') {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  const row0 = zoneOf('td/T_D_MM', 9, 15001); // CollMain row 0 (캐릭터 프로필)
  await tap(row0.x, row0.y, 4);
  if (ds().rop3CollectionView !== 'CharMenu') {
    await tap(row0.x, row0.y, 10);
  }
  await driveUntil(() => ds().rop3CollectionView === 'CharMenu', 40, 'CharMenu');
}

async function openKeywordMenu() {
  if (ds().rop3CollectionView !== 'main') {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  const row1 = zoneOf('td/T_D_MM', 9, 15002); // CollMain row 1 (키워드 파일)
  await tap(row1.x, row1.y, 4);
  await tap(row1.x, row1.y, 10);
  await driveUntil(() => ds().rop3CollectionView === 'KeywordMenu', 40, 'KeywordMenu');
}

await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
await openCollection();

test('[S12-06] CharMenu: keyboard paging leaves the APK 0x10 touch page stale (original bug)', async () => {
  await openCharMenu();
  assert.equal(ds().rop3CollectionView, 'CharMenu', 'the collection character list owns the frame');
  for (let i = 0; i < 7; i += 1) { press('ArrowDown'); await flushFrames(1); }
  // CharMenu_KeyPressed @0x33e8c/0x33f24 moves/selections but never repages.
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:7', 'seven Down moves land on cursor 7 (the APK list has 10 rows)');
  const drawnTitle = ds().rop3CollectionTitle;
  assert.ok(drawnTitle, 'row 7 has a name');

  // The drawn page is page 2, so the visible previous arrow sits at (33,321).
  // The APK touch table is still page 0x10, whose next-arrow zone starts at
  // x=69 (act 15008); (33,321) is therefore a MISS on the original.
  ds().rop3CollectionAct = '';
  await tap(33, 321, 4);
  assert.equal(ds().rop3CollectionAct, '', 'visible previous arrow is unresponsive on the stale 0x10 page');
  assert.equal(ds().rop3CollectionTitle, drawnTitle, 'the cursor did not jump to 6');

  // Touch paging still works: page 0x10 act 15008 swaps the stu page to 0x11
  // (@0x33e0c detach 4/attach 5 is the in-game twin), then the previous arrow
  // at (33,321) answers act 15009 (@0x33d30 -> stuSetPage(0x10)).
  await tap(100, 321, 4);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:7', 'touch next keeps cursor 7 and attaches page 0x11');
  await tap(33, 321, 4);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:6', 'after touch paging the previous arrow selects row 6 again');
});

test('[S12-V01] a collection tap changes the drawn selection only after the current frame (CharMenu_Render @0x33f34)', async () => {
  await openCharMenu(); // fresh OnMsgOpen -> cursor 0, page 0x10
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  const row1 = zoneOf('td/T_D_MM', 0x10, 15002); // the second drawn character row
  ds().rop3CollectionAct = '';

  // CharMenu_Render @0x33f34 draws first (drawBg @0x33fbc) and only then runs
  // checkTouchPoint @0x33fec. A browser pointer event lands between frames, so
  // the native transition belongs to the END of the next drawn frame.
  fireTap(row1.x, row1.y);
  assert.equal(ds().rop3CollectionAct, '', 'the touch is queued, not applied on the pointer event');
  await flushFrames(1);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:1', 'the post-draw phase applies the native transition');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionAct, 'CharMenu:cursor:1', 'the transition runs exactly once');
});

test('[S12-V01] a pending tap dies at the native element reset (MainFrame_initTouchPoint @0x6e1d8)', async () => {
  await openCharMenu(); // fresh OnMsgOpen -> cursor 0, page 0x10
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  ds().rop3CollectionAct = '';

  // (100,215) is act 15003 on CharMenu page 0x10 (a row tap) and act 15001 on
  // CollMain page 9 (the 캐릭터 프로필 row), so a stale replay would reopen
  // CharMenu. The pointer resolves its act and queues it; a key that lands
  // before the next menu frame runs CharMenu_KeyPressed(-16) ->
  // CollMain_OnMsgOpen(0) -> stuSetPage(9), and that reset invalidates the
  // queued act (MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode @0x8fe18).
  fireTap(100, 215);
  press('Escape');
  assert.equal(ds().rop3CollectionView, 'main', 'CLR returns to CollMain before the frame');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'main', 'the stale CharMenu tap is not replayed on CollMain');
  assert.equal(ds().rop3CollectionAct, '', 'no CollMain row was activated');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'main', 'still on the hub after the frame boundary');
});

test('[S12-15] KeywordDscMenu: keyboard CLR leaves the 0xc close-up touch page active (original bug)', async () => {
  await openKeywordMenu();
  assert.equal(ds().rop3CollectionView, 'KeywordMenu');
  await sustainedPress('Enter'); // KeywordMenu_KeyPressed -5 -> KeywordMenu_KeyProc @0x6cf6c -> KeywordDscMenu_OnMsgOpen (page 0xb)
  await flushFrames(10);
  assert.equal(ds().rop3CollectionView, 'keyworddsc', 'keyword 24 detail opened');
  const image = zoneOf('td/T_D_MM', 0xb, 15003); // the 0xb illustration button
  await tap(image.x, image.y, 6); // touch-open -> KeywordDscMenu_checkTouchPoint's 0xc @0x6ac34
  // The next frame still shows the close-up; keyboard CLR only hides it and
  // must NOT restore the 0xb page (KeywordDscMenu_KeyPressed @0x6ca9c).
  await sustainedPress('Escape');
  await flushFrames(6);
  assert.equal(ds().rop3CollectionView, 'keyworddsc', 'keyboard CLR hid the image but stayed on the detail');
  // (30,200) is inside the 0xc outside-image band and outside every 0xb zone.
  // On the stale page the original publishes act 15000 -> CLR -> KeywordMenu(0).
  await tap(30, 200, 6);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the stale 0xc page still answers the outside-image tap');
});

test('[S12-V01] chardsc: a pending back tap survives left/right navigation (CharDscMenu_DscLeftRight @0x321ac)', async () => {
  await openCharMenu();
  assert.equal(ds().rop3CollectionView, 'CharMenu');
  await sustainedPress('Enter'); // CharMenu -> charinfo
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'charinfo', 'entered charinfo');
  await sustainedPress('Enter'); // charinfo -> chardsc
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'chardsc', 'entered chardsc');

  // (100,40) is act 15000 on chardsc page 0x13 (cancel / back -> -16).
  // Native CharDscMenu_KeyPressed @0x32ae4 -> CharDscMenu_DscLeftRight @0x321ac
  // never calls stuSetPage or initTouchPoint, so the queued act survives and
  // runs after the next draw.
  fireTap(100, 40);
  await sustainedPress('ArrowRight'); // leftright reselects without a page reset
  assert.equal(ds().rop3CollectionView, 'chardsc', 'ArrowRight kept view in chardsc');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'charinfo', 'the queued back tap executed after the frame and returned to charinfo');

  // Return to hub
  await sustainedPress('Escape');
  await flushFrames(4);
  await sustainedPress('Escape');
  await flushFrames(4);
  assert.equal(ds().rop3CollectionView, 'main', 'clean return to collection hub');
});

test('[S12-V01] collection close and reopen does not replay a stale hub tap (CollMain_KeyPressed(-16) @0x8f140)', async () => {
  for (let i = 0; i < 8 && ds().rop3CollectionView !== 'main'; i += 1) {
    await sustainedPress('Escape');
    await flushFrames(6);
  }
  assert.equal(ds().rop3CollectionView, 'main', 'on collection hub');
  ds().rop3CollectionAct = '';

  // Tap row 0 (CharMenu) then Escape before the frame. CollMain_KeyPressed(-16)
  // @0x8f140 -> StartMenu_OnMsgOpen(0) @0x8efd4 -> stuSetPage(4) resets the
  // touch act. When reopened, the collection must open to the hub and not
  // jump into CharMenu from the stale tap.
  const row0 = zoneOf('td/T_D_MM', 9, 15001);
  fireTap(row0.x, row0.y);
  await sustainedPress('Escape');
  assert.equal(ds().rop3CollectionView, 'closed', 'collection closed by Escape');
  await flushFrames(2);

  // Reopen collection from start menu
  const collectionRow = zoneOf('td/T_D_MM', 4, 15003);
  await tap(collectionRow.x, collectionRow.y, 12);
  await driveUntil(() => ds().rop3CollectionView === 'main' || ds().rop3CollectionView === 'CharMenu', 60, 'reopen collection');
  assert.equal(ds().rop3CollectionView, 'main', 'reopened collection stays on main hub, not stale CharMenu');
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'main', 'still on hub after 3 frames');
});

test('[S12-06] collection KeywordMenu latches digit 0 and refuses CLR until KeyProc clears it', async () => {
  // Native: KeywordMenu_KeyPressed @0x6b958 refuses every competitor while
  // _iKeyCode != -9999 (@0x6b974-0x6b990) and stores EVERY admitted code at
  // @0x6b9a0 (0x30 included), independent of _bInGame; KeywordMenu_KeyProc
  // @0x6cdfc clears the unused code at @0x6cf88 without a transition.
  await openKeywordMenu();
  await flushFrames(16);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the keyword list owns the frame');
  key('0');
  assert.ok(String(ds().rop3MenuKey).endsWith('key:0:queued'),
    `digit 0 occupies the one native slot (got ${ds().rop3MenuKey})`);
  key('Escape');
  assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:latched'),
    `CLR is refused while 0 is latched (got ${ds().rop3MenuKey})`);
  await flushFrames(3);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'KeyProc clears 0 without closing the list');
  keyup('0');
  keyup('Escape');
  await flushFrames(2);
});

async function ensureKeywordMenu() {
  // openKeywordMenu always taps the hub row; tapping it while already inside
  // the list would double-tap a keyword row and open its detail. Only enter
  // when needed, then settle the paper-motion gate.
  if (ds().rop3CollectionView !== 'KeywordMenu') {
    await openKeywordMenu();
  }
  await flushFrames(16);
}

test('[S12-06] collection KeywordMenu latches digits 1/3 and refuses CLR until KeyProc clears them', async () => {
  // Native: KeywordMenu_KeyPressed @0x6b958 refuses every competitor while
  // _iKeyCode != -9999 (@0x6b974-0x6b990) and stores EVERY admitted code at
  // @0x6b9a0 — 0x31/0x33 take no immediate-action branch (@0x6ba8c/@0x6ba94
  // return). KeywordMenu_KeyProc @0x6cdfc routes 0x31/0x33 (@0x6cf4c/0x6cf54)
  // to @0x6d028, whose _bInGame test @0x6d038 falls through to the @0x6cf88
  // clear out-of-game: no tab switch, the list stays open.
  for (const digit of ['1', '3']) {
    await ensureKeywordMenu();
    assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'the keyword list owns the frame');
    key(digit);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${digit}:queued`),
      `digit ${digit} occupies the one native slot (got ${ds().rop3MenuKey})`);
    key('Escape');
    assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:latched'),
      `CLR is refused while ${digit} is latched (got ${ds().rop3MenuKey})`);
    await flushFrames(3);
    assert.equal(ds().rop3CollectionView, 'KeywordMenu', `KeyProc clears ${digit} without closing the list`);
    keyup(digit);
    keyup('Escape');
    await flushFrames(2);
  }
});

test('[S12-06] collection KeywordMenu 1/3: a release or a Proc before CLR frees the slot', async () => {
  // KeywordMenu_KeyReleased @0x6b7ec stores -9999 unconditionally (@0x6b81c),
  // so a release before the next Proc cancels the latched 1/3 and the
  // following CLR is admitted. Likewise a Proc clears the latch (@0x6cf88),
  // so CLR on the next frame closes the list.
  for (const digit of ['1', '3']) {
    await ensureKeywordMenu();
    key(digit);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${digit}:queued`),
      `digit ${digit} occupies the slot (got ${ds().rop3MenuKey})`);
    keyup(digit); // the release cancels the latch before Proc runs
    key('Escape');
    assert.ok(String(ds().rop3MenuKey).endsWith('key:CLR:queued'),
      `CLR is admitted after the ${digit} release (got ${ds().rop3MenuKey})`);
    await flushFrames(2);
    assert.equal(ds().rop3CollectionView, 'main', `CLR closes the list after the ${digit} release`);
    keyup('Escape');
    await flushFrames(2);
  }

  // Next-frame control: the Proc consumed the latch, so a fresh CLR closes.
  await ensureKeywordMenu();
  key('1');
  await flushFrames(1);
  assert.equal(ds().rop3CollectionView, 'KeywordMenu', 'Proc clears 1 without closing the list');
  keyup('1');
  key('Escape');
  await flushFrames(2);
  assert.equal(ds().rop3CollectionView, 'main', 'CLR on the next frame closes the list');
  keyup('Escape');
  await flushFrames(2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s12-ingame-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s12-ingame-host", async () => {
// Native ARM32 parity suite: boot with strict-original so the app captures it.
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S12 round-1 — in-game notebook (KeywordDscMenu) host parity.
 *  Boots the REAL `?game=3` app with a native save envelope whose `kg_h`
 *  keyword bank holds keyword 24 (환풍구의 나사, illustration 0), restarts the
 *  run from the title (the native StartMenu confirm chain), answers the whole
 *  opening through the shipped scripts with player input, then drives the
 *  GameMenu keyboard seam and the production pointer seam.
 *
 *  Native anchors:
 *   - KeywordDscMenu_Render @0x6b514 gates on the settled paper (0xe) before
 *     checkTouchPoint @0x6ab08.
 *   - KeywordDscMenu_checkTouchPoint @0x6ab08: in-game 15007 sends key 0x30
 *     (@0x6ac74) and, when `_isKeyImgShow` became 1, stuSetPage(0xb)
 *     (@0x6aba4); 15000 sends CLR (@0x6ac40) and stuSetPage(0xa) whenever the
 *     image is hidden afterwards (@0x6ac60).
 *   - KeywordDscMenu_KeyPressed @0x6ca9c: 0x30 opens/hides the illustration
 *     (@0x6cb88 / @0x6cae4) with NO stuSetPage; CLR while it is shown
 *     (@0x6cac8 -> @0x6cae4) also leaves the page untouched.
 */


const app = await bootRoP3({
  save: rop3SaveEnvelope(rop3Profile({ chars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], keywords: [24] })),
});
const {
  flushFrames, driveUntil, key, keyup, press, holdKey, fireTap, tap, ds, zoneOf,
} = app;

const MAINSEL = { x: 120, y: 153 }; // ROP3_MAINMENU_ROWS[0] centre

async function toMenu() {
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) { fireTap(120, 200); await flushFrames(8); }
  assert.equal(ds().rop3TitlePhase, 'menu', 'title reached the main menu');
}

/* KeywordMenu_KeyPressed @0x6b958 stores CLR/OK/tab in _iKeyCode;
 * KeywordMenu_KeyProc @0x6cdfc (@0x6cff0/@0x6cf6c/@0x6d028) applies it, while
 * KeywordMenu_KeyReleased @0x6b7ec clears _iKeyCode before Proc. Hold keys
 * across Process when KeywordMenu owns the frame. */
async function sustainedPress(k) {
  if (ds().rop3LeafView !== 'keyword' && ds().rop3CollectionView !== 'KeywordMenu') return press(k);
  key(k);
  await flushFrames(2);
  app.doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  return undefined;
}

async function confirmYes() { // Yes/No opens on 아니오 (_isYesNoLSel = 0)
  await sustainedPress('ArrowLeft');
  await flushFrames(2);
  await sustainedPress('Enter');
  await flushFrames(8);
}

/* Title -> StartMenu -> restart confirm chain -> the run starts. */
await toMenu();
await tap(MAINSEL.x, MAINSEL.y, 12); // MainMenu row 0 -> StartMenu_OnMsgOpen(1)
await driveUntil(() => ds().rop3TitlePhase === 'start', 40, 'start menu');
const startRow = zoneOf('td/T_D_MM', 4, 15001); // StartMenu row 0 (the stored run asks first)
await tap(startRow.x, startRow.y, 8); // move cursor 1 -> 0
await tap(startRow.x, startRow.y, 8); // activate -> RestartMenu
await driveUntil(() => ds().rop3TitlePhase === 'confirm', 20, 'restart confirm');
await confirmYes(); // RestartMenu 예 -> RestartQ
await confirmYes(); // RestartQ 예 -> GameData_loadDataType(2) + the saved card
assert.equal(ds().rop3SaveLoaded, 'restart:1099B', 'the run record was applied');
await fireTap(120, 200); // MainFrame_ElementAnyPointOK -> confirm:restart:yes
await flushFrames(10);

const tally = await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { fireTap(x, y); },
  choose: 0, maxFrames: 8000,
});
assert.equal(tally.close, 112, 'the whole opening was answered by player input');
assert.equal(ds().rop3State, 'idle');
assert.equal(ds().rop3Map, '1', 'the opening lands on scene 1');
assert.equal(ds().rop3HostError, undefined, 'no host error while booting the run');

/* GameMenu -> keyword tab -> keyword 24 list -> KeywordDscMenu. */
async function openKeywordDsc() {
  if (ds().rop3Menu !== 'open') { key('Escape'); await flushFrames(6); }
  await driveUntil(() => ds().rop3Menu === 'open', 40, 'GameMenu open');
  if (ds().rop3MenuTab !== '1') {
    await sustainedPress('ArrowRight'); // GameMenu_KeyPressed @0x563a8: arrows still page on the touch build
    await flushFrames(6);
  }
  assert.equal(ds().rop3MenuTab, '1', 'keyword tab');
  if (!ds().rop3Leaf || ds().rop3Leaf === 'closed') {
    await sustainedPress('Enter'); // GameMenu_select -> KeywordMenu_OnMsgOpen
    await flushFrames(12);
  }
  assert.equal(ds().rop3Leaf, 'keyword');
  assert.match(String(ds().rop3LeafExtra), /id:24:/, 'keyword 24 is the one enabled in-game row');
  await sustainedPress('Enter'); // KeywordMenu_KeyPressed -5 -> KeywordMenu_KeyProc @0x6cf6c -> KeywordDscMenu_OnMsgOpen(0)
  await flushFrames(20); // paper 0xa -> 0xe gates checkTouchPoint
  assert.equal(ds().rop3LeafView, 'keyworddsc');
}

test('[S12-02] in-game close-up: touch-open attaches page 0xb; an outside tap dismisses via act 15000', async () => {
  await openKeywordDsc();
  // Page 0xa act 15007 (197,181)-(234,219) sends key 0x30 and then sets 0xb.
  await tap(215, 200, 8);
  assert.match(String(ds().rop3SoftkeyTap), /215,200:shell:img$/, 'the illustration opened');
  // Page 0xb's left outside band (0,128)-(52,281) is act 15000 -> CLR.
  await tap(26, 204, 8);
  assert.match(String(ds().rop3SoftkeyTap), /26,204:shell:imgclose$/, 'the 0xb outside zone dismissed the image (page 0xc misses)');
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'the description itself stays open');
});

test('[S12-15] in-game: keyboard CLR hides the illustration but leaves the 0xb touch page stale (original bug)', async () => {
  // Start from a clean KeywordDscMenu_OnMsgOpen state whatever the previous
  // test left: CLR hides a shown image / returns to the list, then reopen.
  await sustainedPress('Escape');
  await flushFrames(6);
  if (ds().rop3LeafView === 'keyworddsc') { await sustainedPress('Escape'); await flushFrames(6); }
  assert.equal(ds().rop3LeafView, 'keyword', 'back on the keyword list');
  await sustainedPress('Enter');
  await flushFrames(20);
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'fresh detail (imgShown false, page 0xa)');
  // Page 0xa act 15007 opens the illustration; the touch arm then sets 0xb.
  await tap(215, 200, 8);
  assert.match(String(ds().rop3SoftkeyTap), /shell:img$/);
  await sustainedPress('Escape'); // KeywordDscMenu_KeyPressed -16 while shown: hide only, no stuSetPage
  await flushFrames(8);
  assert.equal(ds().rop3LeafView, 'keyworddsc', 'CLR hid the image but kept the detail');
  assert.match(String(ds().rop3SoftkeyTap), /key:CLR:imgclose$/);
  // (26,204) is act 15000 on the stale 0xb page and outside every 0xa zone.
  await tap(26, 204, 8);
  assert.match(String(ds().rop3SoftkeyTap), /26,204:shell:back$/, 'the stale page still publishes the outside-image dismiss');
  assert.equal(ds().rop3LeafView, 'keyword', 'the dismiss returned to KeywordMenu(0)');
  // @0x6ac60 ran AFTER that dismiss had re-run KeywordMenu_OnMsgOpen(0). Its
  // stuSetPage(0xa) is stuClear @0x8fe3c + attach, so the 8/9 set is gone and
  // the visible list keeps ONLY page 0xa: page 9's icon grid (act 15010 at
  // 33,212) no longer answers and the detail must not reopen.
  await tap(33, 212, 8);
  assert.match(String(ds().rop3SoftkeyTap), /33,212:shell:miss$/, 'page 9 was cleared with pages 8/9');
  assert.equal(ds().rop3LeafView, 'keyword', 'the cleared icon-grid act cannot open the detail');
  // Only the 0xa page survives: its top-right act 15004 closes the leaf.
  await tap(215, 122, 8);
  assert.equal(ds().rop3Leaf, 'closed', 'the list inherited the 0xa page (apk stale-page consequence)');
});

test('[S12-05] browser key 0 reaches the in-game KeywordDscMenu (KeywordDscMenu_KeyPressed @0x6ca9c)', async () => {
  // Reset to a closed leaf so the following open is independent of the
  // previous test's outcome; the GameMenu itself stays open on tab 1.
  if (ds().rop3Leaf !== 'closed') {
    await sustainedPress('Escape');
    await flushFrames(6);
    if (ds().rop3Leaf !== 'closed') { await sustainedPress('Escape'); await flushFrames(6); }
  }
  assert.equal(ds().rop3Leaf, 'closed');
  await openKeywordDsc();
  key('0'); // MathFrame_KeyPressed 0x30: loadKeywordImg + _isKeyImgShow = 1
  await flushFrames(6);
  assert.equal(ds().rop3SoftkeyTap, 'key:0:img', "the browser '0' reaches the detail");
  assert.equal(ds().rop3LeafView, 'keyworddsc');
  key('0'); // 0x30 while shown: release + hide
  await flushFrames(6);
  assert.equal(ds().rop3SoftkeyTap, 'key:0:imgclose', "the second '0' hides it");
});

test('[S12-08] in-game keyword: keyup before KeyProc cancels Enter / Escape', async () => {
  if (ds().rop3LeafView === 'keyworddsc') {
    await holdKey('Escape', 1);
    await flushFrames(6);
  }
  assert.equal(ds().rop3LeafView, 'keyword');
  // Synchronous keydown + keyup before a frame cancels the pending action
  press('Enter');
  await flushFrames(6);
  assert.equal(ds().rop3LeafView, 'keyword', 'early release cancelled Enter before KeyProc');
});

test('[S12-06] in-game timeline latches unused 7/9/*/# and refuses RIGHT until KeyProc clears them', async () => {
  // Native: TimeLine_KeyPressed @0x54180 refuses every competitor while
  // _iKeyCode != -9999 (@0x5419c-0x541b8) and stores ALL admitted codes at
  // @0x541c8 (0x37/0x39/0x2a/0x23 included); TimeLine_KeyProc @0x59f6c clears
  // the unused code at @0x5a0e0 without moving. MainFrame_KeyPressed @0x6da88
  // dispatches every key to the active element, so the in-game host must
  // forward 7/9/*/# to the open keyword/timeline leaf.
  // Back to the keyword list, then tab-switch to the timeline leaf.
  if (ds().rop3LeafView === 'keyworddsc') {
    press('Escape');
    await flushFrames(6);
    if (ds().rop3LeafView === 'keyworddsc') { await holdKey('Escape'); await flushFrames(6); }
  }
  if (ds().rop3Leaf !== 'closed' && ds().rop3Leaf !== 'timeline') {
    key('3');
    await flushFrames(8);
    keyup('3');
    await flushFrames(8);
  }
  if (ds().rop3Leaf === 'closed') {
    await driveUntil(() => ds().rop3Menu === 'open', 60, 'game menu');
    while (ds().rop3MenuTab !== '2') { press('ArrowRight'); await flushFrames(8); }
    press('Enter');
    await flushFrames(16);
  }
  assert.equal(ds().rop3Leaf, 'timeline', 'the in-game timeline leaf owns the frame');
  await flushFrames(12);
  const cursorPos = () => {
    const m = /char:(-?\d+):time:(\d+)/.exec(String(ds().rop3LeafExtra));
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  for (const k of ['7', '9', '*', '#']) {
    for (let i = 0; i < 4; i += 1) { await holdKey('ArrowLeft'); await flushFrames(2); }
    const before = cursorPos();
    assert.ok(before, 'the open timeline publishes its cursor');
    key(k);
    assert.ok(String(ds().rop3MenuKey).endsWith(`key:${k}:queued`),
      `unused ${k} occupies the one native slot (got ${ds().rop3MenuKey})`);
    key('ArrowRight');
    assert.ok(String(ds().rop3MenuKey).endsWith('right:latched'),
      `RIGHT is refused while ${k} is latched (got ${ds().rop3MenuKey})`);
    await flushFrames(3);
    assert.deepEqual(cursorPos(), before, `KeyProc clears ${k} without moving`);
    keyup(k);
    keyup('ArrowRight');
    await flushFrames(2);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s12-pregame-timeline-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s12-pregame-timeline-key", async () => {
/** S12 round-2 — out-of-game (title Options) TimeLine key routing.
 *
 *  Native anchors:
 *   - TimeLine_KeyPressed @0x54180: GameMenu_isMovingPaperMot first, then the
 *     one-slot _iKeyCode test @0x5419c; 0x541c8 stores EVERY admitted code.
 *   - TimeLine_KeyProc @0x59f6c: 1/3 -> GameMenu_LeftRight @0x5a0bc only when
 *     _isTimeQuick == 0; -16 -> DetailMenu_Close @0x5a168/0x5a188; the default
 *     arm clears the key at 0x5a0e0.
 *   - TimeLine_KeyReleased @0x53f2c clears _iKeyCode before Proc => a
 *     press+release between frames invokes no transition.
 *
 *  Boots the REAL `?game=3` app and reaches the Options -> digit 3 TimeLine
 *  (persistent _gameMenu 1 -> 2), then drives the production keydown/keyup
 *  listeners.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const app = await bootRoP3();
const {
  flushFrames, driveUntil, key, keyup, holdKey, ds,
} = app;
const canvasCalls = () => app.canvas.context2d.calls;

let routedOnce = false;

/** Reach pre-game TimeLine via the shipped playable route (room 1 -> Quit ->
 *  Options --1,1--> TimeLine, keeping tab 1 untouched per S07-R2-09). */
async function openTimeLine() {
  if (!routedOnce) {
    await reachPregameLeaf(app, 'timeline', { titleSkip: 'corner' });
    routedOnce = true;
    await flushFrames(12);
    return;
  }
  if (ds().rop3TitleLeaf === 'opt') {
    await holdKey('1', 8);
    await driveUntil(() => ds().rop3Leaf === 'timeline', 200, 'out-of-game timeline');
    await flushFrames(12);
  }
}

function cursorPos() {
  const m = /char:(\d+):time:(\d+)/.exec(String(ds().rop3LeafExtra));
  return m ? [Number(m[1]), Number(m[2])] : null;
}

test('[S12-06] TimeLine latches digit 0 and refuses RIGHT until KeyProc clears it', async () => {
  await openTimeLine();

  key('0'); // TimeLine_KeyPressed @0x541c8 stores 0x30
  assert.match(String(ds().rop3MenuKey), /key:0:queued$/, 'digit 0 occupies the one native slot');
  const before = cursorPos();
  assert.ok(before, 'the open timeline publishes its cursor');

  key('ArrowRight'); // TimeLine_KeyPressed @0x5419c refuses a competing press
  assert.match(String(ds().rop3MenuKey), /key:right:latched$/, 'RIGHT is refused while 0 is latched');
  assert.deepEqual(cursorPos(), before, 'no horizontal move on the refused press');

  await flushFrames(3); // TimeLine_KeyProc @0x5a0e0 clears the unused 0x30
  assert.deepEqual(cursorPos(), before, 'the default KeyProc arm keeps the cursor');
  keyup('0');
  keyup('ArrowRight');
  await flushFrames(2);
});

test('[S12-06] out-of-game 3 switches only when KeyProc consumes it; release cancels', async () => {
  if (ds().rop3Leaf !== 'timeline') await openTimeLine();
  assert.equal(ds().rop3Leaf, 'timeline');

  // Keydown alone must not leave the timeline (TimeLine_KeyPressed only latches).
  key('3');
  assert.equal(ds().rop3Leaf, 'timeline', 'no tab transition on keydown');
  assert.match(String(ds().rop3MenuKey), /key:3:queued$/, '3 waits in _iKeyCode');

  // TimeLine_KeyReleased @0x53f2c before Proc => no GameMenu_LeftRight.
  keyup('3');
  await flushFrames(3);
  assert.equal(ds().rop3Leaf, 'timeline', 'a release before Proc cancels the tab command');

  // An unreleased 3 is consumed by TimeLine_KeyProc @0x5a0bc.
  key('3');
  await flushFrames(3);
  assert.equal(ds().rop3TitleLeaf, 'opt', 'KeyProc dispatches GameMenu_LeftRight to Options');
  keyup('3');
  await flushFrames(2);
});

/** Settled Options --1--> timeline (OptMainMenu drops every key while its
 *  paper moves, rop3OptKey @src/packs/rop3/render/optmenu.js:147, so settle first). */
async function optionsDigit1ToTimeline() {
  for (let i = 0; i < 20 && ds().rop3Leaf !== 'timeline'; i += 1) {
    key('1');
    keyup('1');
    await flushFrames(4);
  }
  assert.equal(ds().rop3Leaf, 'timeline', 'digit 1 in settled Options reopens the timeline tab');
  await flushFrames(12); // settle the timeline paper (the paint gate is 0xd)
}

test('[S12-06] a queued out-of-game tab/CLR transition paints the new owner in the same frame', async () => {
  // Native frame order: timerCB calls MainFrame_Process @0x7ea68, then
  // unconditionally MainFrame_Render @0x7ea6c, which invokes the CURRENT
  // nBASE_Render @0x6e660-0x6e66c. TimeLine_Proc @0x5a1b4 runs
  // TimeLine_KeyProc @0x59f6c in the Process phase, so a consumed 1/3
  // (GameMenu_LeftRight @0x5a0dc) or CLR (DetailMenu_Close @0x5a188) paints
  // the replacement owner before that same tick's flush @0x7ea98.
  assert.equal(ds().rop3TitleLeaf, 'opt', 'the previous test left title Options open');

  // Queued digit 3: the KeyProc frame itself must draw Options.
  await optionsDigit1ToTimeline();
  key('3');
  assert.match(String(ds().rop3MenuKey), /key:3:queued$/, '3 waits in _iKeyCode');
  canvasCalls().length = 0;
  await flushFrames(1);
  assert.equal(ds().rop3TitleLeaf, 'opt', 'KeyProc dispatches GameMenu_LeftRight to Options');
  assert.ok(canvasCalls().length > 0,
    `the transition frame paints the new owner (got ${canvasCalls().length} canvas calls)`);
  keyup('3');

  // Queued CLR: the KeyProc frame itself must draw the menu strip.
  await optionsDigit1ToTimeline();
  key('Escape');
  assert.match(String(ds().rop3MenuKey), /key:CLR:queued$/, 'CLR waits in _iKeyCode');
  canvasCalls().length = 0;
  await flushFrames(1);
  assert.equal(ds().rop3Menu, 'open', 'KeyProc runs DetailMenu_Close to the menu strip');
  assert.ok(canvasCalls().length > 0,
    `the CLR transition frame paints the menu (got ${canvasCalls().length} canvas calls)`);
  keyup('Escape');
  await flushFrames(2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
