/** S10-01 — Choice retirement preserves the live question textbox until
 *  EventMgr_initTemp / initTextBox, and paints GameMenu_drawClrMenu on the
 *  phase-8 retirement render only.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_Render @0x3fb08:
 *     0x3fbec..0x3fbf4 queries EventMgr_isTalkState @0x39570 ([em+0x7e] != -1)
 *     and branches to 0x3fde0..0x3fe00 to draw the live question BEFORE
 *     0x3fbf8..0x3fc08 queries EventMgr_isSelectPopup @0x397d8 ([em+0x16] == 6),
 *     calls EventMgr_drawSelect @0x3d8fc, and calls GameMenu_drawClrMenu @0x47304.
 *   - EventMgr_drawSelect @0x3d8fc:
 *     at 0x3d918..0x3d920 (`cmp r3, #8; bge 0x3dc60`) -> 0x3dc68 calls
 *     EventMgr_closeEvtPopup @0x39780 without drawing backdrop, timer, or rows,
 *     then returns to EventMgr_Render @0x3fc08 which still draws CLR on that
 *     retirement frame.
 *   - EventMgr_closeEvtPopup @0x39780..0x397a8:
 *     invalidates only popup fields +0x16/+0x17/+0x18; textId +0x7e stays live
 *     when an early OK revealed rather than closed the question textbox.
 *   - EventMgr_tickEvent @0x3fa04:
 *     the frame after retirement (frame 16) resumes the script token and parks
 *     on op21, still drawing the retained question (with isSelectPopup == 0,
 *     so SKIP replaces the select-menu band and CLR is omitted); frame 17 runs
 *     EventMgr_initTemp @0x3fa4c -> @0x3bcbc (retiring the old textbox),
 *     dispatches the next condition chunk, and returns 0 at 0x3fa64 so
 *     EventMgr_Render @0x3fb64 exits before painting (retaining frame 16).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { APP_SRC, extractFunction, extractSeamMethods } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function extractSelectSeamMethods(src) {
  const start = src.indexOf('// ---- select (op64/65) seam ----');
  const end = src.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select popup seam methods found in src/app.js');
  return src.slice(start, end);
}

async function createChoiceLifetimeRig() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const contentJson = readJson(path.join(ASSETS, 'content.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spies = {
    renderRoom: 0,
    paintDialogue: 0,
    lastDialoguePaint: null,
    selectPaint: 0,
    lastSelectAudit: null,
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
      const d = dims.get(src) ?? { width: 1, height: 1 };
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
    const res = realPaintDialogue(...args);
    spies.lastDialoguePaint = res;
    return res;
  };

  const fakeBankImg = { width: 24, height: 24, px: new Uint8ClampedArray(24 * 24 * 4) };
  const guiBank = Array.from({ length: 20 }, () => fakeBankImg);
  const fakeFont = {
    ready: true,
    measure: (s) => String(s ?? '').length * 10,
    drawText: () => { spies.ctxOps += 1; },
    drawGlyph: () => { spies.ctxOps += 1; },
  };
  const fakeAssets = {
    banks: { 0: guiBank, 1: guiBank, 2: guiBank, 3: guiBank, GUI: guiBank },
    font: fakeFont,
  };

  const rop2Host = {
    title: { tick() {}, paint() {}, paintMenuFrameBack() {}, status: () => ({ mounted: false }) },
    select: null,
    acquisition: null,
    gameover: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    credits: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    audio: { noteGesture() {}, handle() {} },
  };

  const rop2KeyLatch = createRoP2KeyLatch();
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2EventReturnFrame = false;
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
const token = 's10-01';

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
function rop2FoldSelectTimerWall() {}

function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSelectSeamMethods(APP_SRC)}
  ${extractSeamMethods(APP_SRC)}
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
      const res = realSelect.paint();
      spies.lastSelectAudit = res;
      return res;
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
  rop2Host.acquisition = realAcq;

  // Reach shipped first-play SCR_M_00 F24+431 (untimed tutorial choice, body 118)
  // via normal opening progression without injecting any game flags.
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  assert.equal(s.dialogue?.textId, 118);
  assert.deepEqual(s.select?.selectIds, [2, 3]);

  // Arm the freshly entered select textbox as the frame before first choice tick does.
  boot.advanceRoomTick();
  await host.rop2RepaintAfterTap();
  host.setPrevWait('select');

  const resetSpies = () => {
    spies.renderRoom = 0;
    spies.paintDialogue = 0;
    spies.lastDialoguePaint = null;
    spies.selectPaint = 0;
    spies.lastSelectAudit = null;
    spies.ctxOps = 0;
  };

  return { boot, session: s, canvas, host, rop2Host, spies, resetSpies };
}

test('S10-01: ELF pins EventMgr_Render talk->select->drawClrMenu order and closeEvtPopup preserving textId +0x7e', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_Render @0x3fbec..0x3fc08:
  assert.equal(blTarget(0x3fbec), 0x39570, '0x3fbec: bl EventMgr_isTalkState @0x39570');
  assert.equal(blTarget(0x3fbf8), 0x397d8, '0x3fbf8: bl EventMgr_isSelectPopup @0x397d8');
  assert.equal(blTarget(0x3fc04), 0x3d8fc, '0x3fc04: bl EventMgr_drawSelect @0x3d8fc');
  assert.equal(blTarget(0x3fc08), 0x47304, '0x3fc08: bl GameMenu_drawClrMenu @0x47304');

  // EventMgr_closeEvtPopup @0x39780..0x397a8 writes only +0x16/+0x17/+0x18 (mvn #0 / #0), never +0x7e.
  for (let va = 0x39780; va <= 0x397a8; va += 4) {
    const insn = u32(va);
    assert.notEqual(insn & 0x0fff, 0x007e, `closeEvtPopup @0x${va.toString(16)} must not touch textId +0x7e`);
  }
});

test('S10-01: early OK on fresh-play SCR_M_00 F24+431 draws question 118 + CLR on frame 15, question 118 without CLR on op21 frame 16, retains frame 16 on handoff frame 17, and first draws 119 on frame 18', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, rop2Host, spies, resetSpies } = await createChoiceLifetimeRig();
  const question118 = s.dialogue.rawText;
  let nowMs = 1000;

  // Type two scheduled choice frames so question 118 is mid-typing, then confirm early with OK.
  await host.stepFrame(nowMs);
  nowMs += 50;
  await host.stepFrame(nowMs);
  const mid = boot.dialogueRevealState();
  assert.ok(mid.armed && mid.cursor > 0 && mid.cursor < mid.glyphs, 'question 118 is mid-typing before early OK');

  assert.equal(rop2Host.select.handleKey('OK'), 'confirm');
  assert.equal(boot.dialogueRevealState().lastKey, 'reveal', 'early OK reveals question 118 without initTextBox');
  assert.equal(boot.dialogueRevealState().complete, true);

  // Advance close-fade frames 1..14 (phases 1,1,2,2,...,7,7).
  for (let f = 1; f <= 14; f += 1) {
    resetSpies();
    nowMs += 50;
    await host.stepFrame(nowMs);
    assert.equal(s.wait, 'select', `fade frame ${f} stays in select wait`);
  }

  // Frame 15: phase-8 retirement render.
  // Draws question 118 (under select-menu chrome) and GameMenu_drawClrMenu, without choice rows/backdrop.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, null, 'frame 15 retired the choice popup before pumping next opcode');
  assert.equal(s.select, null, 'frame 15 cleared select owner');
  assert.equal(s.dialogue?.textId, 118, 'frame 15 preserves live question 118 (+0x7e)');
  assert.equal(spies.renderRoom, 1, 'frame 15 renders the room once');
  assert.equal(spies.paintDialogue, 1, 'frame 15 paints retained question 118');
  assert.equal(spies.lastDialoguePaint?.drawn, mid.glyphs, 'frame 15 draws all glyphs of question 118');
  assert.equal(spies.lastDialoguePaint?.chrome?.owner, 'select-menu', 'frame 15 drawTextFrame still sees isSelectPopup == 1');
  assert.equal(spies.lastSelectAudit?.kind, 'rop2-select-clr', 'frame 15 paints GameMenu_drawClrMenu without choice rows/backdrop');
  assert.deepEqual(spies.lastSelectAudit?.audit?.map((d) => d.kind), ['rect', 'image'], 'frame 15 draws only the 9px CLR band and GUI[12] icon');
  assert.equal(spies.lastSelectAudit?.audit?.[1]?.child, 12, 'frame 15 draws GUI[12] CLR icon');
  assert.equal(s.selectRetiredThisFrame, true, 'frame 15 marks phase-8 retirement render');

  // Frame 16: script resumes and parks on op21; retained question 118 still draws, without CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'yield', 'frame 16 executed op21 and parked on yield');
  assert.equal(s.selectRetiredThisFrame, false, 'phase-8 retirement flag cleared after frame 15');
  assert.equal(s.dialogue?.textId, 118, 'frame 16 still preserves question 118 before op21 initTemp');
  assert.equal(s.dialogue?.rawText, question118);
  assert.equal(spies.renderRoom, 1, 'frame 16 renders the room once');
  assert.equal(spies.paintDialogue, 1, 'frame 16 paints retained question 118');
  assert.equal(spies.lastDialoguePaint?.drawn, mid.glyphs, 'frame 16 draws all glyphs of question 118');
  assert.equal(spies.lastDialoguePaint?.chrome?.owner, 'event-skip', 'frame 16 drawTextFrame sees isSelectPopup == 0 (SKIP label)');
  assert.equal(rop2Host.select.plan(), null, 'frame 16 has no CLR or select plan');
  assert.equal(spies.lastSelectAudit, null, 'frame 16 does not paint GameMenu_drawClrMenu');

  // Frame 17: op21 handoff frame runs initTemp (retiring 118) + dispatches 119, returning 0 before paint.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, true, 'frame 17 is the op21 handoff frame');
  assert.equal(s.wait, 'dialogue', 'frame 17 dispatched next condition chunk');
  assert.equal(s.dialogue?.textId, 119, 'initTemp retired 118 and installed question 119');
  assert.equal(spies.renderRoom, 0, 'frame 17 skips Map_drawMap (retaining frame 16 picture)');
  assert.equal(spies.paintDialogue, 0, 'frame 17 skips drawText (retaining frame 16 picture)');
  assert.equal(spies.ctxOps, 0, 'frame 17 performs zero canvas draws');

  // Frame 18: first frame that ticks and draws question 119.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false);
  assert.equal(s.dialogue?.textId, 119);
  assert.equal(spies.renderRoom, 1, 'frame 18 renders room once');
  assert.equal(spies.paintDialogue, 1, 'frame 18 first paints question 119');
  assert.equal(canvas.dataset.rop2DialogueText, s.dialogue.rawText);
});

test('S10-01: typed-out question closes at commit OK, so frame 15 draws CLR only and frame 16 draws neither question nor CLR', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, host, rop2Host, spies, resetSpies } = await createChoiceLifetimeRig();
  let nowMs = 1000;

  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }
  assert.equal(boot.dialogueRevealState().complete, true, 'question 118 finished typing before OK');

  assert.equal(rop2Host.select.handleKey('OK'), 'confirm');
  assert.equal(boot.dialogueRevealState().lastKey, 'close', 'typed-out commit runs initTextBox immediately');

  for (let f = 1; f <= 14; f += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }

  // Frame 15: closed textbox draws no question, but phase-8 retirement still draws CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, null);
  assert.equal(s.dialogue, null, 'already-closed textbox is not retained past retirement');
  assert.equal(spies.paintDialogue, 0, 'frame 15 skips drawText when +0x7e was closed at commit');
  assert.equal(spies.lastSelectAudit?.kind, 'rop2-select-clr', 'frame 15 still draws GameMenu_drawClrMenu');

  // Frame 16: neither question nor CLR.
  resetSpies();
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'yield');
  assert.equal(s.dialogue, null);
  assert.equal(spies.paintDialogue, 0);
  assert.equal(spies.lastSelectAudit, null);
});
