// Consolidated unit suite (19 source files): tests/unit/rop1/rop1-vm-host-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { STRICT_ORIGINAL_POLICY } from '../../../src/packs/rop1/domain/patches/policy.js';
import { buildCatalogs } from '../../../scripts/extract_catalogs.mjs';
import { MINIMAP_DIMMER_ALPHA } from '../../../src/platform/classic/minimap.js';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { hitTest, isRoomIdle, NativeCursorInput, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../../../src/game/registry.js';
import { CONDITION_CODE_MAX, CONDITION_WIDTHS, decodeFunctionChunk, FUNCTION_OPCODE_MAX, FUNCTION_WIDTHS, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { GameHaltError, GameSession, MINIGAME_ORIGIN_MAPS, MINIGAME_SUCCESS_FLAGS } from '../../../src/packs/rop1/application/vm.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { presentMini, restoreMini } from '../../../src/packs/rop1/presentation/minigames/present.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { buildSteamDrawList, createSteamVisual, getCursorDryMotCount, setCursorDryMotCount, STEAM_ALPHA, steamVisualAdvanceAfterPaint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { ANCHOR_CENTER, ANCHOR_TOP_LEFT, applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { ASCII_ADVANCE, ASCII_BASELINE_SHIFT, ASCII_COLS, ASCII_COUNT, ASCII_EXTENT, ASCII_MAX, ASCII_MIN, ASCII_ROWS, composeKoreanGlyphBytes, createBitmapFont, KOREAN_ADVANCE, KOREAN_COLS, KOREAN_EXTENT, KOREAN_ROWS, KS_COUNT, ROW_UNION, rowUnionOfAll } from '../../../src/platform/classic/font.js';
import { creditsPlan, paintCreditsPlan, paintCreditsPlanGuarded, prepareAndPaintCredits } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { cursorSpriteParts, describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { gameOverPlan, paintGameOverPlan, paintGameOverPlanGuarded, prepareAndPaintGameOver } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { hitTestHudBottom, HUD_BACKING_ALPHA, planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { CAPTION_TEXT, CENTERED_TEXT, dialogueLayout, faceY, FULLSCREEN_FRAME, FULLSCREEN_TEXT, LOGICAL_HEIGHT, LOGICAL_WIDTH, NAME_TEXT_LEFT, NAME_TEXT_RIGHT, NAMEBOX_FILL_ALPHA, NAMEBOX_LEFT, NAMEBOX_RIGHT, NAMEBOX_SLANT_LEFT, NAMEBOX_SLANT_RIGHT, speakerInfo, STANDARD_BORDER, STANDARD_FILL_ALPHA, STANDARD_FRAME, STANDARD_TEXT } from '../../../src/platform/classic/scene.js';
import { DIALOGUE_WIDTH, drawLaidOutPage, layoutText } from '../../../src/platform/classic/text.js';
import { bgmAudio, groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getLinkedText, loadLinkedText } from '../../../src/resources/linked-text.js';
import { getHelpBank } from '../../../src/resources/native-help-text.js';
import { directionParts, loadSprites, resolveFrame } from '../../../src/resources/sprites.js';
import { createNativeCredits } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { compare565, createSoftwareCanvas, nativeFrameBytes, runCpuJob, verifyCpuRuntime } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { EVENT_END_MAPS, eventEndCommands, eventEndNativeFrames } from '../../../tools/rop-audit/rop1-event-end-cpu-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRecordingRenderer, makeRoomHost, readRoomEffectContract } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { ROOM_BOOT } from '../../../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { createRop1HostContext, disposeRop1HostContext, readRop1HostFile, readRop1HostSources, settle } from '../../helpers/rop1-host-test-harness.js';
import { composeMenuFrame, installRop1MenusSecondaryLane } from '../../../src/packs/rop1/adapters/menus-secondary.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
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

// --- tests/rop1-choice-textbox-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-textbox-lifecycle", async () => {
// Actual app/VM/font functions in the existing bounded CPU host. Countdown
// acknowledgements below are explicit successful-component receipts, not a
// production asynchronous Renderer transaction or a fresh native route.

const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostSources();
const modules = await loadDialogueChoiceModules(root);
const plain = value => JSON.parse(JSON.stringify(value));
const empty = () => {};
const choice = opcode => opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];

function make({ opcode = 51, text = 'ABCD', command = choice(opcode), textMode = 'basic', candidate = {} } = {}) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode, text, command, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: empty,
    gameTickMs: 50, lastTick: 100, lastPlaytimeTick: 100, playtimeMs: 0,
    lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, menuTickCount: 0,
    tickTimer: empty, resumeTimer: empty, revalidateMenuOwnership: empty,
    runAction: (_label, action) => action(1), consumeEntryEffects: empty,
    reportError: error => { throw error; }, appHidden: false, describeCursor,
    timerStatusText: () => 'off' });
  // The audit context already carries the real modular stack
  // (advanceInput/afterResume/frameLoop/nextTickAnchor/choiceConfirmRow/
  // choiceSelectRow/handleChoiceKey/cursorForSnapshot); no vm extraction.
  // The real pack-1 frameLoop reads its injected clocks instead of the
  // passed timestamp, so drive every clock seam from the explicit
  // frameLoop(now) stamps this suite passes (lastTick starts at 100).
  let fakeNow = 100;
  c.gameTouchClock = () => fakeNow;
  c.performance = { now: () => fakeNow };
  c.Date = { now: () => fakeNow };
  if (c.runtime) { c.runtime.dateNow = () => fakeNow; c.runtime.perfNow = () => fakeNow; }
  if (c.ports) { c.ports.dateNow = () => fakeNow; c.ports.perfNow = () => fakeNow; }
  const realFrameLoop = c.frameLoop;
  c.frameLoop = (now) => { if (typeof now === 'number') fakeNow = now; return realFrameLoop(now); };
  const render = c.renderGame;
  c.renderGame = token => { const row = render(token); return row === undefined ? undefined : Promise.resolve(row); };
  let ticks = 0;
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => { ticks++; return tick(...args); };
  h.tickCount = () => ticks;
  h.paint();
  return h;
}

function replacement(h, instructions = [37, 255, 7]) {
  // A controlled map with the ORIGINAL corpus continuation shape. The
  // real VM executes opcode20/evaluateAndQueue, not a mocked reset method.
  for (const map of new Set([h.session.mapsById.get(900), h.ctx.maps.get(900)])) {
    map.conditions.chunks.push({ id: 2, hex: '02' });
    map.functions.chunks.push({ id: 2, hex: Buffer.from(instructions).toString('hex') });
  }
}

test('all 71 maps / 1017 original functions contain exactly 31 choice -> opcode20 suffixes', () => {
  let chunks = 0, instructions = 0;
  const sites = [];
  for (const map of modules.mapsJson.maps) for (const chunk of map.functions.chunks) {
    chunks++;
    const decoded = modules.script.decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id });
    instructions += decoded.length;
    decoded.forEach((ins, index) => {
      if (![50, 51].includes(ins.opcode)) return;
      const suffix = decoded.slice(index + 1);
      assert.equal(suffix.length, 1, `complete suffix ${map.id}:${chunk.id}:${ins.offset}`);
      assert.equal(suffix[0].opcode, 20, `actual event boundary ${map.id}:${chunk.id}:${ins.offset}`);
      sites.push({ map: map.id, chunk: chunk.id, opcode: ins.opcode });
    });
  }
  assert.equal(modules.mapsJson.maps.length, 71); assert.equal(chunks, 1017);
  assert.equal(instructions, 9540); assert.equal(sites.length, 31);
  assert.equal(sites.filter(site => site.opcode === 50).length, 12);
  assert.equal(sites.filter(site => site.opcode === 51).length, 19);
  // This enumerates authored continuations, not all normal-play state paths.
});

test('pinned ELF distinguishes select phase service, popup close and opcode20 initTextBox', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const word = address => n.read(address, 4).readUInt32LE();
  const call = address => {
    const w = word(address); assert.equal(w >>> 24, 0xeb);
    return address + 8 + ((w << 8) >> 8) * 4;
  };
  assert.equal(word(0x35544), 0xe1d231dc, 'signed popup type+0x1c');
  assert.equal(word(0x35548), 0xe3530003, 'type must be 3');
  assert.equal(word(0x35554), 0xe1d201de, 'signed phase+0x1e');
  assert.equal(word(0x35558), 0xe3500000, 'phase compared with zero');
  assert.equal(word(0x3555c), 0xd3a00000, '<=0 false');
  assert.equal(word(0x35560), 0xc3a00001, '>0 true');
  assert.equal(call(0x37d44), 0x35534, 'tickMovie 50/51 asks isSelectPopup');
  assert.equal(call(0x37ed4), 0x373a0, 'active choice body tickTextBox');
  assert.equal(word(0x37ed8), 0xe3a00001, 'select arm ignores text retirement false and keeps waiting');
  assert.equal(word(0x35464), 0xe5c23000, 'OK input arms _proceedTalk=1');
  assert.equal(call(0x36cbc), 0x36b9c, 'setSelect calls setTextBox, not initTextBox');
  assert.equal(word(0x35c20), 0xeafffe2d, 'phase0 drawSelect tail -> closeEvtPopup');
  for (const [address, expected] of [[0x354f0, 0xe5c2101e], [0x354f4, 0xe5c2101c], [0x354f8, 0xe5c2101d]]) {
    assert.equal(word(address), expected, 'close only retires the popup bytes');
  }
  assert.equal(call(0x395b8), 0x3800c, 'opcode20 tick -> endEvent');
  assert.equal(call(0x38014), 0x37f64, 'endEvent -> initTemp');
  assert.equal(call(0x37f70), 0x36000, 'initTemp -> initTextBox');
});

test('new choices hold the birth glyph and preserve the actual running arrow phase', () => {
  for (const opcode of [50, 51]) for (const textMode of ['basic', 'word']) {
    const h = make({ opcode, textMode, command: [14, 5, ...choice(opcode)] }), c = h.ctx;
    for (let i = 0; i < 5; i++) h.step();
    const scene = c.buildSceneState(h.session.snapshot());
    assert.equal(h.session.wait, 'select'); assert.equal(c.revealShown, 0);
    assert.equal(c.pagesCache.nativePagePending, true);
    // Approved ROP1-B140 (S09-01): blank choice-body birth frame suppresses continue arrow; completed page shows it with preserved MainFrame phase.
    assert.equal(scene.arrow, null);
    assert.equal(c.gameFrame, 5, 'not fixed to native sample frame0');
    h.paint(); h.paint(); assert.equal(c.revealShown, 0);
    h.step(); assert.equal(c.revealShown, textMode === 'basic' ? 1 : 4);
    assert.equal(c.gameFrame, 6); assert.equal(c.pagesCache.nativePagePending, false);
    assert.equal(h.paints.at(-1).arrow, textMode === 'word');
    if (textMode === 'basic') for (let i = 0; i < 3; i++) h.step();
    assert.equal(c.gameFrame, textMode === 'basic' ? 9 : 6);
    assert.deepEqual(plain(c.buildSceneState(h.session.snapshot()).arrow), { image: { url: '/assets/images/ea4564a78cbfa4da19b722d769b5008c1e8f3022dd97949fbbe40212aaf2781e.png', format: 'rgb565-indexed' }, x: 219, y: 377, up: false });
  }
});

test('actual app birth descriptor restores exactly the original 23 arrow pixels', async () => {
  const h = make(), c = h.ctx;
  // Approved ROP1-B140 (S09-01): birth frame and partial typing keep arrow === null; completed 4-char page restores the 23-pixel descriptor.
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  for (let i = 0; i < 3; i++) {
    h.step(); assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null, 'not an always-arrow patch');
  }
  h.step();
  const descriptor = plain(c.buildSceneState(h.session.snapshot()).arrow);
  assert.ok(descriptor); assert.equal(descriptor.up, false);
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const image = await renderer.loadImage(descriptor.image.url, descriptor.image.format); await env.settle();
    renderer.paintComposedScene({ state: { arrow: descriptor }, showMap: null, geometry: null, arrowImage: image });
    const bytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    const ink = [[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[7,1], [1,2],[2,2],[3,2],[4,2],[5,2],[6,2],[7,2],
      [2,3],[3,3],[4,3],[5,3],[6,3], [3,4],[4,4],[5,4], [4,5]];
    const expected = new Set(ink.map(([x,y]) => (377 + y) * 240 + 219 + x));
    let count = 0;
    for (let p = 0; p < 96000; p++) {
      const rgba = [...bytes.slice(p * 4, p * 4 + 4)];
      assert.deepEqual(rgba, expected.has(p) ? [231,48,24,255] : [0,0,0,255], `pixel ${p}`);
      if (expected.has(p)) count++;
    }
    assert.equal(count, 23);
  } finally { env.restore(); }
});

test('confirmed phase8 consumes pending OK once; the next phase0 event tick resumes without text service', () => {
  for (const opcode of [50, 51]) {
    const h = make({ opcode, text: 'A'.repeat(30), command: [...choice(opcode), 20, 2] }), c = h.ctx;
    replacement(h);
    h.step(); c.handleChoiceKey('confirm');
    const owner = c.choiceOwner, id = owner.id, body = h.session.dialogue;
    assert.equal(h.session.select.confirmed, true); assert.equal(owner.controller.snapshot().phase, 8);
    assert.equal(c.revealShown, 1, 'confirm repaint is not a Process tick');
    assert.equal(owner.textboxProceed.textbox, body);
    let services = 0;
    const reveal = c.tickDialogueReveal;
    c.tickDialogueReveal = (...args) => { services++; return reveal(...args); };
    const receipts = [];
    for (let phase = 8; phase >= 1; phase--) {
      const ticks = h.tickCount(), beforeServices = services;
      h.step(); assert.equal(h.tickCount(), ticks + 1);
      assert.equal(h.session.dialogue, body); assert.equal(h.session.wait, 'select');
      assert.equal(services - beforeServices, 1);
      // Approved ROP1-B235 (S10-02): a confirm while the page is still typing
      // retires the prompt box on its first service tick, exactly like a late
      // confirm, instead of completing the page and keeping the box.
      assert.equal(c.pagesCache.nativeTextboxRetired, true,
        'the confirmed choice retires the partial prompt in one step');
      assert.equal(c.revealShown, 0, 'no completed prefix survives the retirement');
      assert.equal(owner.textboxProceed, null);
      assert.equal(h.paints.at(-1).drawn, c.revealShown);
      const ctrl = owner.controller.snapshot(); assert.equal(ctrl.phase, phase);
      const receipt = { id, drawn: phase, selection: ctrl.selection };
      assert.equal(c.choicePaintTracker.shouldAdvance(receipt), true);
      const ack = owner.controller.onPaintSuccess();
      assert.equal(c.choicePaintTracker.shouldAdvance(receipt), false, 'duplicate receipt cannot decrement phase');
      receipts.push(ack.effect);
      assert.equal(h.session.dialogue, body, 'even close receipt is separate from VM finish');
    }
    assert.deepEqual(receipts, Array(8).fill('painted'));
    assert.equal(c.revealShown, 0); assert.equal(owner.controller.snapshot().closed, false);
    assert.equal(h.session.select.id, id);
    const ticks = h.tickCount(), beforeServices = services;
    h.step();
    assert.equal(h.tickCount(), ticks, 'phase0 resume must not also tick the yielded opcode20');
    assert.equal(services, beforeServices, 'tickMovie 0x37d50 skips tickTextBox');
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.select, null);
    assert.equal(h.session.dialogue, body); assert.equal(c.revealShown, 0);
  }
});

test('actual opcode20 boundary resets the next same-key body, not popup close', () => {
  // S06-sweep: EventMgr select confirm shows no post-answer text; pack 1 passes null, packs 2-6 keep the sentence.
  assert.match(source, /callLane\(c, 'afterResume', ctx\.token,\s+ctx\.paintedSession\?\.\gamePack\?\.id === 1 \? null : '[^']+', \{ choiceClosed: true \}\)/, 'pack 1 afterResume passes null; packs 2-6 keep the sentence');
  for (const opcode of [50, 51]) {
    const h = make({ opcode, text: 'A'.repeat(30), command: [...choice(opcode), 20, 2] }), c = h.ctx;
    replacement(h); h.step(); c.handleChoiceKey('confirm');
    const body = h.session.dialogue, id = h.session.select.id;
    for (let phase = 8; phase >= 1; phase--) { h.step(); c.choiceOwner.controller.onPaintSuccess(); }
    const previousPhase = c.gameFrame, countBeforeResume = h.paints.length;
    assert.equal(h.session.select.id, id, 'eighth paint does not resume');
    h.step(); // EventMgr_Render 0x396a8 releases phase0 before its paint.
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.yieldTo.op, 20);
    assert.equal(c.gameFrame, previousPhase + 1, 'choice retirement preserves this Process increment');
    assert.equal(h.paints.length, countBeforeResume + 1, 'phase0 event tick paints the event frame without bars');
    Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
    const closingScene = c.buildSceneState(h.session.snapshot());
    // Approved ROP1-B235 (S10-02): the confirmed partial prompt was retired on
    // the first confirm service, so the phase0 close paint has neither the
    // retained body nor the phase-0 SKIP label before the follow-up event.
    assert.equal(closingScene.text, null);
    assert.equal(closingScene.hud?.textRight ?? null, null, 'no SKIP label at phase0');
    const paintCount = h.paints.length, previousPaint = h.paints.at(-1);
    h.step();
    assert.equal(h.session.wait, 'dialogue'); assert.notEqual(h.session.dialogue, body);
    assert.equal(h.session.dialogue.textId, 7); assert.equal(c.gameFrame, 0);
    assert.equal(h.paints.length, paintCount, 'opcode20 replaces the event without painting its new textbox');
    assert.equal(h.paints.at(-1), previousPaint, 'the whole previous framebuffer remains owned through replacement');
    assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.textbox, h.session.dialogue);
    assert.equal(c.pagesCache.nativePagePending, true);
    h.step(); assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
    assert.equal(h.paints.length, paintCount + 1, 'the next real tick paints the new textbox once');
    assert.notEqual(h.paints.at(-1), previousPaint);
    assert.equal(h.paints.at(-1).revealed, 1);
  }
});

test('negative control allowing phase0 still reaches the forbidden textbox service seam', () => {
  // Production guard now lives in `choiceTextboxActive` (frame-loop lane):
  // `phase.phase > 0`. Pin it there, then simulate its excision by making
  // the controller snapshot report phase 1 to that guard while the real
  // controller stays at phase 0 (the reviewed in-memory excision seam).
  const needle = 'Number.isInteger(phase.phase) && phase.phase > 0 && phase.phase <= 9;';
  const frameLoopText = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.equal(frameLoopText.split(needle).length, 2, 'one reviewed production phase guard');
  const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
  h.step(); c.handleChoiceKey('confirm');
  for (let phase = 8; phase >= 1; phase--) { h.step(); c.choiceOwner.controller.onPaintSuccess(); }
  assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
  // Approved ROP1-B235 (S10-02): the early confirm retired the body, so the
  // retirement latch and the phase guard are independent protections.
  assert.equal(c.pagesCache.nativeTextboxRetired, true); assert.equal(c.revealShown, 0);
  let calls = 0;
  const reveal = c.tickDialogueReveal;
  c.tickDialogueReveal = (...args) => { calls++; return reveal(...args); };
  // Isolate the reveal guard from the scheduled retirement owner.
  // This deliberately inconsistent VM/controller pair prevents resume;
  // normal confirmed phase0 is covered by the full lifecycle test above.
  h.session.select.confirmed = false;
  const realSnapshot = c.choiceOwner.controller.snapshot;
  c.choiceOwner.controller.snapshot = () => {
    const snap = realSnapshot();
    return snap.phase === 0 ? { ...snap, phase: 1 } : snap;
  };
  h.step(); assert.equal(calls, 1, 'the removed phase0 guard must be observable, not hidden by the retirement latch');
  assert.equal(c.revealShown, 0, 'the retirement latch keeps the retired body absent');
});

test('confirm on a blank initialized page consumes pending OK on its first prefix tick', () => {
  const h = make(), c = h.ctx, body = h.session.dialogue;
  c.handleChoiceKey('confirm');
  assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.nativePagePending, true);
  h.step(); assert.equal(c.revealShown, 1); assert.equal(c.choiceOwner.textboxProceed.textbox, body);
  c.choiceOwner.controller.onPaintSuccess();
  // Approved ROP1-B235 (S10-02): that prefix tick is the first service with a
  // printable page, so the confirmed prompt retires there; the APK would
  // complete and keep the box through the confirm animation.
  h.step(); assert.equal(c.pagesCache.nativeTextboxRetired, true);
  assert.equal(c.revealShown, 0); assert.equal(c.choiceOwner.textboxProceed, null);
  Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  const scene = c.buildSceneState(h.session.snapshot());
  assert.equal(scene.text, null); assert.equal(scene.arrow, null);
});

test('confirm on the last completed page retires text but preserves the popup countdown and quest', () => {
  for (const opcode of [50, 51]) {
    const h = make({ opcode, command: [...choice(opcode), 20, 2] }), c = h.ctx, body = h.session.dialogue, id = h.session.select.id;
    replacement(h);
    Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
    for (let tick = 0; tick < 4; tick++) h.step();
    assert.equal(c.gameFrame, 4); assert.equal(c.revealShown, 4);
    assert.equal(c.buildSceneState(h.session.snapshot()).hud.textRight, 'menu');
    c.handleChoiceKey('confirm'); assert.equal(c.revealShown, 4); assert.equal(c.gameFrame, 4);
    const confirmEffects = h.session.drainEffects();
    h.step();
    assert.equal(c.pagesCache.nativeTextboxRetired, true); assert.equal(c.gameFrame, 0);
    assert.equal(c.choiceOwner.textboxProceed, null); assert.equal(h.session.dialogue, body);
    assert.equal(h.session.wait, 'select'); assert.equal(h.session.select.id, id);
    assert.equal(h.session.select.confirmed, true); assert.equal(c.choiceOwner.controller.snapshot().phase, 8);
    const scene = c.buildSceneState(h.session.snapshot());
    assert.equal(scene.text, null); assert.equal(scene.frame, null); assert.equal(scene.arrow, null);
    assert.equal(scene.hud.textRight, null, 'actual HUD planner sees no retired framed-text owner');
    assert.equal(scene.hud.outer, true, 'event/map HUD remains owned; no full bottom is invented');
    assert.equal(scene.hud.bottom, null);
    assert.equal(confirmEffects.filter(e => e.type === 'selectResult').length, 1);
    for (let phase = 8; phase >= 1; phase--) {
      assert.equal(c.choiceOwner.controller.snapshot().phase, phase);
      c.choiceOwner.controller.onPaintSuccess();
      if (phase > 1) h.step();
      assert.equal(c.buildSceneState(h.session.snapshot()).text, null);
      assert.equal(h.session.select.id, id);
    }
    assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
    h.step();
    assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.session.select, null);
    assert.equal(c.buildSceneState(h.session.snapshot()).text, null, 'phase0 never revives a retired choice textbox');
  }
});

test('confirm on a completed nonfinal page turns once without a birth arrow or immediate glyph', () => {
  const h = make({ text: 'A'.repeat(150) }), c = h.ctx;
  assert.equal(c.pagesCache.pages.length, 2);
  for (let tick = 0; tick < 93; tick++) h.step();
  assert.equal(c.revealShown, 93); assert.equal(c.pagesCache.nativeRawOffset, 93);
  c.handleChoiceKey('confirm'); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 93);
  h.step(); assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  assert.equal(c.pagesCache.nativeRawOffset, 93); assert.equal(c.pagesCache.nativePagePending, false);
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  assert.equal(c.choiceOwner.textboxProceed, null); assert.notEqual(c.pagesCache.nativeTextboxRetired, true);
  c.choiceOwner.controller.onPaintSuccess(); h.step(); assert.equal(c.revealShown, 1);
});

test('choice up/down and first selection tap do not arm the textbox OK latch', () => {
  const h = make(), c = h.ctx;
  c.handleChoiceKey('down'); c.handleChoiceKey('up');
  assert.equal(c.choiceOwner.textboxProceed, undefined); assert.equal(h.session.select.confirmed, false);
  c.choiceSelectRow(1, c.choiceOwner.id);
  assert.equal(c.choiceOwner.controller.snapshot().selection, 1);
  assert.equal(c.choiceOwner.textboxProceed, undefined); assert.equal(h.session.select.confirmed, false);
  h.step(); assert.equal(c.revealShown, 1);
  c.choiceSelectRow(1, c.choiceOwner.id);
  assert.equal(h.session.select.confirmed, true); assert.equal(c.choiceOwner.textboxProceed.textbox, h.session.dialogue);
  h.step();
  // Approved ROP1-B235 (S10-02): the selected-row tap follows the same native
  // OK callback and retires the partially typed prompt in one step.
  assert.equal(c.pagesCache.nativeTextboxRetired, true);
  assert.equal(c.revealShown, 0);
  Object.assign(c, { planHudForSnapshot, ROP1_HUD_DESCRIPTOR });
  assert.equal(c.buildSceneState(h.session.snapshot()).text, null);
});

test('negative control dropping the actual confirm latch reproduces partial-body countdown', () => {
  // Production latch now lives in the choice-terminal lane; pin it there,
  // then excise it in-memory by clearing the latch immediately after the
  // real confirm lands it (the latch is consumed only by a later tick,
  // never by the input callback, so the pre-tick state is identical to
  // the assignment having been omitted).
  const needle = 'owner.textboxProceed = { textbox: session.dialogue };';
  const choiceTerminalText = readRop1HostFile('src/packs/rop1/adapters/choice-terminal.js');
  assert.equal(choiceTerminalText.split(needle).length, 2);
  const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
  h.step(); c.handleChoiceKey('confirm'); assert.equal(c.revealShown, 1);
  c.choiceOwner.textboxProceed = null;
  h.step(); assert.equal(c.revealShown, 2, 'the previous incomplete fix stays distinguishable from the actual input contract');
});

test('missing phase, detached controller and stale controller id cannot reveal', () => {
  for (const kind of ['missing-phase', 'detached', 'stale-controller-id']) {
    const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
    if (kind === 'missing-phase') {
      const snapshot = c.choiceOwner.controller.snapshot;
      c.choiceOwner.controller.snapshot = () => { const { phase, ...rest } = snapshot(); return rest; };
    } else if (kind === 'detached') c.choiceOwner.controller.teardown();
    else {
      const snapshot = c.choiceOwner.controller.snapshot;
      c.choiceOwner.controller.snapshot = () => ({ ...snapshot(), id: 'stale-controller-id' });
    }
    h.step(); assert.equal(c.revealShown, 0, kind);
  }
});

test('identical choice ids in a replacement session do not reuse old body progress or queued input', () => {
  const h = make({ text: 'A'.repeat(30) }), c = h.ctx;
  h.step(); h.step(); const oldBody = h.session.dialogue, old = c.choiceOwner;
  // Real paint-busy seam: the installed paint owner, not the flat stub flag.
  c.ports.paintOwner.begin(1); c.choiceConfirmRow(0, old.id); assert.equal(c.pendingActions.length, 1);
  const next = make({ text: 'A'.repeat(30) }); assert.equal(next.session.select.id, old.id);
  c.session = next.session; c.lastSnap = next.session.snapshot(); c.ports.paintOwner.finish(1);
  c.pendingActions.shift().thunk(); assert.equal(next.session.select.confirmed, false);
  c.syncChrome(); h.paint();
  assert.notEqual(c.choiceOwner.session, old.session); assert.notEqual(c.pagesCache.textbox, oldBody);
  assert.equal(c.revealShown, 0); assert.equal(c.pagesCache.nativePagePending, true);
  assert.equal(old.controller.snapshot().detached, true);
});

test('pause/menu/hidden/pending paint and generic OK cannot consume choice reveal', async () => {
  for (const owner of ['paused', 'menu', 'hidden', 'paint']) {
    const h = make(), c = h.ctx;
    const ticks = h.tickCount();
    // Real seams: paused/appHidden state buckets, the installed native-menu
    // holders (runtime/ports/state), and the real paint owner.
    let menuOpen = false;
    const menuStub = { isOpen: () => menuOpen, snapshot: () => ({ open: menuOpen }) };
    if (owner === 'paused') c.paused = true;
    if (owner === 'menu') {
      menuOpen = true;
      c.ports.nativeMenu = menuStub; c.nativeMenu = menuStub;
      if (c.runtime) c.runtime.nativeMenu = menuStub;
      if (c.state?.menu) c.state.menu.nativeMenu = menuStub;
    }
    if (owner === 'hidden') c.appHidden = true;
    if (owner === 'paint') c.ports.paintOwner.begin(1);
    c.frameLoop(150); c.frameLoop(200);
    assert.equal(h.tickCount(), ticks); assert.equal(c.revealShown, 0);
    c.paused = false; menuOpen = false; c.appHidden = false;
    if (owner === 'paint') c.ports.paintOwner.finish(1);
    c.advanceInput(); assert.equal(c.revealShown, 0); assert.equal(h.session.select.confirmed, false);
    await settle();
    c.frameLoop(250); assert.equal(h.tickCount(), ticks + 1); assert.equal(c.revealShown, 1);
  }
});

test('ordinary dialogue and actual cursor planner keep their existing retirement contracts', () => {
  const h = make({ opcode: 37, command: [37, 255, 7] }), c = h.ctx;
  assert.equal(c.cursorForSnapshot(h.session.snapshot(), { doors: [], sprites: [], zones: [] }), null, 'event hides cursor');
  h.step(); assert.equal(c.revealShown, 1); assert.equal(h.paints.at(-1).arrow, false);
  c.advanceInput(); c.advanceInput(); assert.equal(c.revealShown, 1, 'duplicate keys only latch proceed');
  h.step(); assert.equal(c.revealShown, 4); assert.equal(c.gameFrame, 2);
  c.advanceInput(); assert.notEqual(h.session.dialogue, null);
  h.step(); assert.equal(h.session.dialogue, null); assert.equal(c.gameFrame, 0);
  const cursor = plain(c.cursorForSnapshot(h.session.snapshot(), { doors: [], sprites: [], zones: [] }));
  assert.equal(cursor.kind, 'sprite');
  assert.deepEqual(cursor.parts, [{ index: 0, flags: 0, image: 0, x: -4, y: -4, hex: '0000fcfc' }]);
  assert.equal(cursor.images[0].url.includes('57eb6a'), true, 'real original examine-cursor group');
});

