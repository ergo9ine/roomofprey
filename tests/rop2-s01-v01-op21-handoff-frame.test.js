/** S01-V01 — Opcode 21 chained event: the APK's handoff frame paints nothing,
 *  and first draws the child event's wait one 50 ms frame later.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_onFunctions @0x3e9c0, case 21 @0x3ec78-0x3ec90:
 *     stores opcode 21 in [G+8] (@0x3e9dc), reads 1-byte operand into [G+0xe]
 *     via Token_get (@0x3ec84-0x3ec88), and returns 0 (@0x3ec8c `mov r0, #0`).
 *     EventMgr_tick @0x3f8a8-0x3f8ac (`cmp r0, #0; beq 0x3f928`) returns 1,
 *     so Frame N (the frame that executed op21) still renders normally.
 *   - EventMgr_tickEvent @0x3fa04, op21 arm @0x3fa24-0x3fa68:
 *     on Frame N+1, `ldrsb r3, [r5, #8]; cmp r3, #0x15; beq 0x3fa4c` runs
 *     `EventMgr_initTemp` (@0x3fa4c -> @0x3bcbc), loads `ldrb r1, [r5, #0xe]`
 *     (@0x3fa50) and `mvn r0, #0` (@0x3fa54), and calls
 *     `EventMgr_checkAndDoEvent` (@0x3fa58 -> @0x3f938).
 *   - EventMgr_checkAndDoEvent @0x3f938:
 *     when `EventMgr_checkEvent` (@0x3f95c) queues a matching child function,
 *     it runs a nested `EventMgr_tickEvent` (@0x3f96c) — executing the child's
 *     first action batch (e.g. op64 select or op43 dialogue) — and returns 1
 *     (@0x3f978 / @0x3f984). Back in the outer `EventMgr_tickEvent`, `r4 != 0`
 *     (@0x3fa5c-0x3fa60) falls through to `mov r0, #0; pop` (@0x3fa64-0x3fa68).
 *   - EventMgr_Render @0x3fb08:
 *     calls `EventMgr_tickEvent` (@0x3fb5c) and immediately checks
 *     `cmp r0, #0; beq 0x3fc98` (@0x3fb60-0x3fb64), returning BEFORE
 *     gameover (@0x3fb78), staff (@0x3fb84), clear/Map_drawMap (@0x3fbb4-0x3fbb8),
 *     drawEffSprite (@0x3fbe8), drawText (@0x3fbec/@0x3fdf4), and drawSelect
 *     (@0x3fc04). Frame N+1 therefore paints nothing (keeping Frame N's picture),
 *     and Frame N+2 is the first frame that ticks and draws the child's wait.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import { decodeRoP2FunctionBytes } from '../src/game/rop2/scenario.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { APP_SRC, extractFunction, extractSeamMethods } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function extractSelectSeamMethods(src) {
  const start = src.indexOf('// ---- select (op64/65) seam ----');
  const end = src.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select popup seam methods found in src/app.js');
  return src.slice(start, end);
}

async function createProductionSliceRig() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const contentJson = readJson(path.join(ASSETS, 'content.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spies = {
    renderRoom: 0,
    paintDialogue: 0,
    selectPaint: 0,
    acqPaint: 0,
    ctxOps: 0,
  };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() { spies.ctxOps += 1; },
    roundRect() {},
    fillText() { spies.ctxOps += 1; },
    fillRect() { spies.ctxOps += 1; },
    drawImage() { spies.ctxOps += 1; },
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { spies.ctxOps += 1; },
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const realRenderRoom = boot.renderRoom.bind(boot);
  const realPaintDialogue = boot.paintDialogue.bind(boot);
  boot.renderRoom = async (...args) => {
    spies.renderRoom += 1;
    return realRenderRoom(...args);
  };
  boot.paintDialogue = (...args) => {
    spies.paintDialogue += 1;
    return realPaintDialogue(...args);
  };

  const fakeBankImg = { width: 24, height: 24, px: new Uint8ClampedArray(24 * 24 * 4) };
  const fakeFont = {
    ready: true,
    measure: (s) => String(s ?? '').length * 10,
    drawText: () => { spies.ctxOps += 1; },
    drawGlyph: () => { spies.ctxOps += 1; },
  };
  const fakeAssets = {
    banks: { 0: [fakeBankImg], 1: [fakeBankImg], 2: [fakeBankImg], 3: [fakeBankImg] },
    font: fakeFont,
  };

  const rop2Host = {
    title: { tick() {}, paint() {}, paintMenuFrameBack() {} },
    select: null,
    acquisition: null,
    gameover: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    credits: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    audio: { noteGesture() {}, handle() {} },
  };

  const rop2KeyLatch = createRoP2KeyLatch();
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2GameStarted = true;
let rop2OptOverlay = null;
let rop2Mini = null;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldSaveStep = 0;
let rop2WorldNav = null;
let rop2WorldNavPublished = '';
let rop2PrevWait = null;
let rop2FrameDue = 0;
let rop2FrameLastSample = 0;
let rop2FrameBusy = false;
let rop2MenuAnimPending = false;
let rop2RepaintChain = Promise.resolve();
let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
const rop2CollectionHub = { status: () => ({ mounted: false }), tick() {}, paint() {} };
const rop2Menu = { isOpen: () => false };
const rop2Qm = { open: false };
const gate = { isCurrent: () => true };
const token = 's01-v01';

function getRoP2FrameSliceMs() { return 50; }
function installRoP2DefaultFrameRate() { return 50; }
function rop2EventTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
function rop2WorldTouchFrameHead() {}
function rop2WorldNavStale() { return false; }
function rop2ResetWorldNav() {}
function rop2PublishNavCursor() {}
function rop2PublishRoomCursor() {}
function rop2WorldData() { return {}; }
function cursorHandoffRescanRoP2(c) { return { cursor: c, hover: null, edgeDir: -1 }; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2RunWorldOkDone() {}
function rop2PollRoomTimerAfterInput() { return false; }
function rop2DrawBackStep() {}
function drainRoP2Audio() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2SaveTouchFrameHead() {}
function rop2ConsumeMenuHandoff() {}
function publishRoP2BandAudit() {}
function paintRoP2RoomTimerHud() {}
function paintRoP2WorldSavePopupHud() {}
function paintRoP2QuickMenuPanel() {}
async function renderRoP2MenuFrame() {}
async function openRoP2SelectMenuOverSelect() {}
function paintRoP2TitleOptions() {}
function paintRoP2MiniFrame() {}

function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSelectSeamMethods(APP_SRC)}
  ${extractSeamMethods(APP_SRC)}
  gameoverId() {
    if (rop2.session.wait !== 'gameover' || rop2.session.pendingRequest?.type !== 'gameover') return null;
    return rop2.session.pendingRequest.id;
  },
  gameoverPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  gameoverChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
  creditsPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  creditsChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
};

${extractFunction(APP_SRC, 'rop2PublishWaitState')}
${extractFunction(APP_SRC, 'rop2DialogueKey')}
${extractFunction(APP_SRC, 'syncRoP2DialoguePaging')}
${extractFunction(APP_SRC, 'rop2RepaintAfterTap')}
${extractFunction(APP_SRC, 'rop2RepaintScheduled')}
${extractFunction(APP_SRC, 'rop2RepaintNow')}
${extractFunction(APP_SRC, 'paintRoP2Overlays')}
${extractFunction(APP_SRC, 'rop2PaintFrame')}
${extractFunction(APP_SRC, 'ensureRoP2GameOverMount')}
${extractFunction(APP_SRC, 'ensureRoP2CreditsMount')}
${extractFunction(APP_SRC, 'syncRoP2SurfaceTransitions')}
${extractFunction(APP_SRC, 'rop2GameSlice')}
${extractFunction(APP_SRC, 'rop2FrameOwnerOnce')}

return {
  rop2Session,
  rop2RepaintAfterTap,
  getPrevWait: () => rop2PrevWait,
  setPrevWait: (w) => { rop2PrevWait = w; },
  async stepFrame(nowMs) {
    rop2FrameDue = 0;
    const ran = await rop2FrameOwnerOnce(nowMs);
    await rop2RepaintChain;
    return ran;
  },
};
`;

  const host = new Function(
    'rop2', 'canvas', 'rop2Host', 'rop2KeyLatch',
    'rop2DialoguePageView', 'rop2TextBoxWrapWidth',
    code,
  )(boot, canvas, rop2Host, rop2KeyLatch, rop2DialoguePageView, rop2TextBoxWrapWidth);

  const realSelect = createRoP2SelectAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    assets: () => fakeAssets,
  });
  realSelect.mount();
  rop2Host.select = {
    ...realSelect,
    paint() {
      spies.selectPaint += 1;
      return realSelect.paint();
    },
  };

  const realAcq = createRoP2AcquisitionAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    content: () => boot.content ?? contentJson,
    assets: () => fakeAssets,
  });
  realAcq.mount();
  rop2Host.acquisition = {
    ...realAcq,
    paint() {
      spies.acqPaint += 1;
      return realAcq.paint();
    },
  };

  const resetSpies = () => {
    spies.renderRoom = 0;
    spies.paintDialogue = 0;
    spies.selectPaint = 0;
    spies.acqPaint = 0;
    spies.ctxOps = 0;
  };

  return { boot, session: boot.session, canvas, host, spies, resetSpies };
}

test('S01-V01: ELF pins EventMgr_onFunctions op21 park, EventMgr_tickEvent 0-return handoff, and EventMgr_Render early exit', { skip: !BIN && 'guest binary not staged at .analysis/rop2/native/...' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  const beqTarget = (va) => {
    const insn = u32(va);
    assert.equal(insn >>> 24, 0x0a, `expected BEQ at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_onFunctions @0x3e9c0, op21 arm @0x3ec78-0x3ec90:
  // Token_get(1) -> [G+0xe], then `mov r0, #0` ends the batch (Frame N still renders).
  assert.equal(u32(0x3ec84), 0xe283100e, '0x3ec84: add r1, r3, #0xe');
  assert.equal(blTarget(0x3ec88), 0x56598, '0x3ec88: bl Token_get @0x56598');
  assert.equal(u32(0x3ec8c), 0xe3a00000, '0x3ec8c: mov r0, #0');

  // EventMgr_tickEvent @0x3fa04, op21 arm @0x3fa24-0x3fa68:
  // initTemp -> checkAndDoEvent(-1, [r5,#0xe]) -> even when child found (r4 != 0), returns 0!
  assert.equal(u32(0x3fa24), 0xe1d530d8, '0x3fa24: ldrsb r3, [r5, #8]');
  assert.equal(u32(0x3fa30), 0xe3530015, '0x3fa30: cmp r3, #0x15 (op21)');
  assert.equal(beqTarget(0x3fa34), 0x3fa4c, '0x3fa34: beq 0x3fa4c');
  assert.equal(blTarget(0x3fa4c), 0x3bcbc, '0x3fa4c: bl EventMgr_initTemp @0x3bcbc');
  assert.equal(u32(0x3fa50), 0xe5d5100e, '0x3fa50: ldrb r1, [r5, #0xe]');
  assert.equal(u32(0x3fa54), 0xe3e00000, '0x3fa54: mvn r0, #0 (-1)');
  assert.equal(blTarget(0x3fa58), 0x3f938, '0x3fa58: bl EventMgr_checkAndDoEvent @0x3f938');
  assert.equal(u32(0x3fa5c), 0xe2504000, '0x3fa5c: subs r4, r0, #0');
  assert.equal(beqTarget(0x3fa60), 0x3fadc, '0x3fa60: beq 0x3fadc (no child)');
  assert.equal(u32(0x3fa64), 0xe3a00000, '0x3fa64: mov r0, #0 (child ran, outer tickEvent returns 0)');
  assert.equal(u32(0x3fa68), 0xe8bd8070, '0x3fa68: pop {r4, r5, r6, pc}');

  // EventMgr_checkAndDoEvent @0x3f938 runs nested tickEvent (@0x3f96c) and returns 1 (@0x3f978 / @0x3f984).
  assert.equal(blTarget(0x3f96c), 0x3fa04, '0x3f96c: bl EventMgr_tickEvent @0x3fa04');
  assert.equal(u32(0x3f978), 0xe3a00001, '0x3f978: mov r0, #1');
  assert.equal(u32(0x3f984), 0xe3a00001, '0x3f984: mov r0, #1');

  // EventMgr_Render @0x3fb08: `bl tickEvent; cmp r0, #0; beq 0x3fc98` skips the entire draw pass.
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent @0x3fa04');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(beqTarget(0x3fb64), 0x3fc98, '0x3fb64: beq 0x3fc98 (epilogue before clear/drawMap/drawText/drawSelect)');
  assert.equal(u32(0x3fc9c), 0xe8bd8ff0, '0x3fc9c: pop {r4..fp, pc}');
});

test('S01-V01: shipped Scene 67 F13 op21[13] -> C13 -> F17 op64 select: handoff frame runs child batch with zero paints, next frame draws first', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, spies, resetSpies } = await createProductionSliceRig();
  boot.enterScene(67);
  for (let n = 0; n < 500 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await host.rop2RepaintAfterTap();
  host.setPrevWait(null);

  // Queue Scene 67 Function 13 at its final dialogue (op43[255,25], op71[123,1,1], op76[35,0], op21[13]).
  const sc67 = boot.pack2.scenario.byScene.get(67);
  const f13Chunk = sc67.functions.chunks.find((c) => c.id === 13);
  const f13Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f13Chunk.hex, 'hex')));
  assert.equal(f13Ins[9].opcode, 43, 'f13[9] is op43[255,25]');
  assert.equal(f13Ins[12].opcode, 21, 'f13[12] is op21[13]');
  assert.equal(f13Ins[12].operands[0], 13);

  s.funcQueue.push({ id: 13, pc: 9, instructions: f13Ins });
  s.pump();
  assert.equal(s.wait, 'dialogue');
  await host.rop2RepaintAfterTap();
  host.setPrevWait('dialogue');

  // Acknowledge closing op43[255,25] so the next scheduled frame (Frame N)
  // consumes the ack and executes op71[123,1,1] + op76[35,0] + op21[13].
  let nowMs = 1000;
  assert.equal(s.requestDialogueAdvance(() => true), true);
  await host.stepFrame(nowMs); // Frame N: executes op71 + op76 + op21[13] (parks on yield, renders Frame N)
  assert.equal(s.wait, 'yield', 'Frame N parked on op21[13] yield');
  assert.equal(s.pendingEventDispatch, 13, 'Frame N latched condition chunk 13');
  assert.equal(canvas.dataset.rop2State, 'wait:yield', 'Frame N published wait:yield');

  // Reset paint spies after Frame N finished rendering.
  resetSpies();

  // Frame N+1: op21 handoff frame.
  // Native EventMgr_tickEvent runs initTemp + checkAndDoEvent(-1, 13) -> C13 -> F17 op64 (textId 59),
  // then returns 0 -> EventMgr_Render @0x3fb64 exits immediately without painting!
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'select', 'Frame N+1 already ran child F17 first batch (op64 select)');
  assert.equal(s.dialogue?.textId, 59, 'child F17 installed body textId 59');
  assert.equal(s.select?.options.length, 3, 'child F17 installed 3-option select');
  assert.equal(spies.renderRoom, 0, 'handoff frame must NOT call renderRoom (Map_drawMap skipped @0x3fb64)');
  assert.equal(spies.paintDialogue, 0, 'handoff frame must NOT call paintDialogue (drawText skipped @0x3fb64)');
  assert.equal(spies.selectPaint, 0, 'handoff frame must NOT call select.paint (drawSelect skipped @0x3fb64)');
  assert.equal(spies.acqPaint, 0, 'handoff frame must NOT call acquisition.paint');
  assert.equal(spies.ctxOps, 0, 'handoff frame must leave the previous frame picture untouched');
  assert.notEqual(canvas.dataset.rop2Select, 'open', 'select surface is not painted open on handoff frame');
  assert.equal(boot.dialogueRevealState().armed, true, 'body textbox armed at cursor 0 on handoff frame');
  assert.equal(boot.dialogueRevealState().typed, 0, 'handoff frame did not tick textbox cursor (+0x88 == 0)');
  assert.equal(s.op21HandoffFrame, true, 'Frame N+1 marked op21HandoffFrame');

  // Frame N+2: first frame that ticks and draws the child's select + body text.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false, 'op21HandoffFrame clears on Frame N+2');
  assert.equal(s.wait, 'select', 'select wait still active on Frame N+2');
  assert.equal(boot.dialogueRevealState().cursor, 2, 'Frame N+2 types the first 2 printable glyphs ("무열")');
  assert.equal(boot.dialogueRevealState().typed, 5, 'Frame N+2 advances +0x88 to 5 CP949 bytes ("}무열")');
  assert.equal(spies.renderRoom, 1, 'Frame N+2 renders the room exactly once');
  assert.equal(spies.paintDialogue, 1, 'Frame N+2 paints the select body text once');
  assert.ok(spies.selectPaint >= 1, 'Frame N+2 paints the select bars');
  assert.equal(canvas.dataset.rop2State, 'wait:select', 'Frame N+2 publishes wait:select');
  assert.equal(canvas.dataset.rop2Select, 'open', 'Frame N+2 opens the select overlay');
});

test('S01-V01: shipped Scene 2 F25 op21[14] -> C14 -> F44 op43 dialogue: handoff frame skips paint, next frame types and paints first', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, spies, resetSpies } = await createProductionSliceRig();
  boot.enterScene(2);
  for (let n = 0; n < 500 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await host.rop2RepaintAfterTap();

  const sc2 = boot.pack2.scenario.byScene.get(2);
  const f25Chunk = sc2.functions.chunks.find((c) => c.id === 25);
  const f25Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f25Chunk.hex, 'hex')));
  const op21Idx = f25Ins.findIndex((ins) => ins.opcode === 21);
  assert.ok(op21Idx >= 0 && f25Ins[op21Idx].operands[0] === 14, 'Scene 2 F25 ends with op21[14]');

  // Drive Scene 2 F25 to its timed choice, confirm option 0, and walk the 15-frame close fade + Frame 16 op21[14].
  s.funcQueue.push({ id: 25, pc: 0, instructions: f25Ins });
  s.pump();
  for (let n = 0; n < 300 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  await host.rop2RepaintAfterTap();
  host.setPrevWait('select');
  s.beginSelectConfirm(0, s.select.id);

  let nowMs = 2000;
  for (let f = 1; f <= 16; f += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }
  assert.equal(s.wait, 'yield', 'Frame 16 parked on op21[14]');
  assert.equal(s.pendingEventDispatch, 14, 'Frame 16 latched condition chunk 14');
  assert.equal(canvas.dataset.rop2State, 'wait:yield');
  resetSpies();

  // Frame N+1 (Frame 17): op21[14] handoff -> C14 -> F44 op43 dialogue.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'dialogue', 'Frame N+1 executed child F44 op43 dialogue');
  assert.equal(spies.renderRoom, 0, 'handoff frame must NOT render room');
  assert.equal(spies.paintDialogue, 0, 'handoff frame must NOT paint child dialogue');
  assert.notEqual(canvas.dataset.rop2DialogueState, 'held', 'handoff frame does not publish held dialogue yet');
  assert.equal(boot.dialogueRevealState().typed, 0, 'handoff frame armed dialogue at cursor 0');
  assert.equal(s.op21HandoffFrame, true, 'Frame N+1 marked op21HandoffFrame');

  // Frame N+2: first drawn frame of child F44 dialogue.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false);
  assert.ok(boot.dialogueRevealState().typed > 0, 'Frame N+2 typed the first glyph pair');
  assert.equal(spies.renderRoom, 1, 'Frame N+2 renders room once');
  assert.equal(spies.paintDialogue, 1, 'Frame N+2 paints child dialogue once');
  assert.equal(canvas.dataset.rop2DialogueState, 'held', 'Frame N+2 publishes held dialogue');
});