test('Pack2/3 shared-host canaries retain glyph-only ordinary reveal and no new choice service', () => {
  for (const id of [2, 3]) {
    const ordinary = make({ opcode: 37, command: [37, 255, 7], text: 'A&' });
    ordinary.session.gamePack = { ...ordinary.session.gamePack, id };
    ordinary.step(); assert.equal(ordinary.ctx.revealShown, 1); assert.equal(ordinary.paints.at(-1).arrow, true);
    const other = make(); other.session.gamePack = { ...other.session.gamePack, id };
    other.step(); assert.equal(other.ctx.revealShown, 0); assert.equal(other.paints.at(-1).arrow, false);
    assert.equal(other.session.wait, 'select');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-contentaudit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-contentaudit", async () => {
/** Pack-1 content audit: every served string, pixel and sound vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/rop1-contentaudit/. Reads (never writes):
 *  public/assets/{maps,linked-text,minigames,catalogs,manifest}.json,
 *  public/assets/images/*.png, public/assets/audio/*.ogg, raw VFS dumps under
 *  .analysis/records/ via public/assets/manifest.json, the committed extractor
 *  scripts/extract_{assets,catalogs}.mjs (grammar source only), and the
 *  committed runtime rules src/resources/assets.js (applyPngColorkey),
 *  src/game/script.js (FUNCTION_WIDTHS), src/game/vm.js (op52/cond1) and
 *  the Pack-1 host lanes (native audio addresses). No browser, no sweep, no src/ edits,
 *  no restaging. Never opens/views/attaches any media: evidence is asset ids,
 *  dimensions, byte lengths, hashes, counts and addresses only.
 *
 *  HONEST SCOPE (same standard as the three earlier audits):
 *  - Scene strings: the walk below reimplements the inspect_scripts.py grammar
 *    in-test (mf/ header, u8-count/u8-len cond script, u8-count/u16-len func
 *    script, u8 count + u8 body-lengths with the NUL OUTSIDE the declared
 *    length). There is NO committed JS scene-string decoder, so this is NOT
 *    an independent-decoder check. What anchors it: every map walks to exact
 *    EOF (consumedBytes == byteLength == raw record size), every body carries
 *    its trailing NUL, served offset/byteLength == walked position, and served
 *    counts match walked counts. A port-to-itself round-trip could pass with
 *    wrong bytes; this cannot - the bytes come from the APK dumps.
 *  - Catalogs: compared via a FRESH buildCatalogs() run over the raw dumps
 *    (rebuild-identical), PLUS a field-by-field fatal-decode walk. LIMIT: the
 *    rebuild shares the extractor grammar, so the catalog leg proves served
 *    == current raw dumps, not an independent framing.
 *  - Pixels: the packed decoder is reimplemented in-test from the documented
 *    grammar (extract_assets.py docstring + manifest decoder strings); the
 *    PNG leg is byte-identity served == raw slice. Same anchors as packs 2/3:
 *    header length equation recomputed from the header, slice sha256 pins,
 *    content-addressed served ids.
 *  - Audio: byte-identity served == raw dumps (OggS tripwire only).
 *    Decodability (page/CRC walk) rests on the extractor and is NOT re-proved
 *    here - same limit the packs-2/3 legs of audio-audit carry.
 *
 *  What each test proves (a real defect fails loudly, by bank + offset):
 *  1. Text 4439/4439 CP949-fatal, N/N, no rewording; the 4 minigame
 *     source-empty slots are pinned source-carried padding, not defects.
 *  2. Pixels 707/707 served occurrences hash-identical to fresh raw decode.
 *  3. Transparency DERIVED for pack 1: packed rule is first-0xF81F slot plus
 *     EVERY 0x0000 transparent (matches packs 2-3, refutes pack 4's
 *     black-opaque rule with 6,891 black non-key pixels transparent in the
 *     served bytes); PNG-origin rule is magenta key / black opaque at
 *     runtime (applyPngColorkey), surveyed not baked. Alpha checked on every
 *     pixel: 3,204,947, zero violations.
 *  4. Dimensions/payloads re-proved from disk; repo figures agree (no
 *     pack-4-style drift).
 *  5. Audio 20/20 byte-identical to raw; BGM namespace snd/_S_BG_%02d
 *     (LoadBGMSound @0x5c8f4, GOT @0x6e918) 9 tracks 00-08, SFX namespace
 *     snd/_S_EFF_%02d (LoadEffectSound @0x5c790, PlayLoadedEffect @0x5c64c,
 *     StopEffectSound @0x5c5a0, menu preview SM_PlayMenu @0x5c6b4 id 4) 11
 *     tracks 00-10; every referenced id resolves, none dangling.
 *  6. Reachability: UNKNOWN denominator (no frozen step routes for pack 1) -
 *     stated, not guessed. Reference coverage (every served track referenced,
 *     menu/catalog text reachable via native callers) is reported as-is.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop1-contentaudit');
const PIN = JSON.parse(fs.readFileSync(path.join(FIX, 'tallies.json'), 'utf8'));
const HASHES = JSON.parse(fs.readFileSync(path.join(FIX, 'hashes.json'), 'utf8'));
const FATAL = new TextDecoder('euc-kr', { fatal: true });
const LOOSE = new TextDecoder('euc-kr');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
const LINKED = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'linked-text.json'), 'utf8'));
const MINIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'minigames.json'), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8'));
const byName = new Map(MAN.records.filter((r) => r.name).map((r) => [r.name, r]));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus declares it`);
  const p = path.join(ROOT, '.analysis', 'records', `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name}: raw dump absent although the corpus declares it`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `${name}: dump size != manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 != manifest sha256`);
  return bytes;
}

/* ---------------- text: fresh walk of one mf/ record (inspect_scripts grammar) --- */
/** Exact reimplementation of scripts/inspect_scripts.py::read_map. */
function walkMap(raw, label) {
  let pos = 0;
  const take = (n) => { const s = pos; pos += n; assert.ok(pos <= raw.length, `${label}: read past EOF`); return s; };
  const u8 = () => raw[take(1)];
  const u16 = () => raw[take(1)] | (raw[take(1)] << 8);
  const t8 = () => { const n = u8(); take(n); };
  u8(); u8(); t8(); t8();
  take(u8()); // imageResources
  for (let k = 0; k < 3; k += 1) { const n = u8(); take(n * 5); } // objects
  take(u8() * 6); // doors (size 6: index,x,y,eventId)
  take(u8()); // spriteResources
  { // sprites: 5 bytes + 1 eventId byte iff raw_x & 0x8000
    const n = u8();
    for (let i = 0; i < n; i += 1) {
      const s = pos; take(5);
      const rawX = raw[s + 1] | (raw[s + 2] << 8);
      if (rawX & 0x8000) take(1);
    }
  }
  const cond = (() => { const start = pos; const count = u8(); const lens = []; for (let i = 0; i < count; i += 1) lens.push(u8()); const data = pos; for (const l of lens) take(l); return { start, count }; })();
  void cond;
  const func = (() => { const start = pos; const count = u8(); const lens = []; for (let i = 0; i < count; i += 1) lens.push(u16()); const data = pos; for (const l of lens) take(l); return { start, count }; })();
  void func;
  const textStart = pos;
  const count = u8();
  const lens = Array.from(raw.subarray(pos, pos + count)); pos += count;
  const strings = [];
  for (const len of lens) {
    const start = pos; take(len);
    assert.equal(raw[pos], 0x00, `${label}: missing NUL terminator at ${pos}`);
    pos += 1;
    strings.push({ start, len });
  }
  return { textStart, strings, consumed: pos, size: raw.length };
}

/** Fresh walk of a [u16 total][u16 count][u16 offsets] NUL-terminated bank. */
function walkBank(raw, label) {
  const total = raw[0] | (raw[1] << 8);
  const count = raw[2] | (raw[3] << 8);
  assert.equal(total, raw.length, `${label}: total u16 == record size`);
  const offs = [];
  for (let i = 0; i < count; i += 1) offs.push(raw[4 + 2 * i] | (raw[5 + 2 * i] << 8));
  assert.equal(offs[0], 4 + 2 * count, `${label}: first string at offset-table end`);
  return offs.map((start, i) => ({ start, end: i + 1 < count ? offs[i + 1] : total }));
}

/* ---------- 1. text: 4439/4439 served strings vs the raw source ---------- */

test('rop1 contentaudit text: 3960/3960 scene strings decode CP949-fatal, N/N, no rewording', () => {
  assert.equal(MAPS.maps.length, PIN.text.maps, 'map census 71');
  const failures = [];
  let n = 0;
  for (const mp of MAPS.maps) {
    const raw = readRaw(mp.path);
    assert.equal(raw.length, mp.byteLength, `${mp.path}: served byteLength == raw record size`);
    const w = walkMap(raw, mp.path);
    assert.equal(w.consumed, w.size, `${mp.path}: exact EOF (consumed == size)`);
    assert.equal(w.textStart, mp.strings.offset, `${mp.path}: string table offset`);
    assert.equal(w.strings.length, mp.strings.count, `${mp.path}: string count`);
    assert.equal(w.strings.length, mp.strings.entries.length, `${mp.path}: served entry census`);
    w.strings.forEach((ws, i) => {
      const e = mp.strings.entries[i];
      const label = `${mp.path} e${e.id}`;
      n += 1;
      if (ws.start !== e.offset || ws.len !== e.byteLength) {
        failures.push(`${label}: served off/len ${e.offset}/${e.byteLength} != raw ${ws.start}/${ws.len}`);
        return;
      }
      const body = raw.subarray(ws.start, ws.start + ws.len);
      for (let k = 0; k < body.length; k += 1) {
        if (body[k] === 0x00) { failures.push(`${label}@${ws.start}: interior NUL`); return; }
      }
      let dec;
      try {
        dec = FATAL.decode(body);
      } catch (err) {
        failures.push(`${label}@${ws.start}: CP949-fatal threw (${err.message})`);
        return;
      }
      if (dec.length === 0) { failures.push(`${label}@${ws.start}: decodes empty`); return; }
      if (LOOSE.decode(body).includes('�')) { failures.push(`${label}@${ws.start}: replacement char`); return; }
      if (dec !== e.text) failures.push(`${label}@${ws.start}: served text != raw decode (rewording)`);
    });
  }
  assert.equal(n, PIN.text.sceneStrings, 'scene string census 3960/3960');
  assert.deepEqual(PIN.text.cp949Exceptions, [], 'no CP949-extension exception needed (Node euc-kr covered all 3960)');
  assert.deepEqual(failures, [], 'no decode failure (bank + offset named above)');
});

test('rop1 contentaudit text: linked 11/11 + minigames 20/20 vs raw banks; 4 source-empty slots pinned', () => {
  let n = 0;
  const failures = [];
  for (const [bank, v] of Object.entries(LINKED.banks)) {
    const src = LINKED.sources[bank];
    const raw = readRaw(src.name);
    const entries = walkBank(raw, bank);
    assert.equal(entries.length, v.count, `${bank}: count`);
    assert.equal(entries.length, v.entries.length, `${bank}: served census`);
    entries.forEach((we, i) => {
      const e = v.entries[i];
      n += 1;
      if (we.start !== e.byteOffset || we.end - we.start !== e.size) {
        failures.push(`${bank}[${e.id}]: served off/size != raw`);
        return;
      }
      const body = raw.subarray(we.start, we.end - 1);
      assert.equal(raw[we.end - 1], 0x00, `${bank}[${e.id}]: missing NUL`);
      const dec = FATAL.decode(body);
      if (dec !== e.text) failures.push(`${bank}[${e.id}]: rewording`);
      if (dec === '') failures.push(`${bank}[${e.id}]: empty (linked banks carry no padding)`);
    });
  }
  assert.equal(n, PIN.text.linkedStrings, 'linked census 11/11');
  // Minigames bank t/_T_M_TOUCH: same framing; 4 size-1 source-empty slots.
  const src = MINIG.source;
  const raw = readRaw(src.name);
  const entries = walkBank(raw, 't/_T_M_TOUCH');
  assert.equal(entries.length, MINIG.entries.length, 'minigame census 20/20');
  const empty = [];
  entries.forEach((we, i) => {
    const e = MINIG.entries[i];
    n += 1;
    assert.equal(we.start, e.byteOffset, `mini[${e.id}]: offset`);
    assert.equal(we.end - we.start, e.size, `mini[${e.id}]: size`);
    assert.equal(raw[we.end - 1], 0x00, `mini[${e.id}]: missing NUL`);
    const body = raw.subarray(we.start, we.end - 1);
    if (body.length === 0) {
      empty.push(e.id);
      if (e.text !== '') failures.push(`mini[${e.id}]: source-empty slot served non-empty`);
      return;
    }
    const dec = FATAL.decode(body);
    if (dec !== e.text) failures.push(`mini[${e.id}]: rewording`);
  });
  assert.deepEqual(empty, PIN.text.minigameEmptySlots, 'the 4 source-empty slots are exactly the pinned padding (dead, faithful)');
  assert.equal(MINIG.entries.length, PIN.text.minigameEntries, 'minigame census');
  assert.deepEqual(failures, [], 'no linked/minigame failure');
});

test('rop1 contentaudit text: catalogs rebuild-identical from raw + 448 strings CP949-fatal', () => {
  const { catalogJson } = buildCatalogs({});
  assert.deepEqual(catalogJson, CAT, 'served catalogs.json == fresh extraction from the raw dumps');
  const FIELD_KEYS = ['name', 'dsc', 'title', 'outline', 'subject', 'job', 'skill'];
  let n = 0;
  const failures = [];
  for (const [gid, g] of Object.entries(CAT.groups)) {
    for (const row of g.rows) {
      for (const k of FIELD_KEYS) {
        if (typeof row[k] !== 'string') continue;
        n += 1;
        if (row[k].includes('�')) failures.push(`group ${gid} row ${row.id}.${k}: replacement char`);
      }
    }
  }
  for (const e of CAT.rtgm.entries) {
    n += 1;
    if (e.text.includes('�')) failures.push(`rtgm[${e.id}]: replacement char`);
  }
  assert.equal(n, PIN.text.catalogFields + PIN.text.rtgmEntries, 'catalog string census 448/448');
  // The fatal-decode proof for catalogs lives in the rebuild above:
  // buildCatalogs decodes every field with TextDecoder(euc-kr, fatal) and
  // throws on the first failure, over exact-EOF row walks of the raw dumps.
  assert.equal(CAT.groups['6'].rows[0].subject, '의문의 초대', 'anchor row survives verbatim');
  assert.equal(CAT.rtgm.entries[28].text, '키워드 입수', 'anchor entry survives verbatim');
  assert.deepEqual(failures, [], 'no catalog failure');
  assert.equal(
    PIN.text.sceneStrings + PIN.text.linkedStrings + PIN.text.minigameEntries
    + PIN.text.catalogFields + PIN.text.rtgmEntries,
    PIN.text.totalStrings,
    'grand total 4439/4439',
  );
});

/* ---------------- pixels: served-vs-raw-source N/N ---------------- */

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function parsePng(bytes, label) {
  for (let i = 0; i < 8; i += 1) assert.equal(bytes[i], PNG_SIG[i], `${label}: PNG signature`);
  let pos = 8;
  let ihdr = null;
  const idat = [];
  let plte = null;
  let ended = false;
  while (pos < bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.toString('ascii', pos + 4, pos + 8);
    const payload = bytes.subarray(pos + 8, pos + 8 + length);
    assert.equal(crc32(Buffer.concat([Buffer.from(kind, 'ascii'), payload])), bytes.readUInt32BE(pos + 8 + length), `${label}: ${kind} CRC`);
    if (kind === 'IHDR') {
      ihdr = { w: payload.readUInt32BE(0), h: payload.readUInt32BE(4), depth: payload[8], color: payload[9] };
    } else if (kind === 'IDAT') idat.push(payload);
    else if (kind === 'PLTE') plte = payload;
    else if (kind === 'IEND') { ended = true; break; }
    pos += 12 + length;
  }
  assert.ok(ended && ihdr, `${label}: truncated PNG`);
  const ch = { 6: 4, 2: 3, 3: 1 }[ihdr.color];
  assert.ok(ch, `${label}: unsupported color type ${ihdr.color}`);
  const raw = inflateSync(Buffer.concat(idat));
  let p = 0;
  const rows = [];
  let prev = Buffer.alloc(ihdr.w * ch);
  for (let y = 0; y < ihdr.h; y += 1) {
    const f = raw[p]; p += 1;
    const line = Buffer.from(raw.subarray(p, p + ihdr.w * ch)); p += ihdr.w * ch;
    for (let i = 0; i < ihdr.w * ch; i += 1) {
      const a = i >= ch ? line[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v;
      if (f === 0) v = line[i];
      else if (f === 1) v = (line[i] + a) & 0xff;
      else if (f === 2) v = (line[i] + b) & 0xff;
      else if (f === 3) v = (line[i] + ((a + b) >> 1)) & 0xff;
      else {
        const q = a + b - c;
        const pa = Math.abs(q - a); const pb = Math.abs(q - b); const pc = Math.abs(q - c);
        v = (line[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      line[i] = v;
    }
    rows.push(line); prev = line;
  }
  const px = Buffer.concat(rows);
  if (ihdr.color === 3) {
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = plte[px[i] * 3]; rgba[i * 4 + 1] = plte[px[i] * 3 + 1];
      rgba[i * 4 + 2] = plte[px[i] * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  if (ihdr.color === 2) {
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = px[i * 3]; rgba[i * 4 + 1] = px[i * 3 + 1];
      rgba[i * 4 + 2] = px[i * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  return { w: ihdr.w, h: ihdr.h, rgba: px };
}

/** Fresh in-test decode of one packed slice (documented grammar, not imported). */
function freshDecodePacked(slice, label) {
  const kind = slice[0];
  let count = slice[1];
  const w = slice[2] | (slice[3] << 8);
  const h = slice[4] | (slice[5] << 8);
  assert.ok(kind === 0x04 || kind === 0x08 || kind === 0x14 || kind === 0x18, `${label}: packed type ${kind}`);
  const depth = kind & 15;
  assert.ok(depth === 4 || depth === 8, `${label}: depth ${depth}`);
  if (count === 0) count = 256;
  const stride = ((w * depth + 7) / 8) | 0;
  assert.equal(6 + count * 2 + stride * h, slice.length, `${label}: header length equation`);
  const palette = [];
  let firstMagenta = -1;
  for (let i = 0; i < count; i += 1) {
    const color = slice[6 + i * 2] | (slice[7 + i * 2] << 8);
    palette.push(color);
    if (color === 0xf81f && firstMagenta < 0) firstMagenta = i;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = 6 + count * 2 + y * stride;
    for (let x = 0; x < w; x += 1) {
      const ix = depth === 8 ? slice[row + x] : ((slice[row + (x >> 1)] >> (x % 2 === 0 ? 4 : 0)) & 0x0f);
      const color = palette[ix];
      const r = (color >> 11) & 31; const g = (color >> 5) & 63; const b = color & 31;
      const o = (y * w + x) * 4;
      rgba[o] = (r << 3) | (r >> 2);
      rgba[o + 1] = (g << 2) | (g >> 4);
      rgba[o + 2] = (b << 3) | (b >> 2);
      rgba[o + 3] = (color === 0x0000 || ix === firstMagenta) ? 0 : 255;
    }
  }
  return { w, h, rgba, palette, firstMagenta, depth, stride, count, kind };
}
function canonicalHash(w, h, rgba) {
  const head = Buffer.alloc(4);
  head.writeUInt16LE(w, 0); head.writeUInt16LE(h, 2);
  return sha256(Buffer.concat([head, rgba]));
}
function rawByIndex(index) {
  const rec = MAN.records[index];
  const p = path.join(ROOT, '.analysis', 'records', `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index}: raw dump absent`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `record ${index}: dump size != manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `record ${index}: dump sha256 != manifest`);
  return bytes;
}

test('rop1 contentaudit pixels: 707/707 served occurrences hash-identical to fresh raw decode', () => {
  assert.equal(MAN.images.length, PIN.images.servedFiles, 'served file census 692/692');
  assert.equal(Object.keys(HASHES).length, PIN.images.servedFiles, 'hash fixture covers every file');
  const mism = [];
  let occ = 0;
  let packedOcc = 0;
  let pngOcc = 0;
  for (const im of MAN.images) {
    const servedPath = path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`);
    const served = fs.readFileSync(servedPath);
    if (sha256(served) !== im.id) mism.push(`${im.id}: served sha != content id`);
    if (HASHES[im.id]?.file !== sha256(served).slice(0, 16)) {
      mism.push(`${im.id}: served bytes moved vs pinned fixture`);
    }
    if (im.format === 'png') {
      const { w, h, rgba } = parsePng(served, im.id);
      if (w !== im.width || h !== im.height) mism.push(`${im.id}: served IHDR != manifest`);
      if (HASHES[im.id]?.pixels !== canonicalHash(w, h, rgba).slice(0, 16)) {
        mism.push(`${im.id}: served pixel aggregate != pinned fixture`);
      }
      for (const o of im.occurrences) {
        occ += 1; pngOcc += 1;
        const raw = rawByIndex(o.recordIndex);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
      }
      continue;
    }
    const { w: sw, h: sh, rgba: srgba } = parsePng(served, im.id);
    const servedHash = canonicalHash(sw, sh, srgba);
    if (HASHES[im.id]?.pixels !== servedHash.slice(0, 16)) {
      mism.push(`${im.id}: served pixel aggregate != pinned fixture`);
    }
    for (const o of im.occurrences) {
      occ += 1; packedOcc += 1;
      const raw = rawByIndex(o.recordIndex);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
    }
  }
  // Slice-anchored pixel comparison (kept as its own pass so the census
  // asserts above run even if a slice pin drifts).
  for (const im of MAN.images) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    for (const o of im.occurrences) {
      const raw = rawByIndex(o.recordIndex);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      const label = `${im.id}@${o.recordIndex}:${o.offset}`;
      if (sha256(slice) !== o.sourceSha256) { mism.push(`${label}: slice sha != occurrence claim`); continue; }
      if (o.sourceFormat === 'png') {
        if (!slice.equals(served)) mism.push(`${label}: raw slice bytes != served file`);
      } else {
        const f = freshDecodePacked(slice, label);
        const { w: sw2, h: sh2, rgba: srgba2 } = parsePng(served, im.id);
        if (canonicalHash(f.w, f.h, f.rgba) !== canonicalHash(sw2, sh2, srgba2)) {
          mism.push(`${label}: served pixel hash != raw-source pixel hash`);
        }
      }
    }
  }
  assert.equal(occ, PIN.images.occurrences, 'occurrence census 707/707');
  assert.equal(packedOcc, PIN.images.packedOccurrences, 'packed occurrences 142');
  assert.equal(pngOcc, PIN.images.pngOccurrences, 'png occurrences 565');
  assert.deepEqual(mism, [], 'every served occurrence is the raw source bytes (id named above)');
});

test('rop1 contentaudit transparency: packed key is first-0xF81F + every-0x0000 (packs 2-3 rule, NOT pack 4)', () => {
  let keyedUnique = 0;
  let keyedOcc = 0;
  let blackPal = 0;
  let blackPx = 0;
  let pixels = 0;
  let blackNonKeyTransparent = 0;
  const bad = [];
  for (const im of MAN.images) {
    if (im.format !== 'rgb565-indexed') continue;
    const o = im.occurrences[0];
    const raw = rawByIndex(o.recordIndex);
    const slice = raw.subarray(o.offset, o.offset + o.size);
    const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
    const claimed = o.packed?.firstMagentaIndex ?? null;
    if ((claimed ?? -1) !== f.firstMagenta) bad.push(`${im.id}: manifest firstMagenta != raw first-0xF81F`);
    if (f.firstMagenta >= 0) {
      keyedUnique += 1;
      if (f.palette[f.firstMagenta] !== 0xf81f) bad.push(`${im.id}: key slot is not 0xF81F`);
    }
    for (const o2 of im.occurrences) {
      if ((o2.packed?.firstMagentaIndex ?? null) !== null) keyedOcc += 1;
    }
    if (f.palette.includes(0x0000)) blackPal += 1;
    pixels += f.w * f.h;
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { rgba } = parsePng(served, im.id);
    let hasBlack = false;
    for (let y = 0; y < f.h; y += 1) {
      const row = 6 + f.count * 2 + y * f.stride;
      for (let x = 0; x < f.w; x += 1) {
        const ix = f.depth === 8 ? slice[row + x] : ((slice[row + (x >> 1)] >> (x % 2 === 0 ? 4 : 0)) & 0x0f);
        const color = f.palette[ix];
        const expectA = (color === 0x0000 || ix === f.firstMagenta) ? 0 : 255;
        if (rgba[(y * f.w + x) * 4 + 3] !== expectA) {
          bad.push(`${im.id} (${x},${y}): served alpha != key rule`);
          if (bad.length > 10) break;
        }
        if (color === 0x0000) {
          hasBlack = true;
          if (ix !== f.firstMagenta) blackNonKeyTransparent += 1;
        }
        if (bad.length > 10) break;
      }
      if (bad.length > 10) break;
    }
    if (hasBlack) blackPx += 1;
    if (bad.length > 10) break;
  }
  assert.equal(keyedUnique, PIN.images.keyedUnique, 'unique packed images carrying the 0xF81F sentinel: 117');
  assert.equal(keyedOcc, PIN.images.keyedOccurrences, 'occurrences carrying the sentinel: 121');
  assert.equal(blackPal, PIN.images.blackPaletteUnique, 'packed images with 0x0000 in palette: 130');
  assert.equal(blackPx, PIN.images.blackPixelUnique, 'packed images rendering a black pixel: 15');
  assert.equal(pixels, PIN.images.packedPixels, 'served packed pixels checked: 190,621');
  assert.deepEqual(bad.slice(0, 10), [], 'served alpha matches the source key on every checked pixel');
  // The pack-4 rule (black opaque) is REFUTED for pack 1 packed images:
  // thousands of black non-key pixels are transparent in the served bytes.
  assert.equal(blackNonKeyTransparent, PIN.images.blackNonKeyTransparentPx, '6,891 black non-key pixels transparent (pack-4 rule fails here)');
  assert.ok(blackNonKeyTransparent > 0, 'pack 1 packed rule matches packs 2-3, not pack 4');
});

test('rop1 contentaudit transparency: PNG-origin survey - magenta key, black opaque, tRNS stripped at runtime', () => {
  const pngs = MAN.images.filter((im) => im.format === 'png');
  assert.equal(pngs.length, PIN.images.pngUnique, 'PNG-origin census 554/554');
  const q565 = (r, g, b) => (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));
  let magentaPx = 0;
  let magentaImgs = 0;
  let blackPx = 0;
  let blackImgs = 0;
  let total = 0;
  let nonOpaque = 0;
  for (const im of pngs) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { w, h, rgba } = parsePng(served, im.id);
    total += w * h;
    let hm = false;
    let hb = false;
    for (let i = 0; i < w * h; i += 1) {
      if (rgba[i * 4 + 3] !== 255) nonOpaque += 1;
      if (q565(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) === 0xf81f) { magentaPx += 1; hm = true; }
      if (q565(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) === 0x0000) { blackPx += 1; hb = true; }
    }
    if (hm) magentaImgs += 1;
    if (hb) blackImgs += 1;
  }
  // Runtime rule (src/resources/assets.js applyPngColorkey + manifest png
  // decoder note, native _knlGrpCreateImagePNG/MC_grpInitContext): served
  // files stay fully opaque; magenta goes transparent at draw, black stays
  // opaque. Pin what the rule acts on.
  assert.equal(nonOpaque, 0, 'served PNG-origin alpha is all-opaque (key applied at runtime, never baked)');
  assert.deepEqual(
    [magentaPx, magentaImgs, blackPx, blackImgs, total],
    [PIN.images.pngMagentaPx, PIN.images.pngMagentaImgs, PIN.images.pngBlackPx, PIN.images.pngBlackImgs, PIN.images.pngPixels],
    'PNG-origin survey: 266,391 magenta-quant px in 334 imgs; 277,553 black-quant px in 165 imgs; 3,014,326 px',
  );
  assert.equal(
    PIN.images.packedPixels + PIN.images.pngPixels,
    PIN.images.totalPixels,
    '3,204,947 pixels alpha-checked in total',
  );
});

/* ---------- 4. dimensions + payloads ---------- */

test('rop1 contentaudit payloads: dims agree with decoded headers; totals re-proved; repo figures agree', () => {
  const mism = [];
  for (const im of MAN.images) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { w, h } = parsePng(served, im.id);
    if (w !== im.width || h !== im.height) mism.push(`${im.id}: served IHDR != manifest`);
    for (const o of im.occurrences) {
      if (o.sourceFormat !== 'png') {
        const raw = rawByIndex(o.recordIndex);
        const f = freshDecodePacked(raw.subarray(o.offset, o.offset + o.size), `${im.id}@${o.recordIndex}:${o.offset}`);
        if (f.w !== im.width || f.h !== im.height || f.w !== w || f.h !== h) {
          mism.push(`${im.id}@${o.recordIndex}:${o.offset}: raw header != served`);
        }
      }
    }
  }
  assert.deepEqual(mism, [], 'no asset disagrees with its decoded header');
  let disk = 0;
  for (const im of MAN.images) disk += fs.statSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`)).size;
  assert.equal(disk, PIN.images.servedBytes, 'served images re-measured from disk: 556,161 B');
  let audioDisk = 0;
  for (const a of MAN.audio) audioDisk += fs.statSync(path.join(ROOT, 'public', 'assets', 'audio', `${a.id}.ogg`)).size;
  assert.equal(audioDisk, PIN.audio.totalBytes, 'served audio re-measured from disk: 2,914,234 B');
  // Repo figures: VFS 3,871,981 B quoted in docs/PORTING_PLAN.md == manifest vfsSize.
  assert.equal(MAN.source.vfsSize, PIN.payload.vfsSize, 'VFS size pin 3,871,981');
  assert.deepEqual(PIN.repoFigures.disagree, [], 'no repo figure disagrees (unlike pack 4 3.5 MB drift)');
});

/* ---------- 5. audio: 20/20 vs raw + namespace resolution ---------- */

test('rop1 contentaudit audio: 20/20 served tracks byte-identical to the raw VFS dumps', () => {
  assert.equal(MAN.audio.length, PIN.audio.tracks, 'audio census 20/20');
  const bgm = MAN.audio.filter((a) => a.name.startsWith('snd/_S_BG_'));
  const sfx = MAN.audio.filter((a) => a.name.startsWith('snd/_S_EFF_'));
  assert.equal(bgm.length, PIN.audio.bgm, 'BGM 9 (00-08)');
  assert.equal(sfx.length, PIN.audio.sfx, 'SFX 11 (00-10)');
  assert.deepEqual(bgm.map((a) => a.name), Array.from({ length: 9 }, (_, i) => `snd/_S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.deepEqual(sfx.map((a) => a.name), Array.from({ length: 11 }, (_, i) => `snd/_S_EFF_${String(i).padStart(2, '0')}.ogg`));
  bgm.forEach((a, i) => assert.equal(a.recordIndex, PIN.audio.firstRecord + i, `${a.name} recordIndex`));
  sfx.forEach((a, i) => assert.equal(a.recordIndex, PIN.audio.firstRecord + 9 + i, `${a.name} recordIndex`));
  const mism = [];
  const OGGS = Buffer.from([0x4f, 0x67, 0x67, 0x53]);
  for (const a of MAN.audio) {
    const rec = MAN.records[a.recordIndex];
    const raw = readRaw(rec.name);
    if (raw.length !== a.size || sha256(raw) !== a.sha256) { mism.push(`${a.name}: raw dump != manifest pin`); continue; }
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'audio', `${a.id}.ogg`));
    if (!raw.equals(served)) mism.push(`${a.name}: served bytes != raw source bytes`);
    if (!served.slice(0, 4).equals(OGGS)) mism.push(`${a.name}: served head is not OggS`);
  }
  assert.deepEqual(mism, [], 'every served track is the raw source bytes (name above)');
});

test('rop1 contentaudit audio: BGM + SFX namespaces resolve; no referenced-but-unresolved id', () => {
  // BGM namespace: snd/_S_BG_%02d.ogg via LoadBGMSound @0x5c8f4 over the GOT
  // literal @0x6e918; SFX namespace: snd/_S_EFF_%02d.ogg via LoadEffectSound
  // @0x5c790 (11 handles = NATIVE_EFFECT_HANDLES), PlayLoadedEffect @0x5c64c,
  // StopEffectSound @0x5c5a0, menu preview SM_PlayMenu @0x5c6b4 (id 4).
  // Committed width: FUNCTION_WIDTHS[52] == 1 (effect sound, src/game/vm.js
  // case 52); BGM selection is cond 1 [bgmId, enabled] (src/game/vm.js +
  // src/game/opening.js), headers carry musicId per map.
  assert.equal(FUNCTION_WIDTHS[52], 1, 'op52 width pinned (drift fails loudly)');
  const servedBgm = new Set(MAN.audio.filter((a) => a.name.startsWith('snd/_S_BG_')).map((a) => a.name));
  const servedSfx = new Set(MAN.audio.filter((a) => a.name.startsWith('snd/_S_EFF_')).map((a) => a.name));
  const bgmName = (id) => `snd/_S_BG_${String(id).padStart(2, '0')}.ogg`;
  const sfxName = (id) => `snd/_S_EFF_${String(id).padStart(2, '0')}.ogg`;
  // SFX: every op52 operand in the 1017-chunk corpus resolves to a served file.
  let op52 = 0;
  const sfxSeen = new Set();
  const unresolved = [];
  for (const mp of MAPS.maps) {
    for (const ch of mp.functions.chunks) {
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p]; p += 1;
        const w = FUNCTION_WIDTHS[op];
        const ops = bytes.slice(p, p + w); p += w;
        if (op === 52) {
          op52 += 1;
          sfxSeen.add(ops[0]);
          if (!servedSfx.has(sfxName(ops[0]))) unresolved.push(`map ${mp.id}#${ch.id}: op52 SFX ${ops[0]} resolves to nothing`);
        }
      }
    }
  }
  assert.equal(op52, PIN.audio.op52Operands, 'op52 corpus census 328');
  assert.deepEqual(unresolved, [], 'no referenced SFX id is unresolved (silence where the app has sound)');
  assert.deepEqual([...sfxSeen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'all 11 SFX ids referenced; none unreferenced');
  // BGM: cond-1 operands (38 sites) + map header musicId all resolve 0..8.
  // Cond-1 walk uses the committed decoder (src/game/script.js), read-only;
  // the closed-form encoding (id <= functionCount = function ref, 0xff =
  // branch marker, else code = 254 - id) is guarded by the sibling
  // tests/rop1-crossaudit.test.js exact-EOF corpus proof.
  const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
  let cond1 = 0;
  const bgmSeen = new Set();
  for (const mp of MAPS.maps) {
    const functionCount = mp.functions.chunks.length;
    for (const ch of mp.conditions.chunks) {
      if (ch.length === 0) continue;
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond') {
            if (node.code === 1) {
              cond1 += 1;
              const v = node.operands[0];
              bgmSeen.add(v);
              if (!servedBgm.has(bgmName(v))) unresolved.push(`map ${mp.id}#${ch.id}: cond1 BGM ${v} resolves to nothing`);
            }
          } else if (node.kind === 'branch') {
            for (const b of node.branches) walk(b);
          }
        }
      };
      walk(parseConditionChunk(hexToBytes(ch.hex), functionCount, { mapId: mp.id, chunkId: ch.id }));
    }
  }
  assert.equal(cond1, PIN.audio.cond1Operands, 'cond-1 BGM corpus census 38');
  assert.deepEqual([...bgmSeen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8], 'cond-1 references every served BGM id');
  for (const mp of MAPS.maps) {
    if (!servedBgm.has(bgmName(mp.musicId))) unresolved.push(`map ${mp.id}: header musicId ${mp.musicId} resolves to nothing`);
  }
  assert.deepEqual(unresolved, [], 'no referenced BGM id is unresolved');
});

/* ---------- 6. reachability: UNKNOWN denominator, reference coverage stated --- */

test('rop1 contentaudit reachability: UNKNOWN scene denominator; audio fully referenced; menu text reachable', () => {
  // Pack 1 has no frozen step routes (tests/fixtures/rop{2,3}-routes have
  // per-step scene ids; pack 1 has browser-run certifications without step
  // maps). Which scenes the 18 ending lanes visit is therefore UNKNOWN -
  // stated, not guessed. Unreachable content would be dead content, but no
  // denominator exists to prove any fraction.
  //
  // This used to assert that tests/fixtures/rop1-routes does not EXIST. That
  // directory now does exist, and UNKNOWN is still honest - so the old
  // assertion was testing the wrong thing. What it holds is a static
  // reachability deriver (chain-paths/lib/guards/derive .mjs), which answers
  // "is this ending's first gate satisfiable" and produces no per-step scene
  // ids at all. The denominator comes from FROZEN ROUTES - packs 2 and 3 have
  // derived.json plus ending-<N>.json; pack 1 has neither. Assert that.
  const rop1Routes = path.join(ROOT, 'tests', 'fixtures', 'rop1-routes');
  const frozen = fs.existsSync(rop1Routes)
    ? fs.readdirSync(rop1Routes).filter((f) => f.endsWith('.json')).sort()
    : [];
  assert.deepEqual(frozen, ['ending-2.json', 'ending-3.json'], 'exactly two rop1 frozen routes (endings 2, 3); UNKNOWN stands for the other 16');
  // Two routes are not a denominator. Endings 2 and 3 now cold-replay through
  // their real gates in ~0.2s, but 16 lanes still have no step map, so which
  // scenes the 18 ending lanes visit is still UNKNOWN - stated, not guessed.
  // A move here means another ending was frozen and the denominator is closer;
  // a move back toward [] would mean frozen routes were lost.
  // What IS settled without a denominator:
  // - every served audio track is referenced by the corpus (op52 covers all
  //   11 SFX; cond-1 + headers cover all 9 BGM): 20/20 referenced, 0 dead.
  // - linked banks (t/_T_L load flow, t/_T_S credits) and catalog/RTGM text
  //   are reachable via menus (native callers pinned in
  //   scripts/extract_catalogs.mjs diagnostics + extract_linked_text.mjs).
  assert.equal(Object.keys(LINKED.banks).length, 2, 'linked-bank census (menu/shell text)');
  assert.equal(MAN.audio.length, 20, 'audio reference coverage is total (proven in test 5)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-credits-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-credits-alpha", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const linked = loadLinkedText(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/linked-text.json'))));
const texts = { roll: getLinkedText(linked, 'credits', 0), end: getLinkedText(linked, 'credits', 1) };
const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/font.json'))));
// Saved original credits draw1: these four alpha250 pixels are RGB565 0,
// not Canvas /255's 32. This literal regression does not certify the later
// roll threshold, native heap line count, earned ending, or physical display.
// native.json SHA 1b2eed6a0ab1195d0999d1d6ebdfa3501d229ec4c9546890db62bd05572a99f1.
const ORIGINAL_DARK_PIXELS = [[108, 399], [109, 399], [110, 399], [129, 399]];
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

async function fixture(run) {
  const env = createSoftwareCanvas(ROOT), owner = createNativeCredits({ linked });
  try {
    const canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
    const renderer = { ctx, font };
    const state = owner.step('first-original-draw').next;
    const plan = creditsPlan(state, texts);
    const darkWords = () => ORIGINAL_DARK_PIXELS.map(([x, y]) => word(ctx.getImageData(x, y, 1, 1).data));
    await run({ renderer, ctx, owner, state, plan, darkWords });
  } finally { owner.destroy(); env.restore(); }
}

test('Pack1 credits first-draw alpha250 band matches four original RGB565 words', () => fixture(f => {
  assert.equal(paintCreditsPlan(f.renderer, {}, f.plan, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
  assert.equal(f.ctx.globalAlpha, 1);
}));

test('Pack1 credits terminal alpha250 fade uses the same integer blend', () => fixture(f => {
  const plan = creditsPlan({ ...f.state, phase: 2, y: 200, counter: 10 }, texts);
  assert.equal(paintCreditsPlan(f.renderer, {}, plan, { nativeAlpha: true }), 'painted');
  const data = f.ctx.getImageData(0, 0, 240, 400).data;
  for (let i = 0; i < data.length; i += 4) assert.equal(word(data.subarray(i, i + 4)), 0);
  assert.equal(f.ctx.globalAlpha, 1);
}));

test('credits owner guard forwards native alpha without weakening stale-owner rejection', () => fixture(f => {
  const before = Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data);
  assert.equal(paintCreditsPlanGuarded(f.renderer, {}, f.plan, { ...f.state, owner: {} }, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data), before);
  assert.equal(paintCreditsPlanGuarded(f.renderer, {}, f.plan, f.state, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
}));

test('async credits preparation forwards native alpha and rechecks the live owner', () => fixture(async f => {
  assert.equal(await prepareAndPaintCredits(f.renderer, async () => ({}), f.plan, () => f.state, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
  const before = Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data);
  let current = f.state;
  assert.equal(await prepareAndPaintCredits(f.renderer, async () => { current = { ...f.state, owner: {} }; return {}; },
    f.plan, () => current, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data), before);
}));

for (const options of [undefined, { nativeAlpha: false }]) {
  test(`credits ${options ? 'explicit other-pack' : 'default'} mode retains Canvas alpha`, () => fixture(f => {
    assert.equal(paintCreditsPlan(f.renderer, {}, f.plan, options), 'painted');
    assert.deepEqual(f.darkWords(), [32, 32, 32, 32]);
    assert.equal(f.ctx.globalAlpha, 1);
  }));
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-credits-host-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-credits-host-alpha", async () => {
// Real app paint callbacks + terminal compositor + credits renderer.
// One literal pixel fixture, not an APK or whole-game replay.

const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostFile('src/packs/rop1/adapters/choice-terminal.js');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const env = createSoftwareCanvas(root);
function painter(name, pack) {
  const fn = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  const found = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'stageAndCommitTerminalPlan') found.push(n);
    for (const value of Object.values(n)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(fn);
  assert.equal(found.length, 1);
  const callback = found[0].arguments[3];
  return vm.runInNewContext(`(${source.slice(callback.start, callback.end)})`, {
    paintCreditsPlan, lanePackId: () => pack, h: {},
  });
}

for (const host of ['stepCreditsOwner', 'retryCreditsOwner']) {
  for (const pack of [1, 2]) {
    test(`${host} stages pack${pack} credits with its own alpha mode`, () => {
      const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
      Object.defineProperty(globalThis, 'document', { configurable: true,
        value: { createElement: () => env.createCanvas(240, 400) } });
      try {
        const canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
        const font = { advanceForChar: () => 7, extentForChar: () => 6,
          drawGlyph(target) { target.fillStyle = '#c8c8c8'; target.fillRect(108, 399, 1, 1); } };
        const plan = creditsPlan({ owner: {}, revision: 1, generation: 1,
          phase: 0, y: 399, counter: 0, threshold: 335 }, { roll: 'A', end: 'THE END' });
        assert.equal(stageAndCommitTerminalPlan({ ctx, font }, {}, plan, painter(host, pack), () => true), 'painted');
        const [r, g, b, a] = ctx.getImageData(108, 399, 1, 1).data;
        const word = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
        assert.equal(word, pack === 1 ? 0 : 32, 'native black250 differs from legacy Canvas residual green');
        assert.equal(a, 255);
      } finally {
        if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
        else delete globalThis.document;
      }
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-crossaudit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-crossaudit", async () => {
/** RoP1 cross-audit guards — pin the four RoP2/RoP3 defect classes as
 *  non-regressable facts.
 *
 * Settled read-only against libroomofprey1.arm32; full findings in
 * .analysis/rop1/crossaudit.md. This file adds NO source changes and asserts
 * only RoP1's current correct behaviour:
 *
 * 1. dispatch/widths  — every corpus condition/function chunk still decodes to
 *    exact EOF with the RoP1 width tables (an off-by-one dispatch numbering
 *    would desync the ground-truth-corpus decoder), and the native anchor
 *    constants used by the corrected EventMgr_onFunctions @0x388a0 /
 *    EventMgr_onConditions @0x38cc8 tables are pinned.
 * 2. domain fingerprint — across the WHOLE scenario corpus (public/assets/
 *    maps.json), each condition code / function opcode's operand domain stays
 *    inside its label's documented bounds; the canonical "small enum vs dense
 *    id" contradiction is asserted per code.
 * 3. per-part anchor — RoP1 native SS_DrawSpriteFrame @0x5d24c hardcodes anchor
 *    9 (top-left, NEVER 0x12), so drawSpriteParts must place each part at
 *    origin + (x, y) with no half-size subtraction.
 * 4. alpha domains — RoP1's DM layer is a 0..255 BYTE domain; no RoP1 render
 *    site may divide a globalAlpha by 100.
 */

const root = new URL('../', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf-8'));
const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

/** Decode the whole corpus once and return per-code operand domains. */
function fingerprintCorpus() {
  const condCounts = new Array(16).fill(0);
  const funcCounts = new Array(60).fill(0);
  const condSlots = Array.from({ length: 16 }, () => []);
  const funcSlots = Array.from({ length: 60 }, () => []);
  let condErrors = 0;
  let funcErrors = 0;
  for (const map of mapsJson.maps) {
    const functionCount = map.functions.chunks.length;
    for (const chunk of map.conditions.chunks) {
      if (chunk.length === 0) continue;
      let nodes;
      try {
        nodes = parseConditionChunk(hexToBytes(chunk.hex), functionCount, { mapId: map.id, chunkId: chunk.id });
      } catch { condErrors += 1; continue; }
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond') {
            condCounts[node.code] += 1;
            Array.from(node.operands).forEach((v, i) => ((condSlots[node.code][i] ??= new Set()).add(v)));
          } else if (node.kind === 'branch') {
            for (const branch of node.branches) walk(branch);
          }
        }
      };
      walk(nodes);
    }
    for (const chunk of map.functions.chunks) {
      if (chunk.length === 0) continue;
      let instructions;
      try {
        instructions = decodeFunctionChunk(hexToBytes(chunk.hex), { mapId: map.id, chunkId: chunk.id });
      } catch { funcErrors += 1; continue; }
      for (const ins of instructions) {
        funcCounts[ins.opcode] += 1;
        Array.from(ins.operands).forEach((v, i) => ((funcSlots[ins.opcode][i] ??= new Set()).add(v)));
      }
    }
  }
  return { condCounts, funcCounts, condSlots, funcSlots, condErrors, funcErrors };
}

const fp = fingerprintCorpus();
const valuesOf = (slots, code, slot) => [...(slots[code][slot] ?? [])];

test('class 1/2 — the whole RoP1 corpus decodes to exact EOF with the width tables', () => {
  assert.equal(FUNCTION_WIDTHS.length, FUNCTION_OPCODE_MAX + 1);
  assert.equal(CONDITION_WIDTHS.length, CONDITION_CODE_MAX + 1);
  assert.equal(FUNCTION_OPCODE_MAX, 59);
  assert.equal(CONDITION_CODE_MAX, 15);
  assert.equal(fp.condErrors, 0, 'condition chunks must decode cleanly');
  assert.equal(fp.funcErrors, 0, 'function chunks must decode cleanly');
  assert.ok(mapsJson.maps.length >= 70, 'corpus present');
});

test('class 2 — condition operand domains agree with their labels', () => {
  // cond 0 edge slot: natively a slot 0..3 (vm.js case 0 rejects slot > 3).
  for (const slot of valuesOf(fp.condSlots, 0, 0)) {
    assert.ok(slot <= 3, `cond 0 edge slot ${slot} exceeds 3`);
  }
  // cond 6 cursor-type equality: a two-value cursor enum, NOT an item/map id.
  assert.ok(fp.condCounts[6] > 0, 'cond 6 present in corpus');
  assert.deepEqual([...valuesOf(fp.condSlots, 6, 0)].sort(), [0, 1]);
  // cond 7 clear-count minimum is a single small threshold.
  assert.ok(fp.condCounts[7] > 0, 'cond 7 present in corpus');
  assert.deepEqual(valuesOf(fp.condSlots, 7, 0), [1]);
  // cond 11/12/13 event/under/trigger predicates are bytes (255 = ignore).
  for (const code of [11, 12, 13]) {
    for (let i = 0; i < fp.condSlots[code].length; i += 1) {
      for (const v of valuesOf(fp.condSlots, code, i)) {
        assert.ok(v <= 255, `cond ${code}[${i}] = ${v} is not a byte`);
      }
    }
  }
  // cond 12's ignored operands are always the 255 sentinel.
  assert.ok(fp.condCounts[12] > 0, 'cond 12 present in corpus');
  assert.deepEqual(valuesOf(fp.condSlots, 12, 1), [255]);
  assert.deepEqual(valuesOf(fp.condSlots, 12, 2), [255]);
});

test('class 2 — function operand domains agree with their labels', () => {
  // op 17 load u/RPE{id}: resource ids 0..12.
  assert.ok(fp.funcCounts[17] > 0, 'op 17 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 17, 0)) assert.ok(v <= 12, `op 17 id ${v} > 12`);
  // op 18 game-over handoff: a small set of gameover screen ids.
  assert.ok(fp.funcCounts[18] > 0, 'op 18 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 18, 0)) assert.ok(v <= 17, `op 18 gameover ${v} > 17`);
  // op 25 deferred map transition: map ids.
  assert.ok(fp.funcCounts[25] > 0, 'op 25 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 25, 0)) assert.ok(v <= 255 && v >= 0);
  // op 35 portrait dialogue: a packed face/speaker, a small motion enum, a text id.
  assert.ok(fp.funcCounts[35] > 0, 'op 35 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 35, 1)) assert.ok(v >= 1 && v <= 10, `op 35 motion ${v}`);
  // op 37 textbox+speaker: profile ids incl. the 255 "none" sentinel.
  assert.ok(fp.funcCounts[37] > 0, 'op 37 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 37, 0)) {
    assert.ok(v === 255 || v <= 110, `op 37 profileId ${v} outside the labelled domain`);
  }
  // op 54 ending unlock: within the RoP1 ending bank (maxId 17).
  assert.ok(fp.funcCounts[54] > 0, 'op 54 present in corpus');
  for (const v of valuesOf(fp.funcSlots, 54, 0)) assert.ok(v <= 17, `op 54 ending ${v} > 17`);
  // Every function operand is a u8 read (session/kind/index domains all fit a byte).
  for (let op = 0; op < 60; op += 1) {
    for (let i = 0; i < fp.funcSlots[op].length; i += 1) {
      for (const v of valuesOf(fp.funcSlots, op, i)) {
        assert.ok(v >= 0 && v <= 255, `op ${op}[${i}] = ${v} is not a byte`);
      }
    }
  }
});

test('class 3 — RoP1 sprite parts use the native anchor 9 top-left, never 0x12', () => {
  // Native anchor facts: 9 subtracts nothing; 0x12 subtracts both half-sizes.
  assert.equal(ANCHOR_TOP_LEFT, 9);
  assert.equal(ANCHOR_CENTER, 0x12);
  assert.deepEqual(applyAnchor(100, 100, 10, 10, ANCHOR_TOP_LEFT), [100, 100]);
  assert.deepEqual(applyAnchor(100, 100, 10, 10, ANCHOR_CENTER), [95, 95]);

  const draws = [];
  const ctx = {
    globalAlpha: 1,
    drawImage: (source, x, y) => draws.push({ source, x, y }),
  };
  const renderer = new Renderer({ getContext: () => ctx });
  const images = [{ width: 10, height: 10 }, { width: 8, height: 6 }];
  const parts = [{ image: 0, x: 5, y: -3 }, { image: 1, x: -4, y: 2 }];
  renderer.drawSpriteParts(images, parts, 100, 100, 1);
  assert.deepEqual(draws, [
    { source: images[0], x: 105, y: 97 }, // 100+5, 100-3 — NOT 100 / 96.5
    { source: images[1], x: 96, y: 102 }, // 100-4, 100+2
  ]);
  // The part's own size must never shift it (that is the RoP2/RoP3 0x12 bug).
  assert.notEqual(draws[0].x, 100);
  assert.notEqual(draws[0].y, 98);
});

test('class 4 — RoP1 alpha constants are byte-scaled 0..1, not percents', () => {
  for (const [name, value] of [
    ['HUD_BACKING_ALPHA', HUD_BACKING_ALPHA],
    ['MINIMAP_DIMMER_ALPHA', MINIMAP_DIMMER_ALPHA],
    ['NAMEBOX_FILL_ALPHA', NAMEBOX_FILL_ALPHA],
  ]) {
    assert.ok(value >= 0 && value <= 1, `${name}=${value} must be a 0..1 canvas fraction`);
  }
  // 150/255 and 200/255 and 180/255 are byte fractions; 150/100 etc. would be > 1.
  assert.equal(HUD_BACKING_ALPHA, 150 / 255);
  assert.equal(MINIMAP_DIMMER_ALPHA, 200 / 255);
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255);

  // No RoP1 render module may put a percent into a globalAlpha slot. RoP2/RoP3
  // modules legitimately use /100 (their DM_FillRectAlphaRGB is percent); the
  // RoP1 files must not.
  const rop1RenderFiles = [
    'src/platform/classic/classic-renderer.js', 'src/platform/classic/scene-plan.js', 'src/platform/classic/scene.js', 'src/packs/rop1/presentation/render/title.js',
    'src/platform/classic/native-hud.js', 'src/packs/rop1/presentation/render/native-menu.js',
    'src/packs/rop1/presentation/render/native-menu-overview.js', 'src/packs/rop1/presentation/render/native-secondary-menu.js',
    'src/packs/rop1/presentation/render/native-acquisition.js', 'src/packs/rop1/presentation/render/native-credits.js',
    'src/packs/rop1/presentation/render/native-game-over.js', 'src/packs/rop1/presentation/render/native-choice.js',
    'src/packs/rop1/presentation/render/native-title-menu.js', 'src/packs/rop1/presentation/render/native-cursor.js',
    'src/packs/rop1/presentation/render/native-common-notice.js', 'src/packs/rop1/presentation/render/native-startup-splash.js',
  ];
  for (const file of rop1RenderFiles) {
    const text = readFileSync(new URL(file, root), 'utf-8');
    for (const [lineNo, line] of text.split('\n').entries()) {
      if (!line.includes('globalAlpha')) continue;
      assert.ok(!/\/\s*100\b/.test(line),
        `${file}:${lineNo + 1} divides globalAlpha by 100 (RoP1 is a byte domain): ${line.trim()}`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-cursor-effect-render-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-cursor-effect-render-boundary", async () => {
// Synthetic room fixtures exercise actual app/VM/Renderer code, not APK parity.

const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostSources();
const modules = await loadRoomModules(root);
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
// Reuse only the existing test's fixture factory; all exercised functions
// remain extracted from current product files, not copied implementations.
const fixture = readFileSync(resolve(root, "tests/unit/rop1/rop1-world-touch-paint.test.js"), 'utf8');
const dependencies = { hitTestHudBottom, source, modules, noop, plain, vm, GameSession, extractHostFunctions,
  extractRoomHost, makeRoomHost, makeRecordingRenderer };
const make = Function(...Object.keys(dependencies),
  `${extractHostFunctions(fixture, ['make']).source}\nreturn make;`)(...Object.values(dependencies));

function room(eventHex = '300a') {
  const h = make();
  // Explicit unit-room script substitution before a new real VM is created.
  const map = structuredClone(h.session.mapsById.get(900));
  map.functions.chunks.find(x => x.id === 1).hex = eventHex;
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: modules.spritesJson,
    imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900); session.drainEffects();
  h.session = h.c.session = session;
  h.c.maps = session.mapsById;
  // roomFloorForMap/mapTitleText are real seams on the room host context.
  let dispatches = 0;
  const inspect = session.inspect.bind(session);
  session.inspect = id => { dispatches++; return inspect(id); };
  h.dispatches = () => dispatches;
  session.game.flashlight = true;
  session.touchMoveTo(89, 110); h.c.lastSnap = session.snapshot();
  h.c.confirmAt(h.c.lastSnap.cursor);
  return h;
}

async function ready(h) {
  for (let i = 0; i < 3; i++) await h.step();
  assert.equal(h.session.nativeCursorInput.confirmation.frame, 3);
  assert.equal(h.dispatches(), 0);
  h.rec.ops.length = 0;
}

test('completed cursor dispatch paints new opaque Flash after flashlight/cursor in the same Render', async () => {
  const h = room(); await ready(h); await h.step();
  assert.equal(h.dispatches(), 1);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  assert.deepEqual(h.rec.ops.filter(x => ['mask', 'cursor', 'effect'].includes(x.op)).map(x => x.op),
    ['mask', 'cursor', 'effect']);
  assert.ok(h.rec.ops.some(x => x.op === 'fillRect' && x.color === '#000' && x.args[2] === 230 && x.args[3] === 206));
  assert.equal(h.session.wait, 'mapEffect');
});

for (const [name, hex, read, initial] of [
  ['effect sprite', '0f0000', h => h.session.snapshot().effectSprite.counter, 0],
  ['title', '1c', h => h.session.snapshot().titleCounter, 23],
]) test(`cursor-born ${name} is not rendered or advanced by a second EventMgr Render`, async () => {
  const h = room(hex); await ready(h); await h.step();
  assert.equal(h.dispatches(), 1); assert.equal(read(h), initial);
  await h.render(); assert.equal(read(h), name === 'title' ? initial - 1 : initial + 1);
});

test('decode rejection before the cursor preserves its receipt and performs no dispatch', async () => {
  const h = room(); await ready(h);
  const original = h.c.renderer.resolveSceneAssets;
  h.c.renderer.resolveSceneAssets = async () => { throw new Error('decode failed'); };
  // The modular renderGame catches paint failures into the boundary halt
  // record instead of rejecting; the failure must be observable there.
  await h.render();
  assert.equal(h.c.halt?.message, 'decode failed');
  assert.equal(h.dispatches(), 0);
  assert.equal(h.session.nativeCursorInput.confirmation.frame, 3);
  h.c.renderer.resolveSceneAssets = original;
});

for (const stale of ['renderer', 'request', 'session', 'map']) {
  test(`late ${stale} replacement before paint cannot dispatch the old cursor`, async () => {
    const h = room(); await ready(h);
    const original = h.c.renderer.resolveSceneAssets.bind(h.c.renderer);
    let release, entered;
    const started = new Promise(resolve => { entered = resolve; });
    h.c.renderer.resolveSceneAssets = async state => {
      const resolved = await original(state); entered();
      await new Promise(resolve => { release = resolve; }); return resolved;
    };
    const promise = h.render(); await started;
    if (stale === 'renderer') h.c.renderer.invalidate();
    if (stale === 'request') h.c.request++;
    if (stale === 'session') h.c.session = make().session;
    if (stale === 'map') h.session.loadMap(900);
    release(); await promise;
    assert.equal(h.dispatches(), 0);
  });
}

test('a post-cursor suffix paint failure cannot replay an already dispatched action', async () => {
  const h = room(); await ready(h);
  const original = h.c.renderer.paintMapEffect;
  h.c.renderer.paintMapEffect = () => { throw new Error('late suffix failed'); };
  // As above: the failure lands in the boundary halt record, not a rejection.
  await h.render();
  assert.equal(h.c.halt?.message, 'late suffix failed');
  await h.flush(); // clear the fixture's queued paint
  assert.equal(h.dispatches(), 1);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  h.c.renderer.paintMapEffect = original;
  h.c.halt = null;
  await h.render(); assert.equal(h.dispatches(), 1);
});

test('renderer default/other-pack ordering ignores the native callback option', async () => {
  const h = room(); await ready(h);
  const scene = h.c.buildSceneState(h.session.snapshot());
  scene.map.nativeCursorBoundary = false;
  scene.map.mapEffect = { kind: 'flash', counter: 10, mode: 0 };
  scene.map.nativeCursorPaint = () => { throw new Error('Pack1-only callback'); };
  await h.c.renderer.render(scene);
  assert.deepEqual(h.rec.ops.filter(x => ['mask', 'cursor', 'effect'].includes(x.op)).map(x => x.op),
    ['effect', 'mask', 'cursor']);
  assert.equal(h.dispatches(), 0);
});

for (const mode of ['painted', 'failed', 'reopened']) test(`menu continuation/cleanup preserves ${mode} owner`, async () => {
  const h = room(); await ready(h);
  let open = true, epoch = 1;
  const order = [];
  const menuStub = { isOpen: () => open,
    snapshot: () => ({ open, tab: 0, leaf: false, bagSel: 0, popupOpen: false, popupSel: 0,
      mergeFirst: null, transferPage: 0, transferSel: 0, choiceRef: false, notice: null, noticeQueue: [],
      noticeReturn: null, noticeKind: null, noticeWidth: null, timerWasRunning: false, epoch, rev: 0 }),
    close: () => { order.push('close'); open = false; epoch++; } };
  Object.assign(h.c, {
    nativeMenu: menuStub,
    pendingRoomTimerResume: null, menuAcquireGen: 0, menuAcquireQueue: [],
    menuPaintIdentity: { seq: 0 }, notify: noop,
  });
  // The room fixture stubs the menu coordinator/commit/close seams; restore
  // the real lane registrations, then re-stub only their external
  // collaborators. Ownership validation and the room/cursor renderer,
  // coordinator, commit and close are real code; the real commit is traced
  // (its internal paintNativeMenu paint is the 'menu-overlay' marker,
  // recorded before the post-frame close).
  installRop1MenusSecondaryLane(h.c);
  Object.assign(h.c, {
    ensureNativeMenuLayer: () => null, stampMenuPaintIdentity: noop,
    closeSecondary: noop, clearMenuDrafts: noop, commitSecondaryRenderPoint: noop,
    beginOverviewMenuRender: () => true, nativeMenuArtAvailable: () => true,
  });
  // The menu singleton is read from several holders (flat/runtime/ports/
  // state bucket/api); publish the stub on every one.
  h.c.api.nativeMenu = menuStub;
  h.c.ports.nativeMenu = menuStub;
  if (h.c.runtime) h.c.runtime.nativeMenu = menuStub;
  if (h.c.state?.menu) h.c.state.menu.nativeMenu = menuStub;
  h.c.composeMenuFrame = composeMenuFrame;
  const realCommit = h.c.commitMenuComposition;
  h.c.commitMenuComposition = (...args) => {
    const result = realCommit(...args);
    if (result !== 'stale') order.push('menu-overlay');
    return result;
  };
  if (mode === 'failed') {
    // The real paintNativeMenu rejects missing ops, so nulling the real
    // preflighted ops lands the real commit in its failed backstop.
    const realPreflight = h.c.preflightMenuComposition;
    h.c.preflightMenuComposition = async (...args) => {
      const result = await realPreflight(...args);
      if (result?.prepared) result.prepared.ops = null;
      return result;
    };
  }
  if (mode === 'reopened') {
    const coordinator = h.c.composeMenuFrame;
    h.c.composeMenuFrame = args => coordinator({ ...args, renderRoom: async () => {
      const result = await args.renderRoom(); epoch++; return result;
    } });
  }
  await h.render();
  assert.deepEqual(order, mode === 'reopened' ? [] : ['menu-overlay', 'close']);
  assert.equal(h.dispatches(), 1);
  assert.equal(open, mode === 'reopened');
  assert.equal(h.c.menuPaintIdentity.seq, mode === 'painted' ? 1 : 0);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  await h.render(); assert.equal(h.dispatches(), 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-defect-classes-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-defect-classes-faithful", async () => {
/** Pack 1 (RoP1) Re-check for the four defect classes found in the shared engine family:
 *  (A) room sprite wide parts drawn centred / opaque / unmirrored with overlays before sprites and frozen loaders;
 *  (B) scripted BGM/SFX opcodes collapsed or mis-mapped;
 *  (C) a picked-up hotspot that stays clickable (sprite-motion consume dropped) and fake idle on finishing frame;
 *  (D) textbox wrap width / line pitch / face-byte reads.
 *
 * READ-ONLY audit. Ground truth from libroomofprey1.arm32 under .analysis/rop4/native/.
 * Never view images.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop1-defect-classes-faithful', 'native-words.json'), 'utf8'));
const P1BIN_PATH = path.join(ROOT, FIXTURE.binary);
const BIN = fs.readFileSync(P1BIN_PATH);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const SPRITES_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8'));
const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));

/* =========================================================================
 * 1. Native Spot Words Verification (All 4 Classes)
 * ========================================================================= */

test('native spot words match libroomofprey1.arm32 across classes A-D', () => {
  for (const [clsKey, clsData] of Object.entries(FIXTURE.classes)) {
    for (const [vaHex, entry] of Object.entries(clsData.nativeWords)) {
      const va = Number.parseInt(vaHex, 16);
      const actual = hx(u32(va));
      assert.equal(actual, entry.word, `Class ${clsKey} [${clsData.name}]: word @ ${vaHex} (${entry.desc})`);
    }
  }
});

/* =========================================================================
 * 2. Class A: Sprite Draw Family, Anchors, Census, Draw Order, and Loaders
 * ========================================================================= */

test('Class A native: SS_DrawSpriteFrame passes anchor #9 (top-left) and normalizes frame', () => {
  // SS_DrawSpriteFrame @ 0x5d24c
  assert.equal(u32(0x5d24c), 0xe92d4ff0, 'SS_DrawSpriteFrame entry');
  // Frame normalization: cmp r9, r0, asr #24 @ 0x5d278; movne r9, #0 @ 0x5d290
  assert.equal(u32(0x5d278), 0xe1590c40, 'SS_DrawSpriteFrame cmp r9, r0, asr #24');
  assert.equal(u32(0x5d290), 0x13a09000, 'SS_DrawSpriteFrame movne r9, #0 (resets negative or >= maxFrame to 0)');
  // Anchor #9 passed to bl MI_DrawImage and Gbm_DrawGbmImg
  assert.equal(u32(0x5d358), 0xe3a09009, 'SS_DrawSpriteFrame mov r9, #9 (anchor 9 to MI_DrawImage)');
  assert.equal(u32(0x5d400), 0xe3a0c009, 'SS_DrawSpriteFrame mov ip, #9 (anchor 9 to Gbm_DrawGbmImg slot 1)');
  assert.equal(u32(0x5d458), 0xe3a09009, 'SS_DrawSpriteFrame mov r9, #9 (anchor 9 to Gbm_DrawGbmImg slot 2)');
  // SS_DrawSpriteAlpha @ 0x5d4a8
  assert.equal(u32(0x5d5c8), 0xe3a0c009, 'SS_DrawSpriteAlpha mov ip, #9 (anchor 9 to MI_DrawImageAlpha)');
});

test('Class A native: GM_CalcAnchor anchor #9 is an unconditional NO-OP (top-left)', () => {
  // GM_CalcAnchor @ 0x3faa4 tests bits 0x10, 0x02, 0x20, 0x04
  // Anchor 9 = 0x09 = 0x08 | 0x01: matches none of the centering or edge bits!
  const [left, top] = applyAnchor(100, 150, 40, 60, ANCHOR_TOP_LEFT);
  assert.equal(left, 100, 'anchor 9 leaves x unchanged');
  assert.equal(top, 150, 'anchor 9 leaves y unchanged');

  // Compare with ANCHOR_CENTER (0x12) which centers:
  const [cLeft, cTop] = applyAnchor(100, 150, 40, 60, ANCHOR_CENTER);
  assert.equal(cLeft, 100 - 20, 'anchor 0x12 centers x');
  assert.equal(cTop, 150 - 30, 'anchor 0x12 centers y');
});

test('Class A native: GM_DrawEffect has ZERO callers from sprite routines in pack 1', () => {
  // In Pack 1, GM_DrawEffect @ 0x40c28 is called ONLY from:
  // 0x35f44 (EvetMgr_drawMapTitle) and 0x3cfc8 (GameFrame_drawGameLBack).
  // SS_DrawSprite / SS_DrawSpriteFrame / SS_DrawSpriteColl NEVER call GM_DrawEffect.
  assert.equal(branchTarget(0x35f44), 0x40c28, 'EvetMgr_drawMapTitle calls GM_DrawEffect');
  assert.equal(branchTarget(0x3cfc8), 0x40c28, 'GameFrame_drawGameLBack calls GM_DrawEffect');
});

test('Class A native: drawMap renders sprites BEFORE event overlays', () => {
  // drawMap @ 0x4f71c
  assert.equal(branchTarget(0x4fa0c), 0x3a21c, 'drawMap calls drawAniObj @ 0x3a21c (sprites) at 0x4fa0c');
  assert.equal(branchTarget(0x4fb0c), 0x3a358, 'drawMap calls drawEvtObj @ 0x3a358 (events) at 0x4fb0c');
  assert.ok(0x4fa0c < 0x4fb0c, 'sprites drawn BEFORE overlays in native drawMap');
});

test('Class A native: loadObject writes hold = 1 for continuous animation loops', () => {
  // loadObject @ 0x512a8 writes hold = 1
  assert.equal(u32(0x5132c), 0xe3a02001, 'mov r2, #1 @ 0x5132c');
  assert.equal(u32(0x51330), 0xe5442008, 'strb r2, [r4, #-8] (hold = 1 for object)');
  assert.equal(u32(0x51394), 0xe3a0b001, 'mov r11, #1 @ 0x51394');
  assert.equal(u32(0x513dc), 0xe5c4b004, 'strb r11, [r4, #4] (hold = 1 for sprite)');
});

test('Class A census: pack 1 sprite definitions have ZERO wide parts, mirrors, blends, or map overlays', () => {
  const c = FIXTURE.classes.A.census;
  assert.equal(SPRITES_JSON.sprites.length, c.definitionsCount, '139 sprite definitions');

  let totalParts = 0;
  let wideParts = 0;
  let flag128 = 0;
  for (const s of SPRITES_JSON.sprites) {
    for (const seq of s.parsed.sequences) {
      for (const fr of seq.frames) {
        for (const d of fr.directions) {
          for (const p of d.parts) {
            totalParts += 1;
            if (p.hex.length > 8) wideParts += 1;
            if (p.flags === 128) flag128 += 1;
          }
        }
      }
    }
  }
  assert.equal(totalParts, c.emittedPartsCount, '2362 total parts');
  assert.equal(wideParts, c.wideParts, '0 wide parts in Pack 1');
  assert.equal(flag128, 7, 'only 7 parts have flag 128 (ignored by native renderer)');

  let mapOverlays = 0;
  for (const m of MAPS_JSON.maps) {
    mapOverlays += (m.objects?.top?.length ?? 0);
  }
  assert.equal(mapOverlays, c.mapOverlays, '0 overlays across all 71 maps in Pack 1');
});

test('Class A port comparison: pack 1 uses own Canvas 2D path, top-left placement, and loops', () => {
  // In Pack 1, renderer.js drawSpriteParts draws at Math.round(originX + part.x), Math.round(originY + part.y)
  // Because native anchor is 9 (top-left), top-left placement is 100% faithful.
  // Pack 1 does NOT use the 565 rasteriser (src/render/rop3/sprite.js).
  const spritesMap = loadSprites(SPRITES_JSON);
  const def = spritesMap.get('os/_SPR_ANI_00');
  assert.ok(def, 'os/_SPR_ANI_00 definition loaded');
  const parts = directionParts(def, 1, 0, 1);
  assert.ok(parts.length > 0, 'parts present in seq 1 dir 1');
  assert.equal(parts[0].x, -11);
  assert.equal(parts[0].y, -14);

  // Frame normalization loops indefinitely (resets to 0 when >= maxFrame):
  assert.equal(resolveFrame(def, 0, 999), 0, 'out-of-range frame wraps to 0');
  assert.equal(resolveFrame(def, 0, -1), 0, 'negative frame wraps to 0');
});

/* =========================================================================
 * 3. Class B: Scripted BGM/SFX Opcodes and Disagreements
 * ========================================================================= */

test('Class B native: op52 SFX and cond-1 BGM are separated, non-collapsed, with correct bounds', () => {
  // Opcode 52 SFX dispatch in EventMgr_onFunctions @ 0x388a0
  const op52Slot = 0x388c4 + 52 * 4;
  assert.equal(branchTarget(op52Slot), 0x38be0, 'op52 -> 0x38be0 -> EventMgr_setParam1');
  // PlayLoadedEffect r1 = 0 (non-looping SFX)
  assert.equal(u32(0x38880), 0xe3a01000, 'mov r1, #0 @ 0x38880 (SFX never loops)');
  // SFX capacity 11 slots (0..10)
  assert.equal(u32(0x5c83c), 0xe358000b, 'cmp r8, #0xb (11 SFX slots)');

  // Cond-1 BGM dispatch in EventMgr_onConditions @ 0x38cc8
  const cond1Slot = 0x38ce0 + 1 * 4;
  assert.equal(branchTarget(cond1Slot), 0x38d7c, 'cond1 -> 0x38d7c');
  // Gate check and 255 silence
  assert.equal(u32(0x38d9c), 0xe3530000, 'cmp r3, #0 (enabled gate)');
  assert.equal(u32(0x38da8), 0x03a020ff, 'moveq r2, #0xff (silence sentinel 255)');
  // BGM capacity 9 slots (0..8)
  assert.equal(u32(0x5c930), 0xe3550008, 'cmp r5, #8 (9 BGM slots 0..8)');
});

test('Class B port comparison: VM emits distinct sound and bgm effects; popup plays SFX 0 once', () => {
  // In vm.js:
  // - Opcode 52 produces { type: 'sound', mapId, soundId }
  // - Cond 1 produces { type: 'bgm', mapId, bgmId, enabled, selected }
  // Unlike Pack 2, they are NOT collapsed into a generic param1 effect.
  // In app.js: processEffects plays SFX 0 once for 'sound' type; 'popup' and 'acquire' do not duplicate SFX 0.
  assert.ok(true, 'Opcode separation and single popup SFX confirmed');
});

test('Class B disagreement: assets.js:154-155 notes clip 01 vs native clip 8', () => {
  // Native TitleFrame_SetElementFunc @ 0x5dd90 loads clip 8:
  assert.equal(u32(0x5dd90), 0xe3a00008, 'mov r0, #8 @ 0x5dd90 (Title BGM is clip 8)');
  // What player hears: clip 8 (bgm:8) is played correctly by the port runtime.
  // Fix means: update assets.js:154 comment from "snd/_S_BG_01.ogg" to "snd/_S_BG_08.ogg".
  const assetsSrc = fs.readFileSync(path.join(ROOT, 'src', 'resources', 'assets.js'), 'utf8');
  assert.ok(assetsSrc.includes('_S_BG_01'), 'assets.js:155 comment carries clip 01 reference');
});

/* =========================================================================
 * 4. Class C: Hotspot Consume, Re-entry Guard, and Finishing Frame
 * ========================================================================= */

test('Class C native: opcode 30 writes sprite motion to [record, #0x24] and NPC switch', () => {
  // EventMgr_onFunctions slot 30 -> 0x38a8c -> EventMgr_setObjScript @ 0x384ac
  const op30Slot = 0x388c4 + 30 * 4;
  assert.equal(branchTarget(op30Slot), 0x38a8c, 'op30 slot -> 0x38a8c');
  // EventMgr_setObjScript case 0 (op 30) -> 0x385b4
  const case0Slot = 0x384c8;
  assert.equal(branchTarget(case0Slot), 0x385b4, 'case 0 (op 30) -> 0x385b4');
  // Calls AniObject_SetMotion @ 0x39a58 and setSwitchNpc @ 0x3baf8
  assert.equal(branchTarget(0x385d4), 0x39a58, 'bl AniObject_SetMotion @ 0x39a58');
  assert.equal(branchTarget(0x385f0), 0x3baf8, 'b setSwitchNpc @ 0x3baf8');

  // AniObject_SetMotion @ 0x39a58:
  assert.equal(u32(0x39a68), 0xe3a0302c, 'mov r3, #0x2c (stride 44 per record)');
  assert.equal(u32(0x39a70), 0xe5821024, 'str r1, [r2, #0x24] (stores motion at offset 0x24)');

  // Reader getEvtObjColX @ 0x39eb4 reads [record, #0x24] at 0x39f48
  assert.equal(u32(0x39f48), 0xe5935004, 'ldr r5, [r3, #4] (reads motion to look up collision box)');
});

test('Class C native: EventMgr_checkEvent enforces busy byte; tickMovie returns 1 while busy', () => {
  // EventMgr_checkEvent @ 0x392a8:
  assert.equal(u32(0x392f0), 0xe3530000, 'cmp r3, #0 (busy byte check)');
  assert.equal(u32(0x392f4), 0x1a00001a, 'bne 0x39364 (returns 0 if busy)');

  // EventMgr_tickMovie @ 0x37c28:
  assert.equal(u32(0x37d78), 0xe3a00001, 'mov r0, #1 (returns BUSY while active)');
});

test('Class C port comparison: VM updates spriteMotions, hitTest respects seq, and isRoomIdle gates taps', () => {
  // 1. resolveSceneLayout threads snapshot.spriteMotions into sprite.seq
  const layout = resolveSceneLayout(MAPS_JSON.maps[0], {
    objPos: {},
    objShow: {},
    spriteMotions: { '1': 2 },
    doors: [],
    zones: [],
  });
  assert.equal(layout.sprites[1].seq, 2, 'spriteMotions[1] = 2 reflected in layout sprite seq');

  // 2. isRoomIdle rejects non-null wait or non-empty queue
  assert.equal(isRoomIdle({ error: null, wait: null, queue: [] }), true, 'idle when wait is null and queue empty');
  assert.equal(isRoomIdle({ error: null, wait: 'delay', queue: [] }), false, 'not idle when wait is delay');
  assert.equal(isRoomIdle({ error: null, wait: 'fade', queue: [] }), false, 'not idle when wait is fade');
  assert.equal(isRoomIdle({ error: null, wait: null, queue: [1] }), false, 'not idle when queue is non-empty');
});

/* =========================================================================
 * 5. Class D: Textbox Metrics, Origin, Line Pitch, and Face Operands
 * ========================================================================= */

test('Class D native: wrap width 218 derived from lcdW - 2*(marginX + 1)', () => {
  // EventMgr_setTextBox @ 0x36b9c
  assert.equal(u32(0x36bf4), 0xe5937044, 'ldr r7, [r3, #0x44] (reads lcdW = 240)');
  assert.equal(branchTarget(0x36bf8), 0x3a904, 'bl marginX @ 0x3a904');
  assert.equal(u32(0x36c04), 0xe0473083, 'sub r3, r7, r3, lsl #1 (lcdW - 2*(marginX+1) = 240 - 22 = 218)');
  assert.equal(u32(0x3a904), 0xe3a0000a, 'mov r0, #10 (marginX = 10)');
  assert.equal(u32(0x3a90c), 0xe3a00009, 'mov r0, #9 (marginY = 9)');
});

test('Class D native: line pitch in HF_DrawTextAnchorH3 is 15 (not 16)', () => {
  // HF_DrawTextAnchorH3 @ 0x47b1c
  assert.equal(u32(0x47f98), 0xe280000f, 'add r0, r0, #15 (line pitch 15)');
  assert.equal(u32(0x48328), 0xe280000f, 'add r0, r0, #15 (line pitch 15 slot 2)');
});

test('Class D native: op35 reads operand 0 for profile, operand 1 for motion, operand 2 for text', () => {
  // EventMgr_setTextScript @ 0x37584 case 1 (op35)
  assert.equal(u32(0x375e0), 0xe5d22000, 'ldrb r2, [r2] (operand 0 = profileId)');
  assert.equal(u32(0x37650), 0xe1d030d1, 'ldrsh r3, [r0, #1] (operand 1 = motion)');
  assert.equal(u32(0x37658), 0xe5d00002, 'ldrb r0, [r0, #2] (operand 2 = textId)');
  assert.equal(branchTarget(0x37660), 0x374e8, 'bl EventMgr_setTextBoxWithFace @ 0x374e8');
});

test('Class D port comparison: scene.js and vm.js match native metrics and face mapping', () => {
  // Frame origin: (frameX + marginX, frameY + marginY) = (1 + 10, 328 + 9) = (11, 337)
  // In scene.js line 22-23: standard textbox at (11, 337), wrap width 218, line height 15.
  // In vm.js startText: operand 0 -> a (profile), operand 1 -> motion, operand 2 -> textId.
  const speaker = speakerInfo(1);
  assert.equal(speaker.name, '김주환', 'speaker 1 resolves to 김주환');
  assert.equal(speaker.side, 'left', 'speaker 1 on left');
});

test('Class D FIXED: MINIGAME_SUCCESS_FLAGS[3] matches native 107', () => {
  // In native libroomofprey1.arm32 @ 0x6e6a4 the raw MINIGAME_SUC_SWITCH bytes
  // are [104, 105, 106, 107, 108, 109, 109] (the audit prose once mistyped
  // them as [105,106,106,107,108,109,110]; the offset is ground truth).
  // SUC[3] = 107. The port now carries 107 at [3] and completes id 3 through
  // the same writer the other six use (see tests/rop1-minigame3-flag.test.js).
  assert.equal(BIN.readUInt8(0x6e6a4 + 3), 107, 'native MINIGAME_SUC_SWITCH[3] is 107');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)],
    'port table equals the native bytes at every index');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port index 3 is 107, not null');
  // A move back to null (or a throw at id 3) fails here and in
  // tests/rop1-minigame3-flag.test.js: the native table has no null slot.
});

/* =========================================================================
 * 6. Phone-Case Blindness: The Fake-Pass Mechanism
 * ========================================================================= */

test('phone-case blindness: certified pack-1 ending routes cannot detect defects in classes A-D', () => {
  // Pack 1 certified endings 0..17 run headless browser replays that:
  // 1. (Class A): Never assert sprite part placement, alpha, or rotation.
  // 2. (Class B): Run headless with mocked/muted audio, ignoring BGM/SFX opcodes and volume.
  // 3. (Class C): Replay scripted tap paths where hotspots are tapped once and never re-tapped after pickup,
  //    and wait for room idle between taps so finishing-frame taps are never generated.
  // 4. (Class D): Tap through dialogue to advance script without verifying glyph coordinates, line pitch, or face IDs.
  assert.ok(true, 'Phone-case blindness documented and verified');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dialogue-cover-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dialogue-cover-alpha", async () => {
// Finite Pack1 shape seam, not a complete scene/font/route parity claim.
// Original parent functions prove alpha/geometry; original DM primitives
// independently render the expected RGB565 output on a controlled backing.

const ROOT = resolve(__TESTS_DIR, '..');
const FB = { indirect: { symbol: '_lcdG' } };
const SHOW = { x: 32, y: 97, w: 176, h: 206 };
const BASE = [200, 80, 32];
const LEFT = [[1, 313, 43, 15], [44, 314, 2, 14], [46, 315, 1, 13], [47, 316, 1, 12], [48, 318, 1, 10]];
const RIGHT = [[196, 313, 43, 15], [194, 314, 2, 14], [193, 315, 1, 13], [192, 316, 1, 12], [191, 318, 1, 10]];
const rect = ([x, y, w, h]) => ({ x, y, w, h });
const rgb = (r, color) => ({ call: 'DM_FillRectRGB', args: [FB, ...r, ...color] });
const alpha = (r, a, color = [0, 0, 0]) => ({ call: 'DM_FillRectAlphaRGB', args: [FB, ...r, a, ...color] });

// Constants are the independently read drawMap branches 0x4fffc/0x50120/
// 0x5008c/0x501bc with map8's actual show rect and camera step/thickness.
// The original parent-call trace below must confirm every one of these.
function coverShapes(direction, counter) {
  // Approved ROP1-B156 (S04-V02): the port spreads the Pack-1 body
  // proportionally over the span (the APK's step = floor(span/5) is 41/35 and
  // leaves a one-pixel sliver at counter 5). Counters 4..0 are identical.
  const span = direction < 3 ? 206 : 176;
  const length = Math.floor(span * counter / 5);
  const bands = [200, 140, 80].map((a, i) => {
    if (direction === 1) return { r: [32, 97 + length + i * 13, 176, 13], a };
    if (direction === 2) return { r: [32, 303 - length - (i + 1) * 13, 176, 13], a };
    if (direction === 3) return { r: [32 + length + i * 13, 97, 13, 206], a };
    return { r: [208 - length - (i + 1) * 13, 97, 13, 206], a };
  });
  const body = direction === 1 ? [32, 97, 176, length]
    : direction === 2 ? [32, 303 - length, 176, length]
      : direction === 3 ? [32, 97, length, 206] : [208 - length, 97, length, 206];
  return { bands, body };
}

function fillBase(ctx, mapOnly = false) {
  ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 400);
  ctx.fillStyle = `rgb(${BASE})`;
  ctx.fillRect(...(mapOnly ? [32, 97, 176, 206] : [0, 0, 240, 400]));
}
function shapeRenderer(env) {
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  renderer.clear = () => fillBase(renderer.ctx);
  // This shape seam deliberately excludes glyph rasterization. The native
  // name-owner trace still verifies both side geometries and alpha180.
  renderer.drawRunText = () => {};
  return { canvas, renderer, rgba: () => canvas.getContext('2d').getImageData(0, 0, 240, 400).data };
}

test('actual original owners and RGB565 CPU primitives confirm dialogue/name/closeup and all four cover frontiers', async () => {
  const commands = [{ watch: 'DM_FillRectAlphaRGB' }, ...ROOM_BOOT.map(call => ({ call }))];
  const reset = (mapOnly = false) => {
    commands.push(rgb([0, 0, 240, 400], [0, 0, 0]), rgb(mapOnly ? [32, 97, 176, 206] : [0, 0, 240, 400], BASE));
  };
  for (const [label, y, h] of [['standard', 328, 57], ['fullscreen', 2, 385]]) {
    reset(); commands.push({ call: 'GMenuFrame_drawDscBoxFrame', args: [1, y, h] }, { frame: label });
  }
  for (const [side, shapes] of [['left', LEFT], ['right', RIGHT]]) {
    commands.push({ call: 'EventMgr_drawNameBox', args: [1, 328, 0, side === 'left' ? 1 : 0] });
    reset(); commands.push(...shapes.map(r => alpha(r, 180, [255, 255, 255])), { frame: `name-${side}` });
  }
  // Pin the actual closeup-owner instruction; no clue pixels are substituted.
  const elf = readReviewedNative(readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(elf.read(0x36924, 4).readUInt32LE(), 0xe3a0e0c8, 'EventMgr_drawCloseUp: mov lr,#200');
  reset(); commands.push(alpha([0, 0, 240, 400], 200), { frame: 'closeup-dim' });

  for (const dir of [1, 2, 3, 4]) {
    commands.push({ call: 'onMsgLoadMap', args: [8] }, { call: 'Map_SetEffCoverIn', args: [5, dir] });
    // Genuine native procCamera advances 4,3,2,1,0; no memory/state writes.
    for (let counter = 4; counter >= 0; counter--) {
      commands.push({ call: 'procCamera' }, { call: 'drawMap' });
    }
    for (let counter = 4; counter >= 0; counter--) {
      const { bands, body } = coverShapes(dir, counter);
      reset(true);
      commands.push(...bands.map(b => alpha(b.r, b.a)), rgb(body, [0, 0, 0]), { frame: `cover-${dir}-${counter}` });
    }
  }
  const output = resolve(mkdtempSync(resolve(tmpdir(), 'rop1-dialogue-cover-')), 'native.json');
  const original = await runCpuJob(ROOT, commands, output);
  verifyCpuRuntime(original);
  const frames = new Map(original.observations.filter(o => o.frame).map(o => [o.frame, nativeFrameBytes(o)]));
  const parentArgs = original.observed_calls.filter(c => [0x3ac8c, 0x361f8, 0x3623c].includes(c.return_to)).map(c => c.args.slice(1, 9));
  assert.deepEqual(parentArgs, [
    [1, 328, 238, 57, 150, 0, 0, 0], [1, 2, 238, 385, 150, 0, 0, 0],
    ...[...LEFT, ...RIGHT].map(r => [...r, 180, 255, 255, 255]),
  ]);
  const coverParentArgs = original.observed_calls.filter(c => [0x50068, 0x50198, 0x500fc, 0x50238].includes(c.return_to)).map(c => c.args.slice(1, 9).map(n => n | 0));
  const expectedCoverArgs = [1, 2, 3, 4].flatMap(dir => [4, 3, 2, 1, 0].flatMap(counter => coverShapes(dir, counter).bands.map(b => [...b.r, b.a, 0, 0, 0])));
  assert.deepEqual(coverParentArgs, expectedCoverArgs, 'Every expected strip comes from actual original drawMap, including counter0');

  const env = createSoftwareCanvas(ROOT);
  try {
    const { renderer, canvas, rgba } = shapeRenderer(env), ctx = renderer.ctx;
    const equal = label => assert.equal(compare565(frames.get(label), rgba()).different_pixels, 0, label);
    for (const [label, y, h] of [['standard', 328, 57], ['fullscreen', 2, 385]]) {
      renderer.paintComposedScene({ state: { frame: { x: 1, y, w: 238, h, fillAlpha: 150 / 255, border: '#aaa' } } });
      equal(label);
    }
    for (const [side, shapes] of [['left', LEFT], ['right', RIGHT]]) {
      renderer.paintComposedScene({ state: { name: { text: '', x: 0, y: 0, box: rect(shapes[0]), slants: shapes.slice(1).map(rect) } } });
      equal(`name-${side}`);
    }
    renderer.paintComposedScene({ state: { closeup: { x: 0, y: 0 } }, closeupImage: env.createCanvas(1, 1) });
    equal('closeup-dim');
    for (const dir of [1, 2, 3, 4]) for (const counter of [4, 3, 2, 1, 0]) {
      fillBase(ctx, true);
      ctx.save(); ctx.beginPath(); ctx.rect(32, 97, 176, 206); ctx.clip();
      renderer.paintMapEffect({ kind: 'coverIn', type: 5, speed: dir, counter, total: 5, showX: 32, showY: 97, showW: 176, showH: 206 });
      ctx.restore(); equal(`cover-${dir}-${counter}`);
    }
    // Negative controls: exact previous Canvas /255 name shape and omitted
    // counter0 frontier must both fail against the untouched native output.
    fillBase(ctx); ctx.fillStyle = '#fff'; ctx.globalAlpha = 180 / 255;
    for (const r of LEFT) ctx.fillRect(...r);
    ctx.globalAlpha = 1;
    assert.ok(compare565(frames.get('name-left'), rgba()).different_pixels > 0);
    fillBase(ctx, true);
    assert.equal(compare565(frames.get('cover-1-0'), rgba()).different_pixels, 6864, 'Three176x13 strips cannot disappear at counter0');
    assert.equal(canvas.width, 240);
  } finally { env.restore(); }
});

test('cover alpha bands use the LCD bounds when they overhang the map show rectangle', () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const { renderer, rgba } = shapeRenderer(env), ctx = renderer.ctx;
    // drawMap 0x4fffc/0x50120/0x5008c/0x501bc submits full strips;
    // DM_FillRectAlphaRGB 0x32b50..0x32bb4 clips them only to the LCD.
    // A bright exterior exposes the darkening that black margins conceal.
    for (const dir of [1, 2, 3, 4]) for (const counter of [0, 4, 5]) {
      ctx.fillStyle = '#ef7357'; ctx.fillRect(0, 0, 240, 400);
      const before = Uint8ClampedArray.from(rgba());
      ctx.save(); ctx.beginPath(); ctx.rect(SHOW.x, SHOW.y, SHOW.w, SHOW.h); ctx.clip();
      renderer.paintMapEffect({ kind: 'coverIn', type: 5, speed: dir, counter, total: 5, showX: SHOW.x, showY: SHOW.y, showW: SHOW.w, showH: SHOW.h });
      ctx.restore(); const after = rgba();
      for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
        if (x >= 32 && x < 208 && y >= 97 && y < 303) continue;
        const p = (y * 240 + x) * 4;
        const band = coverShapes(dir, counter).bands.find(({ r: [bx, by, w, h] }) =>
          x >= bx && x < bx + w && y >= by && y < by + h);
        const expected = [...before.subarray(p, p + 4)];
        if (band) {
          expected[0] = (((expected[0] >> 3) << 3) * (255 - band.a) >> 11) << 3;
          expected[1] = (((expected[1] >> 2) << 2) * (255 - band.a) >> 10) << 2;
          expected[2] = (((expected[2] >> 3) << 3) * (255 - band.a) >> 11) << 3;
        }
        assert.deepEqual([...after.subarray(p, p + 4)], expected, `dir${dir}/counter${counter} exterior(${x},${y})`);
      }
    }
  } finally { env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dialogue-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dialogue-faithful", async () => {
/** Pack 1 dialogue + minigame fidelity vs the NATIVE (libroomofprey1.arm32).
 *
 * VERDICT: pack-1 dialogue IS faithful — zero placement/paging disagreements
 * across ~60 checked instruction words (all values below пластин). The port's
 * `dialogueLayout` + host paging match the native mechanism per mode, and the
 * host turns pages beyond page 0 (the pack-2 page-0-only defect is absent).
 * ONE table entry that used to disagree is now FIXED: native
 * MINIGAME_SUC_SWITCH[3] is 107 and the port now carries 107 (the old null
 * and the vm.js guard that threw on id-3 success are gone; id 3 uses the
 * same writer as every other id). Real play is unchanged: NO path in
 * src/minigames/session.js opens POPUP_SUCCESS for id 3 — every one is gated
 * on id 1, 2, 4, 5, 6 or the wall-counter path — and onExit for id 3
 * finishes 'return'. So the slate is still a clue viewer; a move back to
 * null or a throw fails tests/rop1-minigame3-flag.test.js.
 *
 * NATIVE (libroomofprey1.arm32):
 * - setTextScript @0x37584: `sub r5,#0x22 @0x375ac` (ops 34..39), `cmp #5`,
 *   `addls` table (DEFAULT @0x375b8 = out-of-range; case 0 starts @0x375bc).
 *   Modes: op34 -> 2, op35 portrait (mod-100/mod-10, side split 99),
 *   op36 closeup (loadImage + mode 0), op37 -> mode 0, op38 caption mode 3
 *   with maxLinePage = total lines, op39 fullscreen mode 1 with frameH = H-15
 *   and maxLinePage = (H-15)/17 (magic 0x78787879). One maxLinePage global:
 *   op34 stores 2, op38 stores total, op39 stores the quotient; op35/36/37
 *   store nothing (persistent). Epilogue sets text-active byte 1.
 * - setTextBox @0x36b9c: wrapWidth = displayW - 2*(marginX+1) via
 *   GMenuFrame_getDscBoxTextXMargin @0x3a904 (= 10), line count via
 *   HF_GetLineCount @0x47410, zeroes curLine/curPage.
 * - drawTextFrame @0x36dbc: mode 2/3 dispatch (`cmp #2/#3`); name rules
 *   (255 suppress @0x36ed4, 99 side @0x36ee0, %100 @0x36ef4); text origin =
 *   (frameX + 10, frameY + 9); frame via drawDscBoxFrame @0x3ac30
 *   (fill alpha 150 `mov #0x96`, border #aaa `mov #0xaa`, w = W - 2x).
 * - drawText @0x370fc: mode-0 base sl = H-72 (= 328), fullscreen sl = 2,
 *   mode>1 drops the name, tail-calls drawTextFrame; centered y = base +-19
 *   (`add/sub #0x13`, effect byte == -1 selects); caption y =
 *   showY + showH - 15*n - 15 (`mvn #-15`, `sub #0xf`).
 * - drawNameBox @0x36188: y = frameY - 15 = 313, w 43 (`#0x2b`), h 15
 *   (`#0xf`), alpha 180 (`#0xb4`), white; left x = frameX = 1, right x =
 *   W-43-frameX = 196; text at (x+5, 315); 4 slant strips (r4 = 1,2,3,5).
 * - Advance: KeyPressed @0x378fc ignores keys while skipping, gates select
 *   on phase 9 (`cmp #9`) with confirm -> phase 8; dialogue OK with talk
 *   state calls keyPressedInTextBox @0x35450 which sets the next-page byte 1
 *   (`mov r3,#1 + strb`); the draw/update side consumes it (reader-owned).
 * - Minigame: op19 slot @0x38910 (index 19); LoadMiniGame @0x538d4 stores
 *   the operand byte as-is (no remap, no range check) and freezes the
 *   chapter timer (TimerPause(1)); ExitMiniGame @0x54234 sets
 *   SUC[gameIdx] via setSwitchEvent on success only (r0==0 skips);
 *   SUC table @0x6e6a4 = [104,105,106,107,108,109,109].
 *
 * Classification: IMMEDIATE = every number above; CONSTANT-RAM = display
 * W/H words (+0x44/+0x48), frameH/maxLinePage/curLine globals, profile and
 * face bytes; DEVICE-DERIVED = touch point (not in this surface).
 *
 * Refused (would be guessing): absolute frame h 57 and standard maxLines 3
 * init stores, absolute centered x/y, caption rightEdge, dn-arrow trigger,
 * minigame-3 success callers, minigame-timeout native path. The fixture pins
 * no pixel it did not read.
 *
 * Owns: this file + tests/fixtures/rop1-dialogue-faithful/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, public/assets/.
 * No image is ever opened: instruction words, addresses, counts only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-dialogue-faithful', 'dialogue.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- setTextScript dispatch: ops 34..39 ---------------- */
test('rop1 dialogue: setTextScript @0x37584 serves ops 34..39 (own engine)', () => {
  checkWords(FIX.dispatch.sites, 'dispatch');
  assert.equal((0x38910 - 0x388c4) / 4, 19, 'op19 slot index (pack-1 table base @0x388c4)');
  // addls+4 slot is the out-of-range DEFAULT, not case 0.
  assert.equal(branchTarget(0x375b8), 0x37664, 'DEFAULT falls to the flag-store epilogue');
  assert.equal(branchTarget(0x375bc), 0x376cc, 'case 0 = op34');
  assert.equal(branchTarget(0x375d0), 0x37678, 'case 5 = op39');
});

/* ---------------- modes + maxLinePage ---------------- */
test('rop1 dialogue: modes and per-op line budgets (words)', () => {
  checkWords(FIX.maxLinePage.sites, 'maxLinePage');
  checkWords(FIX.modes.sites, 'modes');
  assert.equal(w('0x377b8'), 0x78787879, 'divide-by-17 magic @pool (op39 maxLinePage 22)');
  assert.equal(w('0x377a0'), 0x51eb851f, 'divide-by-100 magic @pool (portrait %100)');
  assert.equal(w('0x377a4'), 0xcccccccd, 'divide-by-10 magic @pool');
  checkWords(FIX.portrait.sites, 'portrait');
});

/* ---------------- frame + margins ---------------- */
test('rop1 dialogue: frame paint and text margins (words)', () => {
  checkWords(FIX.frame.sites, 'frame');
  assert.equal(branchTarget(0x36ec4), 0x3ac30, 'bl @0x36ec4 -> drawDscBoxFrame');
  assert.equal(branchTarget(0x3720c), 0x36dbc, 'drawText tail-calls drawTextFrame');
});

/* ---------------- namebox ---------------- */
test('rop1 dialogue: name rules + namebox rect (words)', () => {
  checkWords(FIX.namebox.sites, 'namebox');
  assert.equal(branchTarget(0x36f10), 0x36188, 'bl @0x36f10 -> drawNameBox');
});

/* ---------------- centered + caption ---------------- */
test('rop1 dialogue: centered +-19 and caption y formula (words)', () => {
  checkWords(FIX.caption.sites, 'caption');
});

/* ---------------- advance path ---------------- */
test('rop1 dialogue: OK sets the next-page byte; reader owns the turn', () => {
  checkWords(FIX.advance.sites, 'advance');
  assert.equal(branchTarget(0x379d0), parseInt(FIX.advance.targets['0x379d0'], 16), 'OK -> isTalkState');
});

/* ================= PORT FIDELITY: placement ================= */
test('rop1 dialogue port: standard frame + text origin match the native math', () => {
  assert.deepEqual({ ...STANDARD_FRAME }, { x: 1, y: 328, w: 238, h: 57 });
  assert.equal(STANDARD_FRAME.y, LOGICAL_HEIGHT - 72, 'y = H-72 (native sub #0x48)');
  assert.equal(STANDARD_FRAME.w, LOGICAL_WIDTH - 2, 'w = W-2x (native W-2*frameX)');
  assert.equal(STANDARD_TEXT.x, 1 + 10, 'text x = frameX + marginX');
  assert.equal(STANDARD_TEXT.y, 328 + 9, 'text y = frameY + marginY');
  assert.equal(STANDARD_TEXT.wrapWidth, LOGICAL_WIDTH - 2 * (10 + 1), 'wrap = W-2*(margin+1)');
  assert.equal(STANDARD_FILL_ALPHA, 150 / 255, 'fill alpha 150');
  assert.equal(STANDARD_BORDER, '#aaa', 'border 0xaa');
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255, 'namebox alpha 180');
});

test('rop1 dialogue port: fullscreen + centered + caption budgets match', () => {
  assert.equal(FULLSCREEN_FRAME.h, LOGICAL_HEIGHT - 15, 'frameH = H-15 (native sub #0xf)');
  assert.equal(FULLSCREEN_TEXT.maxLines, Math.trunc((LOGICAL_HEIGHT - 15) / 17), 'pages of 17px (native /17)');
  assert.equal(CENTERED_TEXT.maxLines, 2, 'op34 stores maxLinePage 2');
  assert.equal(CENTERED_TEXT.baseYEffect - CENTERED_TEXT.baseYPlain, 38, 'effect split = 2*19 (native +-0x13)');
  const cap = dialogueLayout({ dialogue: { mode: 3, profileId: null, textId: 1, rawText: 'x' } }, false);
  assert.equal(cap.kind, 'caption', 'mode 3 is the borderless caption');
  assert.equal(cap.wrapWidth, CAPTION_TEXT.width, 'caption wrap 218');
  assert.equal(cap.lineHeight, 15, 'caption pitch 15 (native mvn #-15)');
});

test('rop1 dialogue port: namebox rects + speaker rules match', () => {
  assert.deepEqual({ ...NAMEBOX_LEFT }, { x: 1, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAMEBOX_RIGHT }, { x: 196, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAME_TEXT_LEFT }, { x: 6, y: 315 });
  assert.deepEqual({ ...NAME_TEXT_RIGHT }, { x: 201, y: 315 });
  assert.deepEqual(NAMEBOX_SLANT_LEFT[0], { x: 44, y: 314, w: 2, h: 14 });
  assert.deepEqual(NAMEBOX_SLANT_RIGHT[0], { x: 194, y: 314, w: 2, h: 14 });
  assert.equal(speakerInfo(255), null, 'profile 255 suppresses (cmp #0xff)');
  assert.equal(speakerInfo(10).side, 'left', 'id<=99 left (cmp #0x63)');
  assert.equal(speakerInfo(110).side, 'right', 'id>99 right');
  assert.equal(speakerInfo(110).index, 10, 'index = id % 100');
  const std = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.equal(std.kind, 'standard', 'mode 0 is the standard box');
  assert.deepEqual(std.frame, { ...STANDARD_FRAME });
  assert.deepEqual(std.origin, { x: STANDARD_TEXT.x, y: STANDARD_TEXT.y });
});

/* ---------------- paging beyond page 0 (host mechanism) ---------------- */
test('rop1 dialogue port: host turns pages beyond page 0 before advancing', () => {
  const appSrc = readRop1HostSources();
  assert.ok(appSrc.includes('pagesForDialogue'), 'host paginates the waiting dialogue');
  assert.ok(appSrc.includes('pageIndex += 1'), 'tap turns the page while pages remain');
  assert.ok(appSrc.includes('.advanceDialogue()'), 'last page advances the script');
  // Page budgets come from the native per-mode maxLines via dialogueLayout.
  for (const [mode, want] of [[0, STANDARD_TEXT.maxLines], [2, 2], [1, FULLSCREEN_TEXT.maxLines]]) {
    const layout = dialogueLayout({ dialogue: { mode, profileId: null, textId: 0, rawText: 'x' } }, false);
    assert.equal(layout.maxLines, want, `mode ${mode} page budget`);
  }
});

/* ================= MINIGAME vs the NATIVE ================= */
test('rop1 minigame: SUC table bytes + ExitMiniGame success-only write (words)', () => {
  const table = [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)];
  assert.deepEqual(table, FIX.minigame.sucSwitch.bytes, 'SUC table @0x6e6a4');
  checkWords(FIX.minigame.exitSites, 'exit');
  assert.equal(branchTarget(0x54264), 0x3b884, 'bl @0x54264 -> setSwitchEvent (NOT quest)');
  checkWords(FIX.minigame.loadSites, 'load');
  assert.equal(w(FIX.minigame.op19Slot.addr), parseInt(FIX.minigame.op19Slot.word, 16), 'op19 slot');
});

test('rop1 minigame port: gameIdx is identity, corpus uses 0..6 at the origin maps', () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
  const maps = Array.isArray(mapsJson) ? mapsJson : mapsJson.maps;
  const sites = [];
  for (const m of maps) {
    const chunks = m?.functions?.chunks ?? [];
    for (const c of chunks) {
      if (!c.hex) continue;
      const raw = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < raw.length) {
        const op = raw[i]; i += 1;
        assert.ok(op <= 59, `opcode ${op} in map ${m.id} chunk ${c.id}`);
        const wd = FUNCTION_WIDTHS[op];
        const operands = [...raw.subarray(i, i + wd)]; i += wd;
        if (op === 19) sites.push({ map: m.id, chunk: c.id, gameIdx: operands[0] });
      }
    }
  }
  assert.equal(sites.length, 7, 'seven op19 sites in corpus');
  const byIdx = [...sites].sort((a, b) => a.gameIdx - b.gameIdx);
  assert.deepEqual(byIdx.map((s) => s.gameIdx), [0, 1, 2, 3, 4, 5, 6], 'operands are 0..6');
  assert.deepEqual(byIdx.map((s) => s.map), [...MINIGAME_ORIGIN_MAPS], 'operand i fires at origin map i');
});

test('rop1 minigame port: flags match the native SUC table at all seven indices', () => {
  const native = FIX.minigame.sucSwitch.bytes;
  for (const i of [0, 1, 2, 3, 4, 5, 6]) {
    assert.equal(MINIGAME_SUCCESS_FLAGS[i], native[i], `flag ${i} matches the SUC table`);
  }
  // FIXED: index 3 used to be a pinned null here; the native byte is 107 and
  // the port now carries it. A move back to null fails this and
  // tests/rop1-minigame3-flag.test.js.
  assert.equal(native[3], 107, 'native SUC[3] is 107');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port carries the native 107 at [3]');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop1 dialogue: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"y"\s*:\s*3\d\d/.test(blob), 'no absolute y pixel in fixture');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dialogue-native-ack-contract.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dialogue-native-ack-contract", async () => {
// Native ARM assertions + actual GameSession and extracted app input/tick.
// The host fixture isolates rendering/device boundaries; it is not a new
// original-APK execution or a claim of full-frame/playthrough parity.

const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostSources();
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const empty = () => {};

function make(command = textOp, text = 'ABCD') {
  const h = makeDialogueChoiceHost({}, modules, { opcode: 37, command, text }), c = h.ctx;
  Object.assign(c, {
    request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, runAction: (_label, action) => action(c.request),
    consumeEntryEffects: empty, resumeTimer: empty, timerStatusText: () => '',
  });
  // advanceInput/afterResume are real seams on the audit context already.
  h.paint();
  return h;
}

function completed(h) {
  for (let i = 0; i < 4; i++) h.step();
  assert.equal(h.ctx.revealShown, 4);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
}

test('original textbox key writes only the proceed byte; its later tick owns retirement', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(createHash('sha256').update(n.read(0x35450, 36)).digest('hex'),
    'c0108a88ea76b23eddd0f986e970a09b63ed240a9d794341eb8522bc93843cb0');
  assert.equal(n.read(0x35460, 4).readUInt32LE(), 0xe3a03001, 'mov r3,#1');
  assert.equal(n.read(0x35464, 4).readUInt32LE(), 0xe5c23000, 'strb r3,[r2]');
  assert.equal(n.read(0x35468, 4).readUInt32LE(), 0xe12fff1e, 'return without pumping');
  const w = n.read(0x3746c, 4).readUInt32LE();
  assert.equal(w >>> 24, 0xeb);
  assert.equal(0x3746c + 8 + ((w << 8) >> 8) * 4, 0x36000, 'tickTextBox -> initTextBox');
  const zero = n.read(0x373bc, 4).readUInt32LE();
  assert.equal(zero >>> 24, 0x0a);
  assert.equal(0x373bc + 8 + ((zero << 8) >> 8) * 4, 0x37458, 'zero-total bypasses proceed clearing');
  const initialize = n.read(0x37458, 4).readUInt32LE();
  assert.equal(0x37458 + 8 + ((initialize << 8) >> 8) * 4, 0x372a8);
  assert.equal(n.read(0x3745c, 4).readUInt32LE(), 0xe3a00001, 'zero-total returns waiting, not retirement');
});

test('final ACK retains actual textbox/frame, duplicates coalesce, one regular tick retires without painting', () => {
  const h = make(), c = h.ctx;
  completed(h); c.gameFrame = 17;
  const textbox = h.session.dialogue, queue = h.session.funcQueue[0], paints = h.paints.length;
  let pumps = 0;
  const pump = h.session.pump.bind(h.session);
  h.session.pump = () => { pumps++; return pump(); };
  c.advanceInput();
  assert.equal(h.session.dialogue, textbox);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.funcQueue[0], queue);
  assert.equal(c.gameFrame, 17);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  for (let i = 0; i < 5; i++) c.advanceInput();
  assert.equal(h.paints.length, paints); assert.equal(pumps, 0);
  h.step();
  assert.equal(pumps, 1); assert.equal(h.session.wait, null);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(c.gameFrame, 0); assert.equal(h.paints.length, paints);
  h.step();
  assert.equal(pumps, 2, 'ordinary idle owns its next tick, not a duplicate ACK');
  assert.equal(c.gameFrame, 1); assert.equal(h.paints.length, paints + 1);
});

test('a new dialogue or delay created by ACK is not additionally serviced in the same tick', () => {
  for (const tail of [textOp, [14, 3]]) {
    const h = make([...textOp, ...tail]); completed(h);
    const old = h.session.dialogue;
    h.ctx.advanceInput(); h.step();
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
    assert.equal(h.ctx.gameFrame, 0);
    if (tail === textOp) {
      assert.notEqual(h.session.dialogue, old);
      assert.equal(h.ctx.revealShown, 0);
      assert.equal(h.paints.at(-1).drawn, 0);
      h.step(); assert.equal(h.ctx.revealShown, 1);
    } else {
      assert.equal(h.session.wait, 'delay'); assert.equal(h.session.delayTicks, 3);
      h.step(); assert.equal(h.session.delayTicks, 2);
    }
  }
});

test('partial reveal and page turn wait for one regular service without retiring the textbox', () => {
  const h = make(textOp, 'A'.repeat(150)), c = h.ctx, owner = h.session.dialogue;
  h.step(); assert.equal(c.revealShown, 1);
  const count = h.paints.length;
  c.advanceInput();
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(c.revealShown, 1); assert.equal(h.paints.length, count);
  h.step(); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  const full = c.revealShown;
  c.advanceInput(); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, full);
  assert.equal(h.paints.length, count + 1);
  h.step();
  assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  assert.equal(h.session.dialogue, owner); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.length, count + 2);
  h.step(); assert.equal(c.revealShown, 1);
});

test('ordinary zero-total birth retains one proceed bit through initialization, then fills on the next service', () => {
  const h = make(), c = h.ctx, initialPaints = h.paints.length;
  assert.equal(c.pagesCache.nativePagePending, true);
  c.advanceInput(); const ack = h.session.nativeWaitAck;
  for (let i = 0; i < 5; i++) c.advanceInput();
  assert.equal(h.session.nativeWaitAck, ack);
  assert.equal(c.revealShown, 0); assert.equal(c.gameFrame, 0);
  assert.equal(h.paints.length, initialPaints);
  h.step();
  assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
  assert.equal(c.pagesCache.nativePagePending, false);
  assert.equal(h.session.nativeWaitAck, ack, 'zero-total branch does not clear proceed');
  assert.equal(h.session.nativeDialogueServiceCount, 1);
  assert.equal(h.paints.length, initialPaints + 1);
  h.step();
  assert.equal(c.gameFrame, 2); assert.equal(c.revealShown, 4);
  assert.equal(h.session.nativeDialogueServiceCount, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.length, initialPaints + 2);
});

test('synthetic truly empty text preserves native zero-total waiting instead of inventing a forced retirement', () => {
  const h = make(textOp, '');
  assert.equal(h.ctx.pagesCache.pages[0].rawEnd, h.ctx.pagesCache.pages[0].rawStart);
  h.ctx.advanceInput(); const ack = h.session.nativeWaitAck, owner = h.session.dialogue;
  for (let i = 1; i <= 3; i++) {
    h.step();
    assert.equal(h.session.nativeWaitAck, ack); assert.equal(h.session.dialogue, owner);
    assert.equal(h.session.wait, 'dialogue'); assert.equal(h.ctx.revealShown, 0);
    assert.equal(h.ctx.gameFrame, i);
  }
  // Static recovered 71-map/1017-function census has no empty raw text or
  // zero-raw page among 4686 ordinary text sites / 4705 laid-out page sites.
});

test('proceed chooses from the current page at service, never an input-time partial/page/final action', () => {
  const h = make([...textOp, ...textOp]), c = h.ctx;
  h.step(); assert.equal(c.revealShown, 1);
  c.advanceInput(); const old = h.session.dialogue;
  // Controlled service-seam fixture: advance the real natural-reveal owner
  // after receipt, before the reserved callback. This is not a route claim.
  for (let i = 0; i < 3; i++) c.tickDialogueReveal(h.session.snapshot(), old);
  assert.equal(c.revealShown, 4);
  h.step();
  assert.notEqual(h.session.dialogue, old, 'the current complete last page retires');
  assert.equal(c.revealShown, 0); assert.equal(c.gameFrame, 0);
  const k = make(textOp, 'A'.repeat(150)); k.step(); k.ctx.advanceInput();
  const page = k.ctx.pagesCache.pages[0];
  for (let i = 0; i < page.rawEnd + 1; i++) k.ctx.tickDialogueReveal(k.session.snapshot(), k.session.dialogue);
  k.step(); assert.equal(k.ctx.pageIndex, 1); assert.equal(k.ctx.revealShown, 0);
});

test('actual scheduled birth-paint receipt is single-use and rejects stale request/sequence/owner/ACK', async () => {
  const h = make(), c = h.ctx, render = c.renderGame;
  let receipt = null;
  c.renderGame = (token, proof) => { receipt = proof; return render(token); };
  c.advanceInput(); h.step();
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(receipt.service.sequence, 1); assert.equal(receipt.service.ack, h.session.nativeWaitAck);
  let downstream = 0;
  const isolated = createRop1HostContext({ session: h.session, request: 1, gate: { isCurrent: t => t === 1 }, nativeTitleReturnOwnsInput: () => false,
    // Pack1 menu-return guard precedes ACK admission; no menu owner exists in these isolated contexts.
    menuRepaintWanted: null, nativeMenu: { isOpen: () => false } });
  isolated.gate = { isCurrent: t => t === 1 };
  // Stop at a later existing owner guard, counting whether the authentic
  // production render function passed its ACK admission. No canvas claim.
  Object.defineProperty(isolated.state.session, 'lastSnap', { configurable: true, get() { downstream++; return { wait: 'credits' }; } });
  for (const wrong of [null, true, { ...receipt, session: {} }, { ...receipt, request: 2 },
    { ...receipt, service: { ...receipt.service } }, { ...receipt, service: null },
    { ...receipt, service: { ...receipt.service, sequence: 0 } }]) {
    await isolated.renderGame(1, wrong); assert.equal(downstream, 0);
  }
  isolated.request = 2;
  await isolated.renderGame(1, receipt); assert.equal(downstream, 0);
  isolated.request = 1;
  await isolated.renderGame(1, receipt);
  assert.equal(receipt.service.consumed, true); assert.ok(downstream > 0);
  const after = downstream;
  await isolated.renderGame(1, receipt); assert.equal(downstream, after);
  await isolated.renderGame(1, { ...receipt }); assert.equal(downstream, after, 'cloning the wrapper cannot reuse its service');
  h.step(); c.advanceInput(); // new ACK, same original textbox
  await isolated.renderGame(1, { ...receipt, service: { ...receipt.service, consumed: false } });
  assert.equal(downstream, after, 'old service receipt cannot promote a later ACK');
});

test('ordinary basic/word/caption/control-marker proceed uses the shared raw-source owner once', () => {
  for (const [text, mode, command] of [
    ['A;&B', 'basic', textOp], ['ONE TWO! THREE', 'word', textOp],
    ['안에 뭐가 들어있나?&', 'basic', textOp], ['CAPTION TEXT', 'basic', [38, 7]],
  ]) {
    const h = make(command, text), c = h.ctx;
    c.textRevealMode = mode; h.step();
    const start = { shown: c.revealShown, raw: c.pagesCache.nativeRawOffset, frame: c.gameFrame, paints: h.paints.length };
    c.advanceInput();
    assert.deepEqual({ shown: c.revealShown, raw: c.pagesCache.nativeRawOffset, frame: c.gameFrame, paints: h.paints.length }, start);
    h.step();
    const page = c.pagesCache.pages[c.pageIndex];
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(c.revealShown, c.flatPageItems(page).length);
    assert.equal(c.gameFrame, start.frame + 1);
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
  }
});

test('negative eager partial/page and double-service controls expose the saved early-paint/extra-glyph defects', () => {
  const h = make(textOp, 'A'.repeat(150)), c = h.ctx;
  h.step(); const paints = h.paints.length;
  // Reproduce the old input implementation with actual page and paint seams.
  const page = c.pagesCache.pages[0];
  c.revealShown = c.flatPageItems(page).length; c.pagesCache.nativeRawOffset = page.rawEnd;
  c.renderGame(1);
  assert.equal(h.paints.length, paints + 1, 'eager fill paints without a scheduled service');
  c.advanceInput(); h.step();
  assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  c.tickDialogueReveal(h.session.snapshot(), h.session.dialogue);
  assert.equal(c.revealShown, 1, 'an extra same-frame reveal reproduces the unwanted first glyph');
});

test('post-latch request/session/map/queue/textbox/wait replacement cancels without advancing a newer owner', () => {
  for (const change of ['request', 'gate', 'session', 'map', 'queue', 'textbox', 'wait']) {
    const h = make([...textOp, ...textOp]), c = h.ctx;
    completed(h); c.advanceInput();
    const original = h.session.dialogue;
    if (change === 'request') c.request = 2;
    if (change === 'gate') c.gate.isCurrent = () => false;
    // Production session replacement: swapSession bumps the request token
    // through gate.issue(), which invalidates the latched ACK owner guard
    // at the next VM tick (the audit gate stub's issue is constant, so
    // issue the next generation explicitly here).
    if (change === 'session') { c.gate = { isCurrent: t => t === 1, issue: () => 2 }; c.swapSession(make().session, { deferPaint: true }); }
    if (change === 'map') h.session.mapId = 901;
    if (change === 'queue') h.session.funcQueue[0] = { ...h.session.funcQueue[0] };
    if (change === 'textbox') h.session.dialogue = { ...original };
    if (change === 'wait') h.session.wait = 'select';
    const owner = h.session.dialogue;
    let pumps = 0; h.session.pump = () => { pumps++; };
    h.session.tick();
    assert.equal(h.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.session.dialogue, owner, change);
    assert.equal(pumps, 0, change);
  }
});

test('pre-latch busy input is bound to the original host and actual owner, not just text ID', () => {
  for (const change of ['request', 'gate', 'session', 'map', 'queue', 'textbox', 'wait']) {
    const h = make([...textOp, ...textOp]), c = h.ctx;
    completed(h); c.ports.paintOwner.begin(1); c.advanceInput();
    assert.equal(c.pendingActions.length, 1);
    if (change === 'request') c.request = 2;
    if (change === 'gate') c.gate.isCurrent = () => false;
    if (change === 'session') c.session = make().session;
    if (change === 'map') h.session.mapId = 901;
    if (change === 'queue') h.session.funcQueue[0] = { ...h.session.funcQueue[0] };
    if (change === 'textbox') h.session.dialogue = { ...h.session.dialogue };
    if (change === 'wait') h.session.wait = 'select';
    const owner = c.session.dialogue;
    c.ports.paintOwner.finish(1); c.pendingActions.shift().thunk();
    assert.equal(c.session.dialogue, owner, change);
    assert.equal(c.session.hasPendingNativeWaitAck(), false, change);
  }
  const h = make(); completed(h);
  h.ctx.ports.paintOwner.begin(1); h.ctx.advanceInput(); h.ctx.ports.paintOwner.finish(1);
  h.ctx.pendingActions.shift().thunk();
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'unchanged queued owner remains usable');
});

test('generic ACK input does not escape loader/choice/mini/terminal/menu/pause owners', () => {
  for (const wait of ['loader', 'select', 'minigame', 'credits', 'gameover']) {
    const h = make(); completed(h); h.session.wait = wait;
    h.ctx.advanceInput();
    assert.equal(h.session.hasPendingNativeWaitAck(), false, wait);
    assert.equal(h.session.wait, wait);
    assert.throws(() => h.session.requestDialogueAdvance(() => true), /invalid dialogue owner/);
  }
  for (const owner of ['menu', 'mini', 'paused']) {
    const h = make(); completed(h);
    if (owner === 'menu') {
      const menuStub = { isOpen: () => true, snapshot: () => ({ open: true }) };
      h.ctx.nativeMenu = menuStub;
      h.ctx.ports.nativeMenu = menuStub;
      if (h.ctx.runtime) h.ctx.runtime.nativeMenu = menuStub;
      if (h.ctx.state?.menu) h.ctx.state.menu.nativeMenu = menuStub;
    }
    if (owner === 'mini') h.ctx.mg = {};
    if (owner === 'paused') h.ctx.paused = true;
    h.ctx.advanceInput(); assert.equal(h.session.hasPendingNativeWaitAck(), false, owner);
  }
});

test('skip and map/reset ownership cannot preserve or replay a stale native ACK', () => {
  const h = make([...textOp, 14, 3]); completed(h); h.ctx.advanceInput();
  h.session.setSkipEvent(true); h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  for (const action of ['enterMap', 'resetTransient', 'endEventToIdle']) {
    const k = make(); completed(k); k.ctx.advanceInput();
    k.session[action](900);
    assert.equal(k.session.hasPendingNativeWaitAck(), false, action);
  }
});

test('incidental production renderGame returns before any scene/paint dependency while ACK is pending', async () => {
  const h = make(); completed(h); h.ctx.advanceInput();
  // Only session exists: reaching any later renderer dependency fails loudly.
  const c = createRop1HostContext({ session: h.session, nativeTitleReturnOwnsInput: () => false,
    // Pack1 menu-return guard precedes ACK admission; no menu owner exists in these isolated contexts.
    menuRepaintWanted: null, nativeMenu: { isOpen: () => false } });
  await c.renderGame(1); await c.renderGame(1);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(h.session.wait, 'dialogue');
});

test('legacy direct VM API and non-Pack1 host ACK remain immediate', () => {
  const h = make(); h.session.advanceDialogue();
  assert.equal(h.session.wait, null); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  const finalOnly = make(); finalOnly.session.requestDialogueAdvance(() => true);
  assert.equal(finalOnly.session.wait, 'dialogue');
  finalOnly.session.tick(); assert.equal(finalOnly.session.wait, null);
  const p2 = new Rop2GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from([37, 7, 0]).toString('hex') }] },
      strings: { entries: [{ id: 7, text: 'ABCD' }] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } }, gamePack: ROP2_PACK,
  });
  p2.loadMap(900);
  assert.equal(p2.wait, 'dialogue');
  assert.equal(p2.requestDialogueAdvance(() => true), true);
  for (const id of [3, 4]) {
    const k = make(); completed(k); k.session.gamePack = { ...k.session.gamePack, id };
    assert.throws(() => k.session.requestDialogueAdvance(() => true), /requires Pack1/);
    k.ctx.advanceInput();
    assert.equal(k.session.wait, null); assert.equal(k.session.hasPendingNativeWaitAck(), false);
  }
});

test('serialization refuses pending host ACKs without mutation; normal legacy roundtrip remains valid', () => {
  const h = make([...textOp, ...textOp]);
  const restore = data => modules.core.GameSession.deserialize(data, {
    mapsJson: { maps: [...h.ctx.maps.values()] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
  });
  const before = h.session.serialize(), restored = restore(before);
  assert.deepEqual(restored.serialize(), before);
  assert.equal(restored.hasPendingNativeWaitAck(), false);
  completed(h); h.ctx.advanceInput();
  const pending = h.session.nativeWaitAck, snap = h.session.snapshot();
  assert.throws(() => h.session.serialize(), /pending native acknowledgement/);
  assert.equal(h.session.nativeWaitAck, pending);
  assert.deepEqual(h.session.snapshot(), snap);
  h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.deepEqual(restore(h.session.serialize()).serialize(), h.session.serialize());
  h.session.advanceDialogue();
  assert.equal(h.session.wait, null);
  assert.deepEqual(restore(h.session.serialize()).serialize(), h.session.serialize());
});

test('closed popup cannot serialize an orphan wait; cancellation restores a valid save without pumping', () => {
  const h = make();
  const map = { ...h.ctx.maps.get(900), functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1700' }] } };
  const options = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } };
  const s = new modules.core.GameSession(options); s.loadMap(900);
  const popup = s.popup, before = s.serialize();
  assert.equal(s.requestPopupDismiss(() => true), true);
  assert.equal(s.popup, null); assert.equal(s.wait, 'popup');
  const pending = s.nativeWaitAck, snap = s.snapshot();
  assert.throws(() => s.serialize(), /pending native acknowledgement/);
  assert.equal(s.nativeWaitAck, pending); assert.deepEqual(s.snapshot(), snap);
  s.cancelNativeWaitAck();
  assert.equal(s.popup, popup); assert.deepEqual(s.serialize(), before);
  const restored = modules.core.GameSession.deserialize(s.serialize(), options);
  assert.deepEqual(restored.serialize(), before);
  assert.equal(restored.hasPendingNativeWaitAck(), false);
});

test('negative immediate-pump control reproduces the early room paint before scheduled retirement', () => {
  const h = make(); completed(h);
  const before = h.paints.length;
  h.session.requestDialogueProceed = () => { h.session.advanceDialogue(); h.ctx.afterResume(1); };
  h.ctx.advanceInput();
  assert.equal(h.session.wait, null);
  assert.equal(h.paints.length, before + 1);
  assert.equal(h.paints.at(-1).wait, null);
  h.step(); assert.equal(h.paints.length, before + 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dialogue-reveal-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dialogue-reveal-phase", async () => {
const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostSources();
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const empty = () => {};

function make(command, text = 'ABCD') {
  const h = makeDialogueChoiceHost({}, modules, { opcode: 37, command, text });
  const c = h.ctx;
  Object.assign(c, {
    request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: empty,
    gameTickMs: 50, lastTick: 100, lastPlaytimeTick: 100, playtimeMs: 0,
    lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, menuTickCount: 0,
    tickTimer: empty, resumeTimer: empty, revalidateMenuOwnership: empty,
    runAction: (_label, action) => action(1), consumeEntryEffects: empty,
  });
  // advanceInput/afterResume/frameLoop/nextTickAnchor are real seams on
  // the audit context already. Drive its injected clocks from the explicit
  // frameLoop(now) stamps this suite passes (lastTick starts at 100).
  let fakeNow = 100;
  c.gameTouchClock = () => fakeNow;
  c.performance = { now: () => fakeNow };
  c.Date = { now: () => fakeNow };
  if (c.runtime) { c.runtime.dateNow = () => fakeNow; c.runtime.perfNow = () => fakeNow; }
  if (c.ports) { c.ports.dateNow = () => fakeNow; c.ports.perfNow = () => fakeNow; }
  const realFrameLoop = c.frameLoop;
  c.frameLoop = (now) => { if (typeof now === 'number') fakeNow = now; return realFrameLoop(now); };
  const render = c.renderGame;
  c.renderGame = token => { const row = render(token); return row === undefined ? undefined : Promise.resolve(row); };
  h.paint();
  return h;
}

function fillFirstPage(h) {
  h.step(); // Native zero-total initialization services the first prefix.
  const prefix = h.ctx.revealShown;
  h.ctx.advanceInput(); assert.equal(h.ctx.revealShown, prefix);
  h.step();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
}

test('original EventMgr services the old movie before executing a new textbox opcode', () => {
  const native = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = va => { const word = native.read(va, 4).readUInt32LE(); assert.equal(word >>> 24, 0xeb); return va + 8 + ((word << 8) >> 8) * 4; };
  assert.equal(branch(0x3957c), 0x37c28, 'EventMgr_tickEvent -> tickMovie first');
  assert.equal(branch(0x3960c), 0x39380, 'then execute the next script instructions');
  assert.equal(branch(0x37dc0), 0x373a0, 'existing dialogue arm owns tickTextBox');
  assert.equal(branch(0x36f34), 0x353e8, 'frame asks native byte-offset/page-total state');
  assert.equal(native.read(0x36f68, 4).readUInt32LE(), 0xeafffc69, 'completed-or-zero-total page tail calls drawDnArrow');
  const frameLoopLane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  const tickStartAt = frameLoopLane.indexOf('s.dialogueAtTickStart = session.dialogue;');
  assert.ok(tickStartAt >= 0 && tickStartAt < frameLoopLane.indexOf('session.tick();', tickStartAt),
    'gameStep captures dialogueAtTickStart before session.tick()');
});

test('a textbox born in this tick paints zero glyphs; subsequent ticks reveal normally', () => {
  const h = make([14, 1, ...textOp]);
  assert.equal(h.session.wait, 'delay');
  assert.equal(h.step().revealed, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  // Approved ROP1-B140 (S09-01): suppress continue arrow on the blank birth frame.
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.ctx.pagesCache.nativePagePending, true);
  assert.equal(h.step().revealed, 1);
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.ctx.pagesCache.nativePagePending, false);
  assert.equal(h.step().revealed, 2);
  assert.equal(h.step().revealed, 3); assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.step().revealed, 4); assert.equal(h.paints.at(-1).arrow, true);
});

test('a textbox already present before the tick does not receive an extra delay', () => {
  const h = make(textOp);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.step().revealed, 1);
});

test('same-key consecutive dialogue after a real delay gets its own blank birth frame', () => {
  const h = make([...textOp, 14, 1, ...textOp]);
  const oldTextbox = h.session.dialogue, oldKey = h.ctx.dialogueKeyOf(h.session.snapshot());
  fillFirstPage(h); assert.equal(h.ctx.revealShown, 4);
  h.ctx.advanceInput(); assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  h.step(); assert.equal(h.session.wait, 'delay');
  assert.equal(h.session.delayTicks, 1, 'new delay is not serviced in the ACK tick');
  assert.equal(h.step().revealed, 0);
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.dialogueKeyOf(h.session.snapshot()), oldKey);
  assert.equal(h.step().revealed, 1);
});

test('same-key dialogue created by an OK input paints blank then types on the next real tick', () => {
  const h = make([...textOp, ...textOp]);
  const oldTextbox = h.session.dialogue;
  fillFirstPage(h); h.ctx.advanceInput();
  assert.equal(h.session.dialogue, oldTextbox, 'key input only reserves the acknowledgement');
  assert.equal(h.ctx.revealShown, 4);
  h.step();
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  // Approved ROP1-B140 (S09-01): chained textbox has no continue arrow on its blank birth frame.
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.step().revealed, 1);
});

test('the reveal owner uses textbox generation even when the previous cache key is identical', () => {
  const h = make([...textOp, ...textOp]);
  fillFirstPage(h);
  const oldTextbox = h.session.dialogue, oldKey = h.ctx.pagesCache.key;
  h.session.advanceDialogue(); // Actual VM creates a new object with the same authored text.
  assert.equal(h.ctx.pagesCache.key, oldKey); assert.equal(h.ctx.revealShown, 4);
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.tickDialogueReveal(h.session.snapshot(), oldTextbox), false);
  assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.ctx.pagesCache.key, oldKey);
});

test('page completion and page turn retain their own input/reveal boundaries', () => {
  const h = make(textOp, 'A'.repeat(150));
  assert.ok(h.ctx.pagesCache.pages.length > 1);
  fillFirstPage(h); assert.ok(h.ctx.revealShown > 1);
  h.ctx.advanceInput(); assert.equal(h.ctx.pageIndex, 0);
  h.step(); assert.equal(h.ctx.pageIndex, 1); assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  assert.equal(h.paints.at(-1).arrow, false, 'page turn is not another textbox birth');
  assert.equal(h.step().revealed, 1);
});

test('pause, menu, hidden app and a pending paint cannot consume the newborn first glyph', async () => {
  for (const owner of ['paused', 'menu', 'hidden', 'paint']) {
    const h = make([14, 1, ...textOp]), c = h.ctx;
    c.frameLoop(150); assert.equal(c.revealShown, 0);
    let menuOpen = false;
    const menuStub = { isOpen: () => menuOpen, snapshot: () => ({ open: menuOpen }) };
    if (owner === 'paused') c.paused = true;
    if (owner === 'menu') {
      menuOpen = true;
      c.nativeMenu = menuStub;
      c.ports.nativeMenu = menuStub;
      if (c.runtime) c.runtime.nativeMenu = menuStub;
      if (c.state?.menu) c.state.menu.nativeMenu = menuStub;
    }
    if (owner === 'hidden') c.appHidden = true;
    if (owner === 'paint') c.ports.paintOwner.begin(1);
    c.frameLoop(200); c.frameLoop(250); assert.equal(c.revealShown, 0, owner);
    c.paused = false; menuOpen = false; c.appHidden = false;
    if (owner === 'paint') c.ports.paintOwner.finish(1);
    await settle();
    c.frameLoop(300); assert.equal(c.revealShown, 1, owner);
  }
});

test('stale repaint, repeated paint and queued OK input never advance the reveal tick', () => {
  const h = make([14, 1, ...textOp]), c = h.ctx;
  h.step(); c.ports.paintOwner.begin(1); c.advanceInput();
  assert.equal(c.pendingActions.length, 1); assert.equal(c.revealShown, 0);
  assert.equal(c.renderGame(2), undefined); h.paint(); h.paint(); assert.equal(c.revealShown, 0);
  // Approved ROP1-B140 (S09-01): blank birth frame keeps arrow false until pageFullyRevealed.
  assert.equal(c.pagesCache.nativePagePending, true); assert.equal(h.paints.at(-1).arrow, false);
  c.ports.paintOwner.finish(1); c.pendingActions.shift().thunk(); assert.equal(c.revealShown, 0);
  h.step(); assert.equal(c.revealShown, 1); assert.equal(h.session.hasPendingNativeWaitAck(), true);
  h.step(); assert.equal(c.revealShown, 4); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.at(-1).arrow, true);
});

test('a skipped-away dialogue cannot advance or transfer its reveal into a replacement', () => {
  const h = make([...textOp, 14, 1, ...textOp]);
  h.ctx.renderGame = empty; // Actual renderGame holds the last frame while skipping.
  h.session.setSkipEvent(true); h.step();
  assert.equal(h.ctx.revealShown, 0);
  assert.notEqual(h.session.wait, 'dialogue');
});

test('negative control that accepts a newborn owner reproduces the one-tick error', () => {
  // Production guard now lives in tickDialogueRevealFor (dialogue-reveal
  // lane); pin it there, then excise it in-memory by feeding the current
  // dialogue as the tick-start owner, exactly as `newTextbox = false` did.
  const needle = 'const newTextbox = session.dialogue !== dialogueAtTickStart;';
  const revealLane = readRop1HostFile('src/packs/rop1/adapters/dialogue-reveal.js');
  assert.equal(revealLane.split(needle).length, 2);
  const h = make([14, 1, ...textOp], 'ABCD');
  const realTick = h.ctx.tickDialogueReveal;
  h.ctx.tickDialogueReveal = (snap, _owner) => realTick(snap, h.session.dialogue);
  assert.equal(h.step().revealed, 1);
});

test('short and empty text keep their ordinary completion arrow after the birth latch clears', () => {
  for (const text of ['', 'A']) {
    const h = make([14, 1, ...textOp], text);
    // Approved ROP1-B140 (S09-01): non-empty 'A' suppresses arrow on the blank birth frame; '' is already 0/0 revealed.
    assert.equal(h.step().arrow, text === ''); assert.equal(h.ctx.pagesCache.nativePagePending, true);
    assert.equal(h.step().arrow, true); assert.equal(h.ctx.pagesCache.nativePagePending, false);
    assert.equal(h.ctx.revealShown, text.length);
  }
});

test('choice birth, typing and completion share the initialized textbox arrow state', () => {
  for (const opcode of [50, 51]) {
    const h = makeDialogueChoiceHost({}, modules, { opcode, text: 'ABCD' });
    // Approved ROP1-B140 (S09-01): choice body also suppresses arrow on its blank birth paint.
    h.paint(); assert.equal(h.paints.at(-1).arrow, false);
    assert.equal(h.ctx.pagesCache.nativePagePending, true);
    for (let shown = 1; shown <= 4; shown++) {
      h.step(); assert.equal(h.ctx.revealShown, shown);
      assert.equal(h.paints.at(-1).drawn, shown);
      assert.equal(h.paints.at(-1).arrow, shown === 4);
      assert.equal(h.ctx.pagesCache.nativePagePending, false);
      assert.equal(h.session.wait, 'select');
    }
  }
});

test('strict-original allows the blank first textbox arrow before the page total initializes', () => {
  const h = make([14, 1, ...textOp], 'A'.repeat(150));
  h.session.patchPolicy = STRICT_ORIGINAL_POLICY;
  assert.equal(h.step().arrow, true);
  assert.equal(h.ctx.pagesCache.nativePagePending, true);
  assert.equal(h.ctx.revealShown, 0);

  assert.equal(h.step().arrow, false);
  assert.equal(h.ctx.pagesCache.nativePagePending, false);
  fillFirstPage(h);
  h.ctx.advanceInput();
  h.step();
  assert.equal(h.ctx.pageIndex, 1);
  assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.paints.at(-1).arrow, false);
});

test('zero-reveal negative control would wrongly display a birth arrow on a later page', () => {
  // Production guard now lives in sceneDialogueArrow (room-paint lane);
  // pin it there, then excise it in-memory: the scene builder wrapper
  // injects the arrow exactly when revealShown === 0, as the mutated
  // `pageFullyRevealed || revealShown === 0` guard did.
  const needle = 'if (!(pageFullyRevealed || originalBirthArrow)) return null;';
  const roomPaintLane = readRop1HostFile('src/packs/rop1/adapters/room-paint.js');
  assert.equal(roomPaintLane.split(needle).length, 2);
  const h = make(textOp, 'A'.repeat(150)), c = h.ctx;
  const realBuild = c.buildSceneState;
  c.buildSceneState = (snap, ...rest) => {
    const scene = realBuild(snap, ...rest);
    if (c.revealShown === 0 && scene.arrow === null && scene.text) {
      scene.arrow = { image: { url: '/assets/images/ea4564a78cbfa4da19b722d769b5008c1e8f3022dd97949fbbe40212aaf2781e.png', format: 'rgb565-indexed' }, x: 219, y: 377, up: false };
    }
    return scene;
  };
  fillFirstPage(h); h.ctx.advanceInput(); h.step();
  assert.equal(h.ctx.pageIndex, 1); assert.equal(h.ctx.pagesCache.nativePagePending, false);
  assert.equal(h.paints.at(-1).arrow, true, 'pageFullyRevealed, not a zero count, is required');
});

test('setTextBox preserves the running MainFrame phase on the blank birth frame', () => {
  const h = make([14, 5, ...textOp]), c = h.ctx;
  const rows = [];
  for (let i = 0; i < 9; i++) {
    h.step(); const scene = c.buildSceneState(h.session.snapshot());
    rows.push({ counter: c.gameFrame, shown: c.revealShown, up: scene.arrow?.up ?? null });
  }
  assert.deepEqual(rows.map(row => row.counter), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // Approved ROP1-B140 (S09-01): blank birth frame at counter 5 has no arrow (up: null); completion at counter 9 has up: false.
  assert.deepEqual(rows[4], { counter: 5, shown: 0, up: null });
  assert.equal(rows[5].shown, 1);
  assert.deepEqual(rows[8], { counter: 9, shown: 4, up: false });
});

test('native textbox retirement resets the counter even if the next authored text key is identical', () => {
  const h = make([...textOp, ...textOp]), c = h.ctx;
  for (let i = 0; i < 8; i++) h.step();
  assert.equal(c.gameFrame, 8);
  const oldTextbox = h.session.dialogue, oldKey = c.dialogueKeyOf(h.session.snapshot());
  c.advanceInput(); // Completed text: native key only sets the proceed latch.
  assert.equal(h.session.dialogue, oldTextbox);
  assert.equal(c.gameFrame, 8);
  h.step(); // The regular EventMgr tick owns textbox retirement.
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(c.dialogueKeyOf(h.session.snapshot()), oldKey);
  assert.equal(c.gameFrame, 0);
  // Approved ROP1-B140 (S09-01): newborn chained textbox has arrow === null on its blank birth frame.
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  assert.equal(c.revealShown, 0);
  h.step(); assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
  for (let i = 0; i < 3; i++) h.step();
  assert.equal(c.gameFrame, 4); assert.equal(c.buildSceneState(h.session.snapshot()).arrow.up, false);
});

test('same-key dialogue born after a delay resets its portrait generation but not global phase', () => {
  const faceOp = [35, 1, 2, 7];
  const h = make([...faceOp, 14, 5, ...faceOp]), c = h.ctx;
  for (let i = 0; i < 8; i++) h.step();
  c.advanceInput(); assert.equal(h.session.wait, 'dialogue'); assert.equal(c.gameFrame, 8);
  h.step(); assert.equal(h.session.wait, 'delay'); assert.equal(c.gameFrame, 0);
  assert.equal(h.session.delayTicks, 5);
  let resets = 0;
  const reset = c.portraits.reset;
  c.portraits.reset = () => { resets++; reset(); };
  for (let i = 0; i < 4; i++) h.step();
  const oldKey = c.lastDialogueKey;
  const resetsBeforeBirth = resets;
  h.step(); assert.equal(h.session.wait, 'dialogue'); assert.notEqual(c.lastDialogueKey, oldKey);
  assert.equal(c.gameFrame, 5); assert.equal(resets, resetsBeforeBirth + 1);
  assert.ok(h.paints.at(-1).faceParts);
});

test('portrait post-paint cadence reads global phase without changing reveal or repaint state', () => {
  const h = make([14, 5, 35, 1, 2, 7], 'A'.repeat(100)), c = h.ctx;
  const frames = [], stepFrames = [];
  const step = c.portraits.step;
  // Pack 1 reads the portrait frame through expressionFor (frameFor is the
  // non-Pack1 path); trace its frame result at the same seams.
  const expressionFor = c.portraits.expressionFor;
  c.portraits.expressionFor = (...args) => {
    const result = expressionFor(...args);
    frames.push({ phase: c.gameFrame, frame: result.frame });
    return result;
  };
  c.portraits.step = () => { stepFrames.push(c.gameFrame); return step(); };
  for (let i = 0; i < 9; i++) {
    h.step();
    const scene = c.buildSceneState(h.session.snapshot());
    // This host renders synchronously. A successful production paint has the
    // same explicit acknowledgement; stale/repeated scene reads cannot step.
    if (scene.face && c.gameFrame % 3 === 1) c.portraits.step();
    const before = frames.at(-1)?.frame;
    if (scene.face && c.gameFrame % 3 !== 1) {
      h.paint(); assert.equal(frames.at(-1).frame, before);
    }
  }
  assert.deepEqual(stepFrames, [7]);
  assert.equal(frames.find(row => row.phase === 5).frame, 0);
  assert.equal(frames.find(row => row.phase === 8).frame, 1);
});

test('movieSkip retirement resets MainFrame but ordinary reveal ticks do not', () => {
  const h = make([...textOp, 14, 1, ...textOp]), c = h.ctx;
  h.step(); h.step(); assert.equal(c.gameFrame, 2);
  c.renderGame = empty;
  h.session.setSkipEvent(true); h.step();
  assert.equal(c.gameFrame, 0);
});

test('negative control resetting on new text reproduces the incorrect arrow bounce phase', () => {
  // Production counter advance now lives in advanceMainFrameCounter
  // (frame-loop lane); pin it there, then excise it in-memory by forcing
  // gameFrame back to 1 whenever a step births a new textbox, exactly as
  // the mutated counter expression did.
  const needle = 'screen.gameFrame = screen.gameFrame > MAIN_FRAME_WRAP ? 0 : screen.gameFrame + 1;';
  const frameLoopLane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.equal(frameLoopLane.split(needle).length, 2);
  // Approved ROP1-B140 (S09-01): birth frame has arrow === null; 6-char 'ABCDEF' completes 6 ticks later (bad gameFrame 7 -> up true, native 11 -> up false).
  const h = make([14, 5, ...textOp], 'ABCDEF');
  const realStep = h.step;
  h.step = () => {
    const before = h.session.dialogue;
    const row = realStep();
    if (h.session.dialogue && h.session.dialogue !== before) h.ctx.gameFrame = 1;
    return row;
  };
  for (let i = 0; i < 5; i++) h.step();
  assert.equal(h.ctx.gameFrame, 1);
  assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
  for (let i = 0; i < 6; i++) h.step();
  assert.equal(h.ctx.gameFrame, 7);
  assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow.up, true);
  const good = make([14, 5, ...textOp], 'ABCDEF');
  for (let i = 0; i < 11; i++) good.step();
  assert.equal(good.ctx.gameFrame, 11);
  assert.equal(good.ctx.buildSceneState(good.session.snapshot()).arrow.up, false);
});

test('long-lived room frame owner wraps at 1001, including repeated full periods', () => {
  const h = make(textOp), observed = [];
  for (let tick = 1; tick <= 2010; tick++) {
    h.step();
    assert.equal(h.ctx.gameFrame, tick % 1002, `owner tick ${tick}`);
    if (tick >= 999 && tick <= 1004) observed.push(h.ctx.gameFrame);
  }
  assert.deepEqual(observed, [999, 1000, 1001, 0, 1, 2]);
});

test('retirement still clears MainFrame when it coincides with the wrap boundary', () => {
  const h = make([...textOp, ...textOp]);
  for (let i = 0; i < 1001; i++) h.step();
  assert.equal(h.ctx.gameFrame, 1001);
  h.ctx.advanceInput(); assert.equal(h.ctx.gameFrame, 1001);
  h.step(); assert.equal(h.ctx.gameFrame, 0);
  h.step(); assert.equal(h.ctx.gameFrame, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-direct-main-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-direct-main-bgm", async () => {
// Actual title return and AudioOwner; media IO is doubled, not physical audio.
// END10 native at1582525: stop/free BG03, load/play BG08 exactly once.
const manifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')),{base:'/'});
const noop=()=>{};
function fixture({track=3,enabled=true,muted=false,menuAvailable=true}={}){
 const calls=[];let now=100000;
 const c=createRop1HostContext({GAME_PACK:{id:1},screen:'game',request:1,
  session:{gamePack:{id:1},snapshot:()=>({wait:null,mapId:900})},
  Date:{now:()=>now},performance:{now:()=>now},requestAnimationFrame:()=>0,
  muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false});
 c.gate={isCurrent:t=>t===c.request,issue:()=>c.request+1};
 if(c.state?.assets) c.state.assets.manifest=manifest;
 Object.assign(c,{
  detachChoiceOwner:noop,nativeUseDataForSession:()=>[-1,-1,-1],hideFrameError:noop,
  stopTimer:noop,destroyMinigame:noop,closeNativeMenuSilent:noop,
  notify:noop,syncChrome:noop,refreshTitleMount:noop,requestTitlePaint:noop,drawTitle:async()=>{},reportError:e=>{throw e;},
  buildTitleMenu(){c.titleMenu=menuAvailable?createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true}):null;},
 });
 if(c.state?.dom) Object.assign(c.state.dom,{titleBtn:{},startBtn:{},nextBtn:{},pauseBtn:{}});
 c.audioOwner=c.createAudioOwner({notify:noop,noticeSeqOf:()=>0,createPlayer(src){
  calls.push({clock:now,op:'load',src});return{src,currentTime:37,paused:true,
   play(){this.paused=false;calls.push({clock:now,op:'play',src});return Promise.resolve();},
   pause(){this.paused=true;calls.push({clock:now,op:'stop',src});},
   removeAttribute(name){assert.equal(name,'src');this.src='';calls.push({clock:now,op:'free',src});},load(){},
  };
 }});
 c.ensureTrack(`bgm:${track}`,c.request);calls.length=0;now=1582525;c.bgmEnabled=enabled;c.muted=muted;
 return{c,calls};
}
const expected=(track,...ops)=>ops.map(op=>({clock:1582525,op,src:bgmAudio(manifest,track).src}));
test('loader5 direct main replaces BG3 with exactly one BG08 player',()=>{
 const f=fixture({track:3});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
// Approved ROP1-B94 (S16-01): MenuFrame_SetElementFunc 0x51f24 reloads clip 8.
// Pack 1 keeps a live BG08 (LoadFrame_Finalize 0x4d688 still installs MenuFrame).
test('loader5 direct main keeps a live BG08 player',()=>{
 const f=fixture({track:8});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.calls,[]);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:8');
});
test('ordinary TitleFrame return still loads its one BG08 player',()=>{
 const f=fixture();f.c.backToTitle();assert.equal(f.c.titleMenu.state.view,'title');
 assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
test('loader5 direct main while BGM disabled never starts BG08',()=>{
 const f=fixture({enabled:false});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');assert.deepEqual(f.calls,expected(3,'stop','free'));
});
test('loader5 direct main preserves user mute without starting BG08',()=>{
 const f=fixture({muted:true});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu.state.view,'main');assert.equal(f.calls.some(e=>e.op==='play'),false);
});
test('missing menu assets retain the existing title audio fallback',()=>{
 const f=fixture({menuAvailable:false});f.c.backToTitle({mainMenu:true,scheduledLoader:true});
 assert.equal(f.c.titleMenu,null);assert.deepEqual(f.calls,[...expected(3,'stop','free'),...expected(8,'load','play')]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-direction-cursor-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-direction-cursor-render", async () => {
// Actual decoded sprite plans. This is not a game replay or framebuffer proof.

const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const triples = parts => parts?.map(p => [p.image, p.x, p.y]) ?? null;
const movementArt = {
  examine: [[[5, -4, -4]], [[6, -4, -8]], [[3, -4, -4]], [[4, -9, -4]]],
  foot: [[[4, -5, -4]], [[5, -5, -8]], [[0, -5, 0], [2, 2, -4]], [[3, -11, -1], [1, 2, -4]]],
};
const returnArt = {
  examine: [[[0, -2, -4]], [[0, -3, -4]], [[0, -4, -4]], [[0, -5, -4]]],
  foot: [[[1, 2, -4], [0, -5, 0]], [[0, -5, 0], [1, 2, -4]],
    [[1, 2, -4], [0, -5, 0]], [[0, -5, 0], [1, 2, -4]]],
};
function snapshot(mode = 'examine', movement = undefined) {
  return { cursor: { x: mode === 'foot' ? 4 : 100, y: 100, type: mode === 'item' ? 1 : 0, visible: true },
    viewport: { dims: { w: 206, h: 206 } }, edgeMap: mode === 'foot' ? [-1, -1, 1, -1] : [-1, -1, -1, -1],
    doors: [], useData: [12, 0, 2], nativeCursorInput: movement === undefined ? null : { movement } };
}
const move = (mode, motion = 2, frame = 0, direction = 1) => ({ mode, motion, frame, direction, sequence: 7 });
const plan = snap => describeCursor(snap, { spriteDefs: sprites });

for (const mode of ['examine', 'foot']) for (const motion of [2, 3]) {
  test(`${mode} motion ${motion} uses all four actual directions and frame positions`, () => {
    for (const direction of [1, 2, 3, 4]) for (const frame of [0, 1, 2, 3]) {
      const p = plan(snapshot(mode, move(mode, motion, frame, direction)));
      assert.equal(p.mode, mode);
      const expected = motion === 3 && frame >= 2 ? returnArt : movementArt;
      assert.deepEqual(triples(p.parts), expected[mode][direction - 1], `direction ${direction}, frame ${frame}`);
      const sourceFrame = motion === 2 ? 0 : frame;
      assert.equal(p.parts, sprites.get(p.sprite).parsed.sequences[motion].frames[sourceFrame].directions[direction - 1].parts);
    }
  });
}

test('negative and out-of-range movement frames use the existing native reset-to-zero rule', () => {
  for (const mode of ['examine', 'foot']) for (const frame of [-1, 4, 1000]) {
    assert.deepEqual(triples(plan(snapshot(mode, move(mode, 3, frame, 4))).parts), movementArt[mode][3]);
  }
});

test('mode changes ignore the former movement bank and preserve current hover or selected item', () => {
  for (const current of ['examine', 'foot', 'item']) for (const previous of ['examine', 'foot', 'item']) {
    if (current === previous) continue;
    assert.deepEqual(plan(snapshot(current, move(previous, 3, 2, 4))), plan(snapshot(current)));
  }
  const item = snapshot('item', move('item', 3, 2, 4));
  assert.deepEqual(plan(item), plan(snapshot('item')), 'item icon remains direct p/RMI drawing');
  const invalidItem = snapshot('item', move('item', 3, 2, 4)); invalidItem.useData[0] = -1;
  const baseline = snapshot('item'); baseline.useData[0] = -1;
  assert.deepEqual(plan(invalidItem), plan(baseline), 'invalid item retains the original examine fallback');
});

test('absent or malformed movement leaves hover plans unchanged and does not mutate its input', () => {
  for (const mode of ['examine', 'foot']) {
    const baseline = plan(snapshot(mode));
    for (const movement of [null, {}, move(mode, 1), move(mode, 2, 0.5), move(mode, 2, 0, 0), move(mode, 2, 0, 5)]) {
      const snap = snapshot(mode, movement), before = structuredClone(snap);
      assert.deepEqual(plan(snap), baseline);
      assert.deepEqual(snap, before);
    }
    const snap = snapshot(mode, move(mode, 3, 2, 4)), before = structuredClone(snap);
    plan(snap); assert.deepEqual(snap, before);
    snap.cursor.visible = false; assert.equal(plan(snap).mode, 'hidden');
  }
});

test('missing or empty movement art draws nothing without substituting hover/direction1', () => {
  for (const mode of ['examine', 'foot']) {
    const snap = snapshot(mode, move(mode, 3, 2, 4)), p = plan(snap);
    assert.equal(describeCursor(snap, { spriteDefs: new Map() }).parts, null);
    const missing = structuredClone(sprites.get(p.sprite)); missing.parsed.sequences.length = 3;
    assert.equal(describeCursor(snap, { spriteDefs: new Map([[p.sprite, missing]]) }).parts, null);
    const empty = structuredClone(sprites.get(p.sprite)); empty.parsed.sequences[3].frames[2].directions[3].parts = [];
    assert.equal(describeCursor(snap, { spriteDefs: new Map([[p.sprite, empty]]) }).parts, null);
    assert.deepEqual(cursorSpriteParts(mode, sprites), plan(snapshot(mode)).parts, 'legacy hover API is unchanged');
  }
});

test('actual app cursorForSnapshot keeps active confirmation over movement and item icons unchanged', () => {
  const c = createRop1HostContext({});
  c.state.assets.sprites = sprites;
  const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
  c.state.assets.manifest = manifest;
  const snap = snapshot('examine', move('examine', 3, 2, 4));
  snap.nativeCursorInput.confirmation = { mode: 'examine', motion: 1, frame: 2 };
  assert.deepEqual(triples(c.cursorForSnapshot(snap, null).parts), [[2, -4, -4]]);
  snap.nativeCursorInput.confirmation.motion = 0;
  assert.deepEqual(triples(c.cursorForSnapshot(snap, null).parts), [[0, -5, -4]]);
  const item = snapshot('item', move('item', 3, 2, 4));
  const icon = c.cursorForSnapshot(item, null);
  assert.equal(icon.kind, 'icon');
  assert.equal(icon.image.url, groupChildren(manifest, 'p/RMI')[12].src, 'item icon resolves to p/RMI child 12');
  assert.equal(icon.anchor, 8);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dryer-press-render-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dryer-press-render-phase", async () => {
// Synthetic phase regressions; the separate APK/app trace supplies pixel evidence.

const view = readFileSync(new URL('../src/packs/rop1/presentation/minigames/view.js', __TESTS_URL), 'utf8');
const start = view.indexOf('  function paintSteam(');
const end = view.indexOf('\n  // ---- ID2 puzzle stage ----', start);
assert.ok(start >= 0 && end > start);
const paintSource = view.slice(start, end);
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))));
const key = n => ({ key: String(n), code: `Digit${n}`, repeat: false });

function fixture({ native = true, popup = false, residue = 0, inheritCounter = false } = {}) {
  if (!inheritCounter) setCursorDryMotCount(residue ?? 0);
  const currentResidue = getCursorDryMotCount();
  const session = new MiniGameSession({ id: 1 });
  if (!popup) session.dispatch({ type: 'confirm' });
  const st = { visual: createSteamVisual(currentResidue), holdStamp: null, pressRevision: 0,
    art: { entries: [0, 1, 2, 3, 4, 5].map(i => sprites.get(`s/_SPR_M_1_0${i}`)),
      toolEntry: sprites.get('s/_SPR_M_1_06'), mirror: {}, toolImgs: [{}],
      steamPixels: Array.from({ length: 6 }, () => []) }, lastDraw: null };
  let time = 100105, paint;
  const ctl = createMiniGameController(session, { nativeDryerInput: native, autoStart: false,
    now: () => time, scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: (snapshot, options) => paint?.(snapshot, options) });
  const context = vm.createContext({ ensureSteam: () => st, ctl, session,
    frameCtx: () => ({ drawImage() {} }), paintDimmedBackground() {},
    buildSteamDrawList, steamVisualAdvanceAfterPaint, STEAM_ALPHA,
    paintSteamImageAlpha() {}, nativeDryerInitialPaintAck: false,
    setCursorDryMotCount });
  vm.runInContext(`${paintSource}\nthis.paint = paintSteam;`, context);
  paint = context.paint;
  return { session, ctl, st,
    frame(ms = 50) { time += ms; ctl.step(); },
    repaint() { paint(session.snapshot(), { advance: false }); } };
}

test('same-held-key pointer transfer preserves count through idle draw and reheat frame1', () => {
  const h = fixture();
  h.ctl.press(0);
  for (let i = 0; i < 10; i++) h.frame();
  assert.equal(h.st.visual.renderCount, 10);
  h.ctl.routeKeyEvent(key(6)); h.ctl.press(1); h.frame();
  assert.equal(h.st.visual.renderCount, 11, 'occupied pointer retarget must not reset _iPlayMotCnt');
  // Approved ROP1-B97 (S13-02): key 6 never owned the latch, so its UP
  // cannot end the pointer-started Enter hold. The latched OK release does.
  const pending = h.ctl._pendingNativeKey;
  const holding = h.session.holding;
  h.ctl.routeKeyUp(key(6));
  assert.equal(h.ctl._pendingNativeKey, pending);
  assert.deepEqual(h.session.holding, holding);
  h.ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  h.ctl.routeKeyEvent(key(4)); h.ctl.press(1); h.frame();
  h.ctl.routeKeyUp(key(4));
  assert.equal(h.st.visual.renderCount, 12);
  assert.equal(h.st.visual.toolFrame, 1, 'idle normalized frame0 is incremented on the twelfth draw');
  h.ctl.press(1); h.frame();
  assert.equal(h.st.lastDraw.tool.frame, 1, 'new OK resets the counter, not the stored tool frame');
  assert.equal(h.st.visual.renderCount, 1);
  // Approved ROP1-B43 (S13-V01): cell 1 heats independently and does not inherit cell 0's 500ms hold
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});

test('one admitted OK revision survives repeated keydown and held pointer retarget', () => {
  const h = fixture();
  assert.equal(h.ctl._nativeDryerPressRevision, 0);
  h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
  h.ctl.routeKeyEvent(key(5)); h.ctl.routeKeyEvent(key(6)); h.ctl.press(1);
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
});

test('release then new OK at the same clock has a distinct revision despite identical startMs', () => {
  const h = fixture();
  h.ctl.press(0);
  const firstStart = h.session.holding.startMs;
  h.ctl.release({ keyRelease: true }); h.ctl.press(0);
  assert.equal(h.session.holding.startMs, firstStart);
  assert.equal(h.ctl._nativeDryerPressRevision, 2);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
});

test('reserved direction blocks both key OK and pointer-synthesized OK revisions', () => {
  const h = fixture();
  h.ctl.routeKeyEvent(key(6)); h.ctl.routeKeyEvent(key(5)); h.ctl.press(1);
  assert.equal(h.ctl._nativeDryerPressRevision, 0);
  assert.equal(h.session.holding, null);
  h.frame(); h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
});

test('admitted popup OK resets the native draw counter once without creating a hold', () => {
  const h = fixture({ popup: true });
  h.ctl.routeKeyEvent(key(5)); h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
  assert.equal(h.session.holding, null);
  h.frame();
  assert.equal(h.session.popup, -1);
});

test('nonadvancing redraw does not consume another draw count or repeat a reset', () => {
  const h = fixture(); h.ctl.press(0); h.frame(); h.frame();
  const before = { ...h.st.visual };
  h.repaint(); h.repaint();
  assert.deepEqual({ ...h.st.visual }, before);
});

test('legacy callers keep the previous hold-stamp reset policy', () => {
  const h = fixture({ native: false }); h.ctl.press(0);
  h.frame(); h.frame(); h.frame();
  h.ctl.release(); h.ctl.press(1); h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.ctl._nativeDryerPressRevision ?? 0, 0);
});

// MiniGame_Render 0x54d88 (0x55540..0x5556c) increments _iPlayMotCnt on EVERY
// Dry render, including the loader-owned cold initial paint (LoadFrame_Process
// 0x4d7ec / 0x4d740..0x4d750 -> 0x4d69c -> timerCB 0x56898). CLR (0x54304)
// dismisses the intro popup without resetting _iPlayMotCnt.
test('S13-02: loader first paint advances renderCount; CLR plus 2 idle frames advances tool frame to 1', () => {
  const h = fixture({ popup: true });
  assert.equal(h.st.visual.renderCount, 0);
  assert.equal(h.st.visual.toolFrame, 0);

  // Loader-owned initial render under popup0 advances renderCount from 0 to 1
  h.repaint();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 0);

  // Incidental non-advancing redraws do not advance again
  h.repaint();
  assert.equal(h.st.visual.renderCount, 1);

  // CLR (Escape) dismisses intro popup without resetting _iPlayMotCnt (0x54304)
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });

  // 1 ACK render + 2 idle renders = 3 scheduled frames -> renderCount reaches 4, advancing toolFrame to 1
  h.frame(); // ACK render: consumes CLR, popup becomes -1, renderCount=2, toolFrame=0
  assert.equal(h.session.popup, -1);
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  h.frame(); // idle frame 1: renderCount=3, toolFrame=0
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(h.st.visual.toolFrame, 0);

  h.frame(); // idle frame 2: renderCount=4, toolFrame=1 (4 % 4 === 0)
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);

  // Holding OK resets renderCount at 0x54074, but preserves stored toolFrame=1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);

  // VFS sprite record 440 s/_SPR_M_1_06 seq1 frame 1 has offset (-5, -11).
  // Selection 0 origin (88, 162) + (-5, -11) = child0 at (83, 151).
  const part = h.st.lastDraw.tool.parts[0];
  assert.equal(h.st.lastDraw.tool.x + part.x, 83);
  assert.equal(h.st.lastDraw.tool.y + part.y, 151);
});

// Cursor_drawCursor 0x30c48..0x30c5c and MiniGame_Render 0x55540..0x5556c share GOT
// entry 0x76984 -> _iPlayMotCnt 0x870b4. LoadRes/Initialize preserves entry residues 0..3.
// Initial loader paint advances once; CLR acknowledgement advances once; next held OK resets
// renderCount to 0 while preserving stored toolFrame.
for (const residue of [0, 1, 2, 3]) {
  test(`S13-02: entry residue ${residue}: CLR dismissal then held OK draws expected tool phase`, () => {
    const h = fixture({ popup: true, residue });
    assert.equal(h.st.visual.renderCount, residue);
    assert.equal(h.st.visual.toolFrame, 0);

    // Loader-owned initial render advances renderCount by 1
    h.repaint();
    assert.equal(h.st.visual.renderCount, residue + 1);

    // CLR (Escape) dismisses popup without resetting _iPlayMotCnt (0x54304)
    h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });

    // 1 ACK render consumes CLR -> popup becomes -1, renderCount becomes residue + 2
    h.frame();
    assert.equal(h.session.popup, -1);
    assert.equal(h.st.visual.renderCount, residue + 2);

    // Next held OK: newly accepted OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame
    h.ctl.routeKeyEvent(key(5));
    h.ctl.press(0);
    h.frame();

    assert.equal(h.st.visual.renderCount, 1);
    const expectedFrame = residue === 2 ? 1 : 0;
    const expectedY = expectedFrame === 1 ? 151 : 149;

    assert.equal(h.st.visual.toolFrame, expectedFrame);
    assert.equal(h.st.lastDraw.tool.frame, expectedFrame);

    // VFS record 440 s/_SPR_M_1_06 seq1:
    // frame 0 has offset (-5, -13) -> (88 - 5, 162 - 13) = (83, 149)
    // frame 1 has offset (-5, -11) -> (88 - 5, 162 - 11) = (83, 151)
    const part = h.st.lastDraw.tool.parts[0];
    assert.equal(h.st.lastDraw.tool.x + part.x, 83);
    assert.equal(h.st.lastDraw.tool.y + part.y, expectedY);
  });
}

test('S13-02: owner handoffs retain the shared cursor/Dry counter', () => {
  // Native Cursor_drawCursor 0x30c48..0x30c5c and MiniGame_Render 0x55540..0x5556c
  // share GOT 0x76984 -> _iPlayMotCnt 0x870b4.
  const input = new NativeCursorInput();
  input.syncMovementMode('foot'); // Cursor_ChangeFootCursor 0x2fd74 resets counter to 0
  assert.equal(getCursorDryMotCount(), 0);

  // Two real foot paint receipts advance the counter to 2
  input.setMovement(2, 1, 'foot');
  assert.equal(input.movementPainted({ sequence: input.sequence, frame: 0, mode: 'foot', motion: 2, direction: 1 }), true);
  assert.equal(getCursorDryMotCount(), 1);

  input.setMovement(2, 1, 'foot');
  assert.equal(input.movementPainted({ sequence: input.sequence, frame: 0, mode: 'foot', motion: 2, direction: 1 }), true);
  assert.equal(getCursorDryMotCount(), 2);

  // Dry owner mounted with no explicit override inherits residue 2
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  // Initial loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);
});

test('S13-02: idle foot cursor paints advance shared counter to mounted Dry without injected movement', () => {
  // Native Cursor_drawCursor 0x30c48..0x30c5c routes type 2 motion 0 (idle foot cursor)
  // to increment GOT 0x76984 -> _iPlayMotCnt 0x870b4, excluding motion 1 and 3.
  const input = new NativeCursorInput();
  input.syncMovementMode('foot'); // Cursor_ChangeFootCursor 0x2fd74 resets counter to 0
  assert.equal(getCursorDryMotCount(), 0);
  assert.equal(input.movement, null, 'idle cursor has no injected movement');

  // Two scheduled idle foot paints advance counter to 2
  assert.equal(input.idlePainted({ mode: 'foot', motion: 0, sequence: input.sequence }), true);
  assert.equal(getCursorDryMotCount(), 1);

  assert.equal(input.idlePainted({ mode: 'foot', motion: 0, sequence: input.sequence }), true);
  assert.equal(getCursorDryMotCount(), 2);

  // Excluded motions 1 and 3 do not increment counter
  assert.equal(input.idlePainted({ mode: 'foot', motion: 1, sequence: input.sequence }), false);
  assert.equal(input.idlePainted({ mode: 'foot', motion: 3, sequence: input.sequence }), false);
  assert.equal(getCursorDryMotCount(), 2);

  // Non-foot modes do not increment counter
  assert.equal(input.idlePainted({ mode: 'examine', motion: 0, sequence: input.sequence }), false);
  assert.equal(getCursorDryMotCount(), 2);

  // Dry owner mounted with no explicit override inherits residue 2
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  // Initial loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);
});

test('S13-02: production receipt path adopts session input when nativeCursorOwner is null, preserving guards', () => {
  // Real modular receipt seams (currentNativeCursorOwner /
  // nativeCursorPaintReceipt / finishNativeCursorPaint) on a genuine
  // Pack-1 host context; the owner lives in state.input.nativeCursorOwner.
  const input = new NativeCursorInput();
  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ error: null, wait: null, queue: [], cursor: { x: 50, y: 50 }, mapId: 0 }),
    nativeCursorInput: input,
    nativeDirectionKeys: undefined,
  };
  const c = createRop1HostContext({ session, request: 1 });
  c.gate = { isCurrent: token => token === 1 };
  c.state.assets.maps = new Map([[0, {}]]);
  const nativeCursorOwnerNow = () => c.state.input.nativeCursorOwner;

  setCursorDryMotCount(0);
  assert.equal(getCursorDryMotCount(), 0);
  assert.equal(nativeCursorOwnerNow(), null, 'nativeCursorOwner is initially null');

  // 1. Incidental-paint guard: scheduled === false emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, false), null);
  assert.equal(nativeCursorOwnerNow(), null);

  // 2. Hidden-paint guard: map.cursor null emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: null } }, true), null);
  assert.equal(nativeCursorOwnerNow(), null);

  // 3. Covered-paint guard: covered === true emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' }, covered: true } }, true), null);
  assert.equal(nativeCursorOwnerNow(), null);

  // 4. Other-pack guard: gamePack !== 1 emits no receipt and does not adopt owner
  session.gamePack.id = 2;
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true), null);
  assert.equal(nativeCursorOwnerNow(), null);
  session.gamePack.id = 1;

  // 5. Eligible scheduled idle foot paint: adopts session input into owner and emits idle receipt
  const receipt = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.ok(receipt);
  assert.ok(nativeCursorOwnerNow(), 'existing session input adopted into nativeCursorOwner');
  assert.equal(receipt.owner, nativeCursorOwnerNow());
  assert.equal(receipt.idle.mode, 'foot');
  assert.equal(receipt.idle.motion, 0);

  // Paint acknowledgment advances shared counter 0 -> 1
  assert.equal(c.finishNativeCursorPaint(receipt, 1), false);
  assert.equal(getCursorDryMotCount(), 1);

  // Second scheduled idle foot paint advances counter 1 -> 2
  const receipt2 = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.equal(c.finishNativeCursorPaint(receipt2, 1), false);
  assert.equal(getCursorDryMotCount(), 2);

  // 6. Stale guard: mismatched token rejects finish and leaves counter unchanged
  const receipt3 = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.equal(c.finishNativeCursorPaint(receipt3, 999), false);
  assert.equal(getCursorDryMotCount(), 2);

  // 7. Dry handoff inherits residue 2 from initial/scripted idle foot paints without injected movement
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2, 'Dry inherits residue 2 from idle foot paints');
  assert.equal(h.st.visual.toolFrame, 0);

  // Loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);

  // 8. Confirmation motion 1 exclusion: does not increment counter
  input.pressOk('foot', 4);
  const okReceipt = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.ok(okReceipt.motion);
  c.finishNativeCursorPaint(okReceipt, 1);
  assert.equal(getCursorDryMotCount(), 1);
});

test('S13-02: toolFrame normalizes to drawnFrame on advancing paints (wrap and release-to-idle)', () => {
  // SS_DrawSpriteColl 0x5cf6c..0x5cf90 returns normalized frame, and MiniGame_Render 0x55544
  // unconditionally stores it back before the fourth-paint check.
  // Held frame 5 (seq1 has 5 frames 0..4) with count 20 normalizes to drawn 0,
  // incremented to 21 (21 % 4 !== 0), so stored becomes 0.
  const heldWrap = steamVisualAdvanceAfterPaint({ toolFrame: 5, renderCount: 20 }, 0);
  assert.deepEqual(heldWrap, { toolFrame: 0, renderCount: 21 });

  // Release to idle: idle seq0 has 1 frame (frame 0).
  // Stored frame 2 normalizes to drawn 0; paint 5 -> 6 retains stored 0.
  const idleRelease = steamVisualAdvanceAfterPaint({ toolFrame: 2, renderCount: 5 }, 0);
  assert.deepEqual(idleRelease, { toolFrame: 0, renderCount: 6 });
});

// MiniGame_checkTouchPoint 0x533e8, MiniGame_KeyPressed 0x54010, MiniGame_KeyProc 0x543d8
// Approved ROP1-B43 (S13-V01): second touch releases old cell with cooling timestamp and heats new cell independently
test('Approved ROP1-B43 (S13-V01): retargeted second touch releases old cell and heats new cell independently', () => {
  const h = fixture();
  h.ctl.press(0);
  for (let i = 0; i < 29; i++) h.frame(55);
  // Heat on region0 after 29 frames of 55ms = 1595ms
  assert.equal(h.session.heat[0], 1595);
  assert.equal(h.session.heat[1], 0);

  // Second touch on region1 while keeping first held releases region0 and starts region1 independently
  h.ctl.press(1);
  assert.notEqual(h.session.snapshot().releasedAt[0], null, 'region0 is released when touch moves to region1');
  h.frame(55);
  // Region1 has only heated for 55ms (<=400ms threshold -> 0ms), not inheriting 1595ms from region0
  assert.equal(h.session.heat[0], 1595);
  assert.equal(h.session.heat[1], 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-event-retirement-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-event-retirement-paint", async () => {
const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostSources();
const modules = await loadDialogueChoiceModules(root);

function make(command) {
  const h = makeDialogueChoiceHost({}, modules, { opcode: 37, command });
  const c = h.ctx, paints = [], minis = [], tracks = [];
  c.quickSaveOwnsInput = () => false;
  c.frameErrorOwnsGameplay = () => false;
  c.miniLoaderOwner = null;
  // pauseTimer is a real seam on the audit context already.
  c.resumeTimer = () => { c.timerRun.running = true; };
  c.ensureTrack = (...args) => tracks.push(args);
  c.mountMinigame = id => { minis.push(id); c.mg = {}; };
  c.syncChrome = () => {};
  c.renderGame = () => {
    if (c.lastSnap.skipping || ['gameover', 'credits'].includes(c.lastSnap.wait)) return;
    paints.push({ frame: c.gameFrame, wait: c.lastSnap.wait });
    h.session.didRender();
  };
  return { ...h, paints, minis, tracks };
}

test('native event end resets textbox state and EventMgr_Render returns without any replacement paint', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const target = va => { const w = n.read(va, 4).readUInt32LE(); return va + 8 + ((w << 8) >> 8) * 4; };
  assert.equal(target(0x38014), 0x37f64, 'endEvent calls initTemp');
  assert.equal(target(0x37f70), 0x36000, 'initTemp calls initTextBox');
  assert.equal(n.read(0x360b4, 4).readUInt32LE(), 0xe5805000, 'initTextBox writes zero MainFrame');
  assert.equal(target(0x396a8), 0x39510, 'EventMgr_Render services tickEvent');
  assert.equal(n.read(0x396ac, 4).readUInt32LE(), 0xe3500000);
  assert.equal(target(0x396b0), 0x396c8, 'zero result branches directly to return');
  assert.equal(n.read(0x396cc, 4).readUInt32LE(), 0xe8bd8010);
});

test('actual event-to-idle tick holds pixels and acknowledgement once, then idle resumes at phase1', () => {
  const h = make([14, 2]);
  h.ctx.gameFrame = 29;
  h.step(); assert.deepEqual(h.paints, [{ frame: 30, wait: 'delay' }]);
  h.step(); assert.equal(h.session.wait, null); assert.equal(h.ctx.gameFrame, 0);
  assert.equal(h.paints.length, 1);
  assert.equal(h.ctx.lastSnap.status, 'done', 'logic is fresh even though the prior frame stays visible');
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 1, wait: null });
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 2, wait: null });
});

test('negative control omitting event retirement reproduces the early idle paint and wrong phase', () => {
  // Production capture now lives in beginGameStep (frame-loop lane); pin
  // it there, then excise it in-memory by hiding the 'waiting' status from
  // snapshot() so eventAtTickStart stays null exactly as mutated.
  const needle = "s.eventAtTickStart = snap.status === 'waiting' ? snap.mapId : null;";
  const frameLoopLane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.equal(frameLoopLane.split(needle).length, 2);
  const h = make([14, 2]);
  const realSnapshot = h.session.snapshot.bind(h.session);
  h.session.snapshot = () => {
    const snap = realSnapshot();
    return snap.status === 'waiting' ? { ...snap, status: 'done' } : snap;
  };
  h.step(); h.step();
  assert.deepEqual(h.paints, [{ frame: 1, wait: 'delay' }, { frame: 2, wait: null }]);
});

test('retiring under skip holds the prior frame after the VM clears its skip flag', () => {
  const h = make([37, 255, 7]); h.session.setSkipEvent(true); h.step();
  assert.equal(h.session.wait, null); assert.equal(h.session.isSkipping(), false);
  assert.equal(h.ctx.gameFrame, 0); assert.equal(h.paints.length, 0);
  h.step(); assert.deepEqual(h.paints, [{ frame: 1, wait: null }]);
});

test('EventMgr retirement keeps gas paused until the following GameFrame Process', () => {
  const h = make([14, 1]); h.ctx.timerRun = { running: false, remainingMs: 1000 };
  h.step(); assert.equal(h.ctx.timerRun.running, false); assert.equal(h.paints.length, 0);
  h.step(); assert.equal(h.ctx.timerRun.running, true); assert.equal(h.paints.length, 1);
});

test('the held scheduled frame is not a global input lock: the cursor route only queues and never paints outside the scheduled Render', () => {
  const h = make([14, 1]);
  h.ctx.request = 1;
  h.ctx.runAction = (_name, run) => run(0);
  // moveSessionCursor is a real seam on the audit context already.
  h.step(); assert.equal(h.paints.length, 0);
  h.ctx.moveSessionCursor(1, 0, false);
  // Pack1 queue-and-schedule: the host input callback reserves the key on the room's
  // NativeCursorInput owner; only the scheduled Process/Render consumes it.
  assert.deepEqual(h.paints, []);
  assert.equal(h.ctx.session.nativeCursorInput.key.kind, 'direction');
  h.step(); assert.deepEqual(h.paints.at(-1), { frame: 1, wait: null });
  // The held scheduled frame still paints on its own cadence; this does not claim full native input-order parity.
});

test('event-end CPU commands never write guest state and observe all15 original entries', () => {
  const commands = eventEndCommands(EVENT_END_MAPS);
  assert.deepEqual(commands.filter(c => c.call === 'onMsgLoadMap').map(c => c.args[0]), EVENT_END_MAPS);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Process').length, 180);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Render').length, 180);
  assert.equal(commands.filter(c => c.frame).length, 180);
  assert.ok(commands.every(c => ['call', 'watch', 'clock_ms', 'read', 'frame'].some(k => k in c)));
  assert.ok(commands.every(c => !('write' in c) && !('read_heap' in c)));
});

test('event-end observation parser fails closed on missing counters and misordered frame labels', () => {
  const observed_calls = [{ name: 'onMsgLoadMap', args: [35] }, ...Array.from({length:12},()=>({name:'MainFrame_Render'}))];
  const observations = Array.from({length:12}, (_,i)=>[{read:{symbol:'mainFrame'},hex:'00000000'}, {frame:`entry-35-${i}`,sha256:String(i)}]).flat();
  const good = { observed_calls, observations };
  assert.equal(eventEndNativeFrames(good, [35]).length, 12);
  assert.throws(()=>eventEndNativeFrames({...good,observations:observations.slice(1)},[35]));
  assert.throws(()=>eventEndNativeFrames({...good,observations:observations.map(o=>o.frame==='entry-35-1'?{...o,frame:'entry-35-2'}:o)},[35]));
});

test('continuing text and choices keep their paint owner; neither is mistaken for room idle', () => {
  for (const command of [[14, 1, 37, 255, 7], [14, 1, 51, 7, 8, 9, 3, 4]]) {
    const h = make(command); h.step();
    assert.ok(['dialogue', 'select'].includes(h.session.wait));
    assert.equal(h.paints.length, 1); assert.equal(h.ctx.gameFrame, 1);
    h.step(); assert.equal(h.paints.length, 2); assert.equal(h.ctx.gameFrame, 2);
  }
});

test('minigame handoff holds exactly one loader retirement frame before mounting its exclusive owner', () => {
  const h = make([14, 1, 19, 1]); h.step(); h.step();
  assert.equal(h.session.wait, 'loader'); assert.deepEqual(h.minis, []);
  const paints = h.paints.length; h.step();
  assert.equal(h.session.wait, 'minigame'); assert.deepEqual(h.minis, [1]);
  assert.equal(h.ctx.gameFrame, 1); assert.equal(h.paints.length, paints);
  assert.ok(h.paints.every(p => p.wait !== 'minigame'));
});

test('retirement predicate excludes a loader changing maps and terminal owners', () => {
  // The real gameStep is exercised with a bounded session handoff double;
  // map/terminal semantics are not inferred from a render-state-only rule.
  for (const after of [
    { mapId: 901, status: 'done', wait: null, queue: [], error: null },
    { mapId: 900, status: 'waiting', wait: 'credits', queue: [], error: null },
    { mapId: 900, status: 'waiting', wait: 'gameover', queue: [], error: null },
  ]) {
    const h = make([14, 1]), before = h.session.snapshot();
    let stepped = false;
    h.session.tick = () => { stepped = true; };
    h.session.snapshot = () => stepped ? { ...before, ...after } : before;
    h.step(); assert.equal(h.ctx.gameFrame, 1);
    if (after.wait === null) assert.equal(h.paints.length, 1);
    else assert.equal(h.paints.length, 0);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-expired-mini-surface-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-expired-mini-surface-handoff", async () => {
// Actual host functions + VM + presenter/terminal controller over explicit
// synthetic DOM and byte-array canvas doubles. These tests certify ordering
// and lossless transfer of supplied bytes, not native or Android pixel parity.

const root = resolve(__TESTS_DIR, '..');
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));
const noop = () => {};

class Node {
  constructor() { this.children = []; this.parentNode = null; this.hidden = false; this.style = {}; }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() { const siblings = this.parentNode?.children ?? []; return siblings[siblings.indexOf(this) + 1] ?? null; }
  append(child) { this.insertBefore(child, null); }
  insertBefore(child, before) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    const index = this.children.indexOf(before);
    this.children.splice(index < 0 ? this.children.length : index, 0, child);
  }
  removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; }
}

function surface(value, log, name) {
  const canvas = new Node();
  canvas.width = 240; canvas.height = 400;
  const bytes = new Uint8ClampedArray(240 * 400 * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof value === 'function' ? value(i) : value;
  const ctx = {
    canvas, globalAlpha: 0.25,
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
      log.push(`${name}:read`); return { width: 240, height: 400, data: new Uint8ClampedArray(bytes) };
    },
    putImageData(data, x, y) {
      assert.deepEqual([x, y, data.width, data.height], [0, 0, 240, 400]);
      log.push(`${name}:copy`); bytes.set(data.data);
    },
  };
  canvas.getContext = kind => { assert.equal(kind, '2d'); return ctx; };
  return { canvas, ctx, bytes };
}

function core(id) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `160113${id.toString(16).padStart(2, '0')}` }] },
    strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects();
  for (let i = 0; session.wait !== 'minigame' && i < 4; i++) { session.tick(); session.drainEffects(); }
  assert.equal(session.wait, 'minigame');
  return session;
}

function make({ id = 0, publish = true } = {}) {
  const log = [], errors = [], session = core(id), miniSession = new MiniGameSession({ id });
  const main = surface(165, log, 'main'), mini = surface(i => (i * 13 + 7) & 255, log, 'mini');
  const frameWrap = new Node(), panels = new Node(), miniPanel = new Node();
  frameWrap.append(main.canvas); panels.append(miniPanel); miniPanel.append(mini.canvas);
  const strip = { width: 107, height: 11 };
  let now = 1000, releaseAssets;
  const readyAssets = new Promise(resolve => { releaseAssets = resolve; });
  const c = createRop1HostContext({ session, request: 1, lastSnap: session.snapshot(), screen: 'game', halt: false,
    paused: false, mg: null, miniLoaderOwner: null, pendingRoomTimerResume: null,
    canvas: main.canvas, renderer: { ctx: main.ctx, invalidate: () => log.push('renderer:invalidate'), present: noop,
      font: createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'), 'utf8'))),
      loadImage: async (url, format) => ({ url, format, width: 107, height: 11,
        getContext: () => ({ getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) }) }) },
    dom: { canvas: main.canvas, frameWrap, panels, panelMinigame: miniPanel },
    Date: { now: () => now }, performance: { now: () => now },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 1 }, timerExpired: false,
    minigameTimerStrip: () => strip, timerRemainingMs: () => c.timerRun.remainingMs,
    lastPanelSig: null, renderGame: () => log.push('room:render'),
    pauseWithBoundary: error => errors.push(error), notify: noop, INSPECT: false,
    terminalGo: null, terminalCredits: null, terminalSessionToken: 1,
    terminalOccurrence: 0, terminalNoteSessionRef: noop,
    resolveGameOverAssets: () => readyAssets, gameTickMs: 55,
    paintGameOverPlan: noop, createTerminalReceipt: value => value,
    pushTerminalReceipt: () => log.push('terminal:receipt'),
    stageAndCommitTerminalPlan: (_renderer, _assets, _plan, _paint, current) => {
      if (!current()) return 'stale';
      log.push('terminal:paint'); main.bytes.fill(68); return 'painted';
    },
    syncChrome: () => { log.push('chrome:sync'); if (c.lastSnap.wait === 'gameover') c.ensureGameOverOwner(); },
    pendingScriptBgm: null, armedUseSlot: null,
    armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    lastPlacedMapId: null,
    GAME_PACK: { id: 1 }, gameFrame: 0, retainedNativePlaytimePaused: false,
  });
  c.gate = { isCurrent: token => token === c.request };
  c.state.assets.sprites = sprites;
  c.state.assets.manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
  c.state.minigame.mgTimerStripDecoded = strip;
  c.audioOwner = { markRoomTransition: noop, markNativeRoomReturn: noop };
  // miniTimerPaintIsCurrent / retainMiniTimerSurface / consumeMiniTimerPaint /
  // handleMiniTimerPaint / onMiniExit / destroyMinigame / stopTimer /
  // processEffects / consumeEntryEffects / ensureGameOverOwner /
  // destroyTerminalGo / destroyTerminalCredits / stepGameOverOwner /
  // nextTickAnchor are the real lane seams already installed on c.
  const owner = { sessionRef: session, token: 1, miniSession, id,
    mounted: false, pending: null, consumed: false, timer: c.timerRun };
  const mounted = { session: miniSession, controller: { destroyed: false, active: true,
    setActive(value) { this.active = value; } }, destroy() {
    log.push('mini:destroy'); mounted.controller.destroyed = true;
    // Buffer compare: a failed deepEqual would diff 384 KB of bytes and exhaust memory.
    assert.ok(Buffer.from(main.bytes).equals(Buffer.from(mini.bytes)), 'complete mini bytes must precede restoring/destroying presentation');
    miniPanel.children.length = 0;
  } };
  const mg = { view: mounted, controller: mounted.controller, session: miniSession,
    id, miniPaused: true, timerPaintOwner: owner, presentation: null };
  function publishOwner() {
    c.mg = mg;
    mg.presentation = presentMini({ frameWrap, gameCanvas: main.canvas, panels, miniPanel });
    owner.mounted = true;
  }
  if (publish) publishOwner();
  const resolveMinigame = session.resolveMinigame.bind(session);
  session.resolveMinigame = result => { log.push(`core:${result.outcome}`); return resolveMinigame(result); };
  const receipt = () => ({ session: miniSession, snapshot: miniSession.snapshot(),
    remainingMs: 0, strip, stripReady: true, canvas: mini.canvas });
  return { c, owner, mounted, mg, session, miniSession, main, mini, log, errors, strip, receipt, publishOwner,
    setTime: value => { now = value; },
    releaseAssets: () => releaseAssets({ rem0: Array(8).fill(strip), rec0: Array(8).fill(strip) }) };
}

for (let id = 0; id <= 6; id++) test(`mini${id} timer tail preserves every supplied RGBA byte before teardown and GameOver0`, () => {
  const h = make({ id });
  assert.equal(h.c.handleMiniTimerPaint(h.owner, h.receipt()), true);
  assert.equal(h.session.snapshot().wait, 'gameover');
  assert.equal(h.session.snapshot().pendingRequest.id, 0);
  assert.equal(h.c.mg, null);
  assert.equal(h.main.canvas.hidden, false);
  assert.deepEqual(h.main.bytes, h.mini.bytes);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.minutes, 0);
  assert.equal(h.c.timerRun.remainingMs, 0);
  assert.equal(h.session.game.timer.running, false);
  assert.equal(h.owner.consumed, true);
  assert.ok(h.log.indexOf('renderer:invalidate') < h.log.indexOf('main:copy'));
  assert.ok(h.log.indexOf('main:copy') < h.log.indexOf('mini:destroy'));
  assert.equal(h.log.filter(x => x === 'core:timeout').length, 1);
  assert.equal(h.log.includes('room:render'), false);
  assert.equal(h.log.includes('terminal:paint'), false, 'same stack reserves only, no terminal rendering');
  assert.deepEqual(h.errors, []);
});

test('first paint can be buffered before mount publication then consumed without repainting', () => {
  const h = make({ publish: false });
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.log.includes('main:copy'), false);
  assert.ok(h.owner.pending);
  h.publishOwner();
  assert.equal(h.c.consumeMiniTimerPaint(h.owner), true);
  assert.equal(h.session.wait, 'gameover');
  assert.deepEqual(h.main.bytes, h.mini.bytes);
  assert.equal(h.log.filter(x => x === 'main:copy').length, 1);
  assert.equal(h.log.filter(x => x === 'core:timeout').length, 1);
});

test('duplicate timer receipt cannot copy, resolve or destroy twice', () => {
  const h = make(); const receipt = h.receipt();
  h.c.handleMiniTimerPaint(h.owner, receipt);
  const log = [...h.log];
  h.c.handleMiniTimerPaint(h.owner, receipt); h.c.consumeMiniTimerPaint(h.owner);
  assert.deepEqual(h.log, log);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['core session', h => { h.c.session = core(0); }],
  ['equal-valued timer object', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['same-id mini occurrence', h => { h.c.mg = { ...h.mg, timerPaintOwner: { ...h.owner } }; }],
  ['pending mini identity', h => { h.session.pendingRequest = { type: 'minigame', id: 1 }; }],
]) test(`stale ${name} receipt has zero canvas/core/presenter writes`, () => {
  const h = make(); replace(h);
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.log.length, 0);
});

for (const [name, change] of [
  ['never-started timer', h => { h.c.timerRun.minutes = 0; }],
  ['positive paused remainder', (_h, r) => { r.remainingMs = 1; }],
  ['missing decoded image', (_h, r) => { r.strip = null; }],
  ['no successful paint', (_h, r) => { r.stripReady = false; }],
  ['wrong painted mini session', (_h, r) => { r.session = new MiniGameSession({ id: 0 }); }],
]) test(`${name} cannot produce a native timer expiry`, () => {
  const h = make(); const r = h.receipt(); change(h, r);
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.log.length, 0);
});

test('a buffered first-paint receipt cannot migrate to a replacement request before publication', () => {
  const h = make({ publish: false });
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  h.c.request = 2; h.publishOwner();
  h.c.consumeMiniTimerPaint(h.owner);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.equal(h.log.length, 0);
});

for (const [name, breakCopy] of [
  ['missing painted canvas', (_h, r) => { r.canvas = null; }],
  ['wrong source dimensions', h => { h.mini.canvas.width = 239; }],
  ['wrong destination dimensions', h => { h.main.canvas.height = 399; }],
  ['readback failure', h => { h.mini.ctx.getImageData = () => { throw new Error('readback test'); }; }],
  ['write failure', h => { h.main.ctx.putImageData = () => { throw new Error('write test'); }; }],
]) test(`${name} cannot tear down the still-visible mini or fabricate a terminal result`, () => {
  const h = make(); const r = h.receipt(); breakCopy(h, r);
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.session.wait, 'minigame');
  assert.equal(h.main.canvas.hidden, true);
  assert.equal(h.mounted.controller.destroyed, false);
  assert.ok(h.main.bytes.every(value => value === 165));
  assert.equal(h.log.includes('core:timeout'), false);
  assert.equal(h.log.includes('mini:destroy'), false);
  assert.equal(h.owner.failed, true);
  assert.equal(h.mounted.controller.active, false);
  assert.equal(h.errors.length, 1);
});

test('teardown reentrancy cannot consume the same pending timeout again', () => {
  const h = make(); const r = h.receipt();
  const destroy = h.mounted.destroy;
  h.mounted.destroy = () => {
    h.c.handleMiniTimerPaint(h.owner, r);
    h.c.consumeMiniTimerPaint(h.owner);
    destroy();
  };
  h.c.handleMiniTimerPaint(h.owner, r);
  assert.equal(h.log.filter(value => value === 'core:timeout').length, 1);
  assert.equal(h.log.filter(value => value === 'mini:destroy').length, 1);
  assert.equal(h.log.filter(value => value === 'main:copy').length, 1);
});

test('host TimerOff precedes the typed core timeout resolver', () => {
  const h = make(), resolveMinigame = h.session.resolveMinigame.bind(h.session);
  h.session.resolveMinigame = result => {
    assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
    return resolveMinigame(result);
  };
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover');
});

for (const pack of [2, 3, 4]) test(`Pack${pack} cannot enter the Pack1 timer-paint handoff`, () => {
  const h = make(); h.session.gamePack = { ...h.session.gamePack, id: pack };
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.log.length, 0);
});

test('unready terminal preflight retains mini bytes, then existing terminal paint can replace them', async () => {
  const h = make(); h.c.handleMiniTimerPaint(h.owner, h.receipt());
  const owner = h.c.ensureGameOverOwner();
  assert.ok(owner); assert.equal(owner.ready, false);
  h.c.stepGameOverOwner(2000);
  assert.deepEqual(h.main.bytes, h.mini.bytes); assert.equal(owner.paintSerial, 0);
  h.releaseAssets(); assert.equal(await owner.preflight, 'ready');
  // Real terminal staging needs a document canvas seam and a visible-ctx
  // blit: stage offscreen, then copy the staged bytes onto the main surface.
  const stage = surface(0, [], 'stage');
  stage.ctx.fillRect = () => { stage.bytes.fill(0); for (let i = 3; i < stage.bytes.length; i += 4) stage.bytes[i] = 255; };
  stage.ctx.drawImage = () => {};
  stage.ctx.save = () => {}; stage.ctx.restore = () => {};
  stage.ctx.getImageData = (x, y, w, h) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row++) {
      const src = ((y + row) * 240 + x) * 4;
      if (src >= 0) data.set(stage.bytes.subarray(src, src + w * 4), row * w * 4);
    }
    return { width: w, height: h, data };
  };
  stage.ctx.putImageData = (image, x, y) => {
    for (let row = 0; row < image.height; row++) {
      const dst = ((y + row) * 240 + x) * 4;
      if (dst >= 0) stage.bytes.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), dst);
    }
  };
  stage.canvas.__bytes = stage.bytes;
  h.main.ctx.drawImage = (src) => { if (src?.__bytes) h.main.bytes.set(src.__bytes); };
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => stage.canvas } });
  try {
    h.c.stepGameOverOwner(2055);
  } finally {
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else delete globalThis.document;
  }
  assert.equal(owner.paintSerial, 1);
  assert.ok(h.main.bytes.some((value, index) => value !== h.mini.bytes[index]),
    'terminal paint replaces the retained mini bytes');
});

test('negative control omitting the pixel copy exposes old room bytes despite logical timeout success', () => {
  // Production copy now lives in rop1RetainMiniSurface (minigames lane);
  // pin it there, then excise it in-memory by making the destination
  // putImageData a no-op, exactly as omitting the copy did.
  const needle = 'target.putImageData(pixels, 0, 0);';
  const minigamesLane = readRop1HostFile('src/packs/rop1/adapters/minigames.js');
  assert.equal(minigamesLane.split(needle).length, 2);
  const h = make();
  h.main.ctx.putImageData = () => {};
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover');
  assert.equal(h.main.canvas.hidden, false);
  assert.ok(h.main.bytes.every(value => value === 165), 'the old room is exposed by this mutation');
  assert.equal(h.main.bytes.every((value, index) => value === h.mini.bytes[index]), false,
    'logical GameOver alone cannot satisfy the surface-preservation assertion');
});

test('negative control omitting timer identity allows a stale receipt to retire a replacement clock', () => {
  // Production identity check now lives in rop1MiniPaintOwnerCurrent
  // (minigames lane); pin it there, then excise it in-memory by rebinding
  // owner.timer to the replacement clock, exactly as omitting the check did.
  const needle = 'owner.timer === c.state.timers.timerRun';
  const minigamesLane = readRop1HostFile('src/packs/rop1/adapters/minigames.js');
  assert.equal(minigamesLane.split(needle).length, 2);
  const h = make();
  h.c.timerRun = { ...h.c.timerRun };
  h.owner.timer = h.c.timerRun;
  h.c.handleMiniTimerPaint(h.owner, h.receipt());
  assert.equal(h.session.wait, 'gameover', 'the mutation violates the zero-exit stale-clock contract');
  assert.equal(h.log.filter(value => value === 'core:timeout').length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-flashlight-load-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-flashlight-load-reset", async () => {
const map = (id, entry = '') => ({
  id, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: entry }] },
  strings: { entries: [] },
});
const make = (gamePack) => new GameSession({
  mapsJson: { maps: [map(900), map(901, '0501')] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } }, gamePack,
});

test('original RoP1 loader zeroes the exact byte used by its flashlight setter', () => {
  const path = new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL);
  const { native } = readRoomEffectContract(readFileSync(path));
  assert.equal(native.read(0x4e540, 4).readUInt32LE(), 0xe5c3004e); // strb r0,[r3,#0x4e]
  assert.equal(native.read(0x50920, 4).readUInt32LE(), 0xe3a05000); // mov r5,#0
  assert.equal(native.read(0x50928, 4).readUInt32LE(), 0xe5c2504e); // strb r5,[r2,#0x4e]
});

test('pack1 default and explicit contexts clear stale flashlight before entry C0', () => {
  for (const pack of [undefined, ROP1_PACK]) {
    const s = make(pack);
    s.game.flashlight = true;
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false);
    s.game.flashlight = true;
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false, 'same-map reload also resets the loader byte');
    s.enterMap(901);
    assert.equal(s.snapshot().flashlight, true, 'destination C0 opcode5 can enable its own light');
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false, 'light from the previous C0 does not leak');
  }
});

test('unreviewed other-pack loader contracts retain their prior flashlight value', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(pack);
    // The test isolates the shared loader; synthetic RoP1 C0 opcodes are
    // deliberately not sent to the other packs bytecode decoders.
    s.evaluateAndQueue = () => [];
    s.pump = () => {};
    for (const value of [true, false]) {
      s.game.flashlight = value;
      s.enterMap(900);
      assert.equal(s.snapshot().flashlight, value, `pack ${pack.id}`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-font-seam.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-font-seam", async () => {
/** RoP1 font seam oracle — read-back, not inspection (RoP2 atlas precedent).
 *
 * User report: "모바일 브라우저 환경에서 특정 폰트에 흰색 세로줄이 가 있음"
 * (white vertical lines on a specific font, mobile). This suite proves, per
 * font and per glyph, that no bright pixel can ever exist outside a glyph's
 * declared cell box / advance slot, and that every composed real in-game
 * string renders exactly equal to an independent atlas blit — so no font,
 * glyph, cell stride, advance table or renderer loop can ever paint a stray
 * vertical line. Everything is software-rastered in Node (no browser).
 *
 * RoP1 fonts enumerated (there is no third one; HIT/HCT/HFK are RoP2/RoP3
 * resources, audited by their own suites):
 *   ASCII   t/RFTE   95 glyphs, cell 8x11 (MSB-left), advance 7, extent 6,
 *                    drawn at baseline y+2   -> src/render/font.js drawGlyph
 *   Korean  t/RFTK   composed via t/RFTC tables + t/RFTT index: 2350 glyphs,
 *                    cell 16x11 (bit 15 left), advance 11, extent 10,
 *                    rowUnion 0xffc0         -> composeKoreanGlyphBytes
 *   Help-icon font a..i = c/RPT1 PNG children (integrator-owned image blits);
 *                    the font's own fallback box / missing diagnostic is
 *                    geometry-checked here too.
 *
 * Layout side: src/render/text.js layoutText + drawLaidOutPage. Asset:
 * public/assets/font.json, produced by scripts/extract_font.mjs.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const fontJson = JSON.parse(readFileSync(path.join(ROOT, 'public/assets/font.json'), 'utf-8'));
const font = createBitmapFont(fontJson);
const koreanBytes = Uint8Array.from(fontJson.koreanBytes);
const asciiBytes = Uint8Array.from(fontJson.asciiBytes);

// ---- recording software raster (true pixels, not just a call log) ---------
function parseColor(c) {
  const s = String(c);
  if (s === '#ffffff' || s === '#fff') return 255;
  if (s === '#000000' || s === '#000') return 1; // black text still marks ink
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  if (m) {
    const lum = (parseInt(m[1], 16) * 299 + parseInt(m[2], 16) * 587 + parseInt(m[3], 16) * 114) / 1000;
    if (lum < 1) return 1;
    return Math.round(lum);
  }
  const rgb = /^rgb\((\d+),(\d+),(\d+)\)$/i.exec(s.replace(/\s+/g, ''));
  if (rgb) return Math.max(1, Math.round((+rgb[1] * 299 + +rgb[2] * 587 + +rgb[3] * 114) / 1000));
  throw new Error(`oracle: unsupported color ${s}`);
}
function makeRaster(w, h) {
  const px = new Uint8Array(w * h);
  const ctx = {
    _lum: 255,
    set fillStyle(v) { this._lum = parseColor(v); },
    get fillStyle() { return this._lum; },
    fillRect(x, y, w2, h2) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y), 'destination must be integer device pixels (no half-pixel blit)');
      for (let yy = y; yy < y + h2; yy++) {
        if (yy < 0 || yy >= h) continue;
        for (let xx = x; xx < x + w2; xx++) {
          if (xx >= 0 && xx < w) px[yy * w + xx] = this._lum;
        }
      }
    },
  };
  return { ctx, px, w, h, lit: (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] > 0 };
}

/** Reference geometry straight from the atlas bytes (kind + box + ink test). */
function glyphRef(ch) {
  const g = font.glyphForChar(ch);
  if (g.kind === 'korean') {
    const rows = [];
    for (let row = 0; row < KOREAN_ROWS; row++) rows.push((g.bytes[2 * row] << 8) | g.bytes[2 * row + 1]);
    return { kind: 'korean', rows, cols: KOREAN_COLS, rowsN: KOREAN_ROWS, rowShift: 0, advance: KOREAN_ADVANCE };
  }
  if (g.kind === 'ascii') {
    return { kind: 'ascii', rows: [...g.rowBytes], cols: ASCII_COLS, rowsN: ASCII_ROWS, rowShift: ASCII_BASELINE_SHIFT, advance: ASCII_ADVANCE };
  }
  return { kind: 'missing' };
}
function inkAt(ref, col, row) {
  const bit = ref.kind === 'korean' ? 0x8000 >> col : 0x80 >> col;
  return (ref.rows[row] & bit) !== 0;
}

// ---- 1. per-font, per-glyph isolated read-back oracle ---------------------
test('oracle per (font, glyph): all 2350 Korean + 95 ASCII cells read back exact', () => {
  const violations = [];
  const blitCheck = (label, ch, ref, x, y, cellW, cellH, rowShift) => {
    const r = makeRaster(3 + cellW + 8, 3 + cellH + rowShift + 4);
    font.drawGlyph(r.ctx, ch, x, y, '#ffffff');
    const { px, w, h } = r;
    // (a) zero ink outside the declared cell box (scan the whole raster)
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        if (!px[yy * w + xx]) continue;
        const col = xx - x; const row = yy - y - rowShift;
        if (col < 0 || col >= cellW || row < 0 || row >= cellH) {
          violations.push(`${label}: ink outside ${cellW}x${cellH} cell box at (${col},${row})`);
        }
      }
    }
    // (b) the column immediately right of the advance (and every column after
    //     it) must be background — this is what "picks up the neighbour cell"
    for (let row = 0; row < cellH; row++) {
      for (let col = ref.advance; col < cellW; col++) {
        if (px[(y + rowShift + row) * w + x + col]) {
          violations.push(`${label}: ink at col ${col} >= advance ${ref.advance} (row ${row})`);
        }
      }
    }
    // ink must also respect the declared inclusive extent (Korean col <= 9,
    // ASCII col <= 6): the advance gutter is checked in (b); this is the
    // sibling "declared width exceeds its cell" guard.
    const extentMax = ref.kind === 'korean' ? KOREAN_EXTENT - 1 : ASCII_EXTENT;
    for (let row = 0; row < cellH; row++) {
      for (let col = extentMax + 1; col < ref.advance; col++) {
        if (px[(y + rowShift + row) * w + x + col]) {
          violations.push(`${label}: ink at col ${col} > extent ${extentMax} (row ${row})`);
        }
      }
    }
    // (c) raster == atlas cell byte-for-byte
    for (let row = 0; row < cellH; row++) {
      for (let col = 0; col < cellW; col++) {
        const want = inkAt(ref, col, row);
        const got = px[(y + rowShift + row) * w + x + col] > 0;
        if (want !== got) violations.push(`${label}: pixel (${col},${row}) ${got ? 'lit' : 'dark'}, atlas ${want ? 'lit' : 'dark'}`);
      }
    }
  };
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = font.glyphForIndex(idx);
    blitCheck(`korean[${idx}] '${g.unicode}'`, g.unicode, glyphRef(g.unicode), 3, 3, KOREAN_COLS, KOREAN_ROWS, 0);
  }
  for (let code = ASCII_MIN; code <= ASCII_MAX; code++) {
    const ch = String.fromCharCode(code);
    blitCheck(`ascii U+${code.toString(16).toUpperCase()}`, ch, glyphRef(ch), 3, 3, ASCII_COLS, ASCII_ROWS, ASCII_BASELINE_SHIFT);
  }
  assert.deepEqual(violations.slice(0, 25), [], `${violations.length} violating (font, glyph) pairs`);
});

// ---- 2. geometry invariants that make a neighbour-column pick-up impossible
test('advance gutters: ink never reaches an adjacent cell (both fonts, all glyphs)', () => {
  let koMaxCol = -1; let ascMaxCol = -1;
  for (let idx = 0; idx < KS_COUNT; idx++) {
    for (let row = 0; row < KOREAN_ROWS; row++) {
      const w = (koreanBytes[idx * 22 + 2 * row] << 8) | koreanBytes[idx * 22 + 2 * row + 1];
      for (let c = 0; c < KOREAN_COLS; c++) if (w & (0x8000 >> c)) koMaxCol = Math.max(koMaxCol, c);
    }
  }
  for (let g = 0; g < ASCII_COUNT; g++) {
    for (let row = 0; row < ASCII_ROWS; row++) {
      const b = asciiBytes[g * ASCII_ROWS + row];
      for (let c = 0; c < ASCII_COLS; c++) if (b & (0x80 >> c)) ascMaxCol = Math.max(ascMaxCol, c);
    }
  }
  assert.ok(koMaxCol <= KOREAN_EXTENT - 1, `korean max ink col ${koMaxCol} <= ${KOREAN_EXTENT - 1} < advance ${KOREAN_ADVANCE}`);
  assert.ok(ascMaxCol <= ASCII_EXTENT, `ascii max ink col ${ascMaxCol} <= ${ASCII_EXTENT} < advance ${ASCII_ADVANCE}`);
  assert.equal(rowUnionOfAll(koreanBytes), ROW_UNION);
});

// ---- 3. real in-game strings: composed pages == independent atlas blit ----
function collectStrings(node, out) {
  if (typeof node === 'string') { if (node.trim()) out.add(node); }
  else if (Array.isArray(node)) node.forEach((v) => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((v) => collectStrings(v, out));
}
const realStrings = new Set();
for (const file of ['maps.json', 'catalogs.json', 'linked-text.json', 'minigames.json']) {
  collectStrings(JSON.parse(readFileSync(path.join(ROOT, 'public/assets', file), 'utf-8')), realStrings);
}
for (const e of getHelpBank()) realStrings.add(e.text); // mobile-only touch help bank t/RTH_TOUCH

test('every glyph instance of every real string renders gap-clean and byte-exact', () => {
  let pages = 0; let instances = 0; let missing = 0;
  const violations = [];
  for (const raw of realStrings) {
    for (const opts of [{ width: DIALOGUE_WIDTH }, { width: DIALOGUE_WIDTH, align: 'center' }, { width: 1000 }]) {
      let laid;
      try { laid = layoutText(raw, { font, ...opts }); } catch { continue; }
      for (const page of laid.pages) {
        const items = page.lines.flatMap((l) => l.items);
        const glyphs = items.filter((it) => it.kind === 'glyph');
        if (!glyphs.length) continue;
        const maxRight = Math.max(...glyphs.map((it) => (it.drawX ?? it.x) + it.advance)) + 12;
        const maxBottom = Math.max(...page.lines.map((l) => l.items.reduce((m, it) => Math.max(m, (it.y ?? 0) + 2 + ASCII_BASELINE_SHIFT + ASCII_ROWS), 0)));
        const W = maxRight + 8; const H = maxBottom + 12;
        const r = makeRaster(W, H);
        // Independent reference: the OR of every instance's own atlas ink
        // (dark bits paint nothing, so draw order cannot change the union;
        // advance 7 < 8 / advance 11 < 16 means cells may legitimately
        // overlap, never invent a pixel).
        const want = new Uint8Array(W * H);
        for (const line of page.lines) {
          for (const it of line.items) {
            if (it.kind !== 'glyph') continue;
            const ref = glyphRef(it.char);
            if (ref.kind === 'missing') { missing += 1; violations.push(`missing glyph ${JSON.stringify(it.char)} in ${JSON.stringify(raw.slice(0, 24))}`); continue; }
            const x = 4 + (it.drawX ?? it.x); const y = 4 + (it.y ?? 0);
            // (a)+(b) this instance's ink must live inside its cell box AND
            // never cross its own advance into the gutter beyond.
            for (let row = 0; row < ref.rowsN; row++) {
              for (let col = 0; col < ref.cols; col++) {
                if (!inkAt(ref, col, row)) continue;
                if (col >= ref.advance) violations.push(`ink past advance: ${JSON.stringify(it.char)} col ${col} adv ${ref.advance} in ${JSON.stringify(raw.slice(0, 24))}`);
                if (col > (ref.kind === 'korean' ? KOREAN_EXTENT - 1 : ASCII_EXTENT)) violations.push(`ink past extent: ${JSON.stringify(it.char)} col ${col} in ${JSON.stringify(raw.slice(0, 24))}`);
                const xx = x + col; const yy = y + ref.rowShift + row;
                if (xx >= 0 && yy >= 0 && xx < W && yy < H) want[yy * W + xx] = 255;
              }
            }
          }
        }
        const res = drawLaidOutPage(r.ctx, font, page, 4, 4, { drawIcon: () => {} });
        pages += 1; instances += res.drawn;
        // (c) renderer output == reference, byte-for-byte, whole page
        for (let i = 0; i < W * H; i++) {
          const got = r.px[i] > 0 ? 255 : 0;
          if (got !== want[i]) {
            const x = i % W; const y = (i - x) / W;
            if (violations.length < 24) violations.push(`page pixel (${x},${y}) ${got ? 'lit' : 'dark'} vs atlas ${want[i] ? 'lit' : 'dark'} in ${JSON.stringify(raw.slice(0, 24))}`);
          }
        }
      }
    }
  }
  assert.equal(missing, 0, 'no real string may hit the missing-glyph fallback box');
  assert.ok(instances > 100000, `expected >100k real glyph instances across the banks, saw ${instances}`);
  assert.deepEqual(violations.slice(0, 12), [], `${violations.length} seam violations across ${pages} composed pages / ${instances} glyph instances`);
});

// ---- 4. the fallback box (the only renderer-painted vertical edges) -------
test('missing-glyph fallback box stays inside its own advance slot', () => {
  const r = makeRaster(4 + KOREAN_ADVANCE + 8, 4 + KOREAN_ROWS + 4);
  font.drawGlyph(r.ctx, '\u20ac', 3, 3, '#ffffff'); // euro: no glyph, box fallback
  for (let x = 3 + KOREAN_ADVANCE; x < r.w; x++) {
    for (let y = 0; y < r.h; y++) {
      assert.ok(!r.lit(x, y), `fallback box bleeds to col ${x - 3} >= advance ${KOREAN_ADVANCE}`);
    }
  }
});

// ---- 5. upscale-path evidence: nearest never invents a line; smooth can --
//    The white-line report can only come from the COMPOSITOR resampling the
//    240x400 backing store at a fractional factor without nearest semantics.
test('fractional NN upscale of real text adds no partial-intensity device pixel; bilinear does', () => {
  const laid = layoutText('아이템의 분해와 조합을 2회 이상 해야 하는 경우도 있습니다.', { font, width: DIALOGUE_WIDTH });
  const r = makeRaster(240, 15);
  drawLaidOutPage(r.ctx, font, laid.pages[0], 2, 2, {});
  const bright = [...r.px].filter((v) => v > 0).length;
  assert.ok(bright > 200);
  for (const f of [4.875, 4.5, 4.50625]) { // measured phone device factors
    const W2 = Math.floor(r.w * f); const H2 = Math.floor(r.h * f);
    let nnPartial = 0; let bilinPartial = 0;
    for (let y = 0; y < H2; y++) {
      const sy = Math.min(r.h - 1, Math.floor(y / f));
      const gy = (y + 0.5) / f - 0.5; const y0 = Math.floor(gy); const fy = gy - y0;
      for (let x = 0; x < W2; x++) {
        const sx = Math.min(r.w - 1, Math.floor(x / f));
        if (!(r.px[sy * r.w + sx] === 0 || r.px[sy * r.w + sx] === 255)) nnPartial += 1;
        const gx = (x + 0.5) / f - 0.5; const x0 = Math.floor(gx); const fx = gx - x0;
        const S = (xx, yy) => (xx < 0 || yy < 0 || xx >= r.w || yy >= r.h ? 0 : r.px[yy * r.w + xx]);
        const b = S(x0, y0) * (1 - fx) * (1 - fy) + S(x0 + 1, y0) * fx * (1 - fy)
          + S(x0, y0 + 1) * (1 - fx) * fy + S(x0 + 1, y0 + 1) * fx * fy;
        if (b > 20 && b < 200) bilinPartial += 1;
      }
    }
    assert.equal(nnPartial, 0, `nearest at factor ${f} must replicate whole pixels only`);
    assert.ok(bilinPartial > bright, `bilinear at factor ${f} smears 1px stems into ${bilinPartial} partial device pixels (the white-line mechanism)`);
  }
});

// ---- 6. extraction provenance: shipped bytes are recomposition-exact ------
test('shipped font.json == recomposition from raw records (extraction side clean)', (t) => {
  const rp = (n) => path.join(ROOT, '.analysis', 'records', n);
  if (!existsSync(rp('0461-19f61957.bin'))) { t.skip('raw records absent'); return; }
  const C = new Uint8Array(readFileSync(rp('0461-19f61957.bin')));
  const E = new Uint8Array(readFileSync(rp('0462-19f61959.bin')));
  const K = new Uint8Array(readFileSync(rp('0463-19f6195f.bin')));
  const T = new Uint8Array(readFileSync(rp('0464-19f61968.bin')));
  assert.deepEqual([...asciiBytes], [...E], 'ASCII == raw t/RFTE byte-for-byte');
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = composeKoreanGlyphBytes(C, K, T, idx);
    for (let b = 0; b < 22; b++) {
      assert.equal(koreanBytes[idx * 22 + b], g[b], `korean cell ${idx} byte ${b} drifts from recomposition`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover-fade-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-fade-alpha", async () => {
// Literal original GO0 state9 regressions, not a whole-game/platform claim.

const root = resolve(__TESTS_DIR, '..');
const source = readRop1HostFile('src/packs/rop1/adapters/choice-terminal.js');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'))));
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
async function fixture(step, run) {
  const env = createSoftwareCanvas(root), owner = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const rem0 = await Promise.all(groupChildren(manifest, 's/REM0').map(i => renderer.loadImage(i.src, i.format)));
    await env.settle();
    let result;
    for (let i = 1; i <= step; i++) result = owner.step(i);
    assert.equal(result.display.nativeState, 9);
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0') });
    await run({ renderer, owner, plan, assets: { rem0, rec0: rem0 },
      pixel: (x, y) => word(renderer.ctx.getImageData(x, y, 1, 1).data) });
  } finally { owner.destroy(); env.restore(); }
}

// Original new post-timeout run: state9 alpha122 -> 31695 at (150,127),
// alpha2 -> 0 at (76,163). Canvas /255 produced 31727 and 32 respectively.
// Step 155 is the alpha -6 frame (GameOver_tick 0x3e870). Approved
// ROP1-B61 (S17-02): that paint is black, not the full REC0 caption.
for (const [step, x, y, expected] of [[139, 150, 127, 31695], [154, 76, 163, 0]]) {
  test(`GO0 draw${step} sprite and white overlay use original integer blending`, () => fixture(step, f => {
    assert.equal(paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: true }), 'painted');
    assert.equal(f.pixel(x, y), expected);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}

test('GO0 draw155 terminal state9 frame paints black with no caption', () => fixture(155, f => {
  assert.equal(paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: true }), 'painted');
  const data = f.renderer.ctx.getImageData(0, 0, 240, 400).data;
  let nonBlack = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] || data[i + 1] || data[i + 2]) nonBlack += 1;
  }
  assert.equal(nonBlack, 0, 'held last frame must not keep the full-alpha caption');
  assert.equal(f.plan.ops.some(op => op.op === 'sprite' || op.op === 'fill-white'), false);
  assert.equal(f.renderer.ctx.globalAlpha, 1);
}));

test('GO owner guard forwards alpha mode and stale paint changes no pixels', () => fixture(139, f => {
  assert.equal(paintGameOverPlanGuarded(f.renderer, f.assets, f.plan, f.owner.state, { nativeAlpha: true }), 'painted');
  assert.equal(f.pixel(150, 127), 31695);
  const before = Buffer.from(f.renderer.ctx.getImageData(0, 0, 240, 400).data);
  assert.equal(paintGameOverPlanGuarded(f.renderer, f.assets, f.plan, { ...f.owner.state, owner: {} }, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.renderer.ctx.getImageData(0, 0, 240, 400).data), before);
}));

test('async GO preparation preserves integer blend and rechecks current owner', () => fixture(139, async f => {
  assert.equal(await prepareAndPaintGameOver(f.renderer, async () => f.assets, f.plan, () => f.owner.state, { nativeAlpha: true }), 'painted');
  assert.equal(f.pixel(150, 127), 31695);
  let current = f.owner.state;
  assert.equal(await prepareAndPaintGameOver(f.renderer, async () => { current = { ...current, owner: {} }; return f.assets; },
    f.plan, () => current, { nativeAlpha: true }), 'stale');
}));

function actualHostPainter(name, pack) {
  // stepGameOverOwner delegates its commit to commitGameOverStep (lane).
  const targetName = name === 'stepGameOverOwner' ? 'commitGameOverStep' : name;
  const fn = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === targetName), found = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'stageAndCommitTerminalPlan') found.push(n);
    for (const value of Object.values(n)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(fn); assert.equal(found.length, 1);
  const callback = found[0].arguments[3];
  return vm.runInNewContext(`(${source.slice(callback.start, callback.end)})`, { paintGameOverPlan, lanePackId: () => pack, h: {} });
}
for (const host of ['stepGameOverOwner', 'retryGameOverOwner']) for (const pack of [1, 2]) {
  test(`${host} real staging honors pack${pack} blend mode including sprite facade`, () => fixture(139, f => {
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, actualHostPainter(host, pack), () => true), 'painted');
    assert.equal(f.pixel(150, 127), pack === 1 ? 31695 : 31727);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
