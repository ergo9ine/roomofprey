// Approved ROP1-B140 (S09-01): suppress the continue arrow on the blank birth
// frame of a framed textbox created inside the event pump, keeping
// pageFullyRevealed and every surrounding arrow / portrait / choice rule.
//
// Native APK reference (libroomofprey1.arm32):
// - EventMgr_isProceedTalk (0x353e8..0x35414): compares _talkPageOffset <
//   _talkPageTotalLength (0x35408..0x35410), returning 0 both when a page is
//   fully typed and on a newly created textbox where both counters are still 0
//   (EventMgr_initTextBox 0x36000 zeroes them; EventMgr_setTextBox 0x36b9c /
//   EventMgr_setTextScript 0x37584 do not touch them; EventMgr_tickTextBox
//   0x373a0 fills them on the zero-total branch 0x373b8 -> 0x37458).
// - EventMgr_drawTextFrame (0x36dbc): after HF_DrawTextAnchorH3 (0x36ea4), the
//   framed branch (0x36eac -> 0x36f34) calls EventMgr_isProceedTalk (0x36f34)
//   and, whenever it returns 0, tail-calls EventMgr_drawDnArrow (0x36114 at
//   0x36f68) at (x_off + _talkTextWidth, y + _talkFrameHeight - 8), shifting
//   1 px up when MainFrame % 6 == 1 (0x36158..0x36160). EventMgr_drawText
//   (0x370fc, 0x371f4..0x3720c) passes hasFrame = (_talkPosition <= 1), so
//   modes 2 (centered) and 3 (caption) never draw frame or arrow.
// - EventMgr_Render (0x39688) runs EventMgr_tickEvent (0x39510 at 0x396a8) —
//   which services EventMgr_tickMovie (0x37c28 at 0x3957c) BEFORE EventMgr_tick
//   (0x39380 at 0x3960c) — and then draws EventMgr_drawText (0x370fc at
//   0x3977c). Any framed textbox created by EventMgr_tick during a Render was
//   therefore painted once in the APK with 0 glyphs AND the continue arrow.
// - Approved ROP1-B140 drops the birth-frame arrow term in buildSceneState so
//   a newborn framed box shows no continue arrow on its blank first paint and
//   displays the arrow as before once pageFullyRevealed is true.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { createBitmapFont } from '../src/render/font.js';
import * as cursorModule from '../src/render/native-cursor.js';
import * as rendererModule from '../src/render/renderer.js';
import * as catalogModule from '../src/resources/catalogs.js';
import { directionParts } from '../src/resources/sprites.js';
import { fingerprintOf } from '../src/storage/saves.js';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { catalogCharacterData, extractRoomHost, makeRecordingRenderer, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const elfPath = resolve(root, '.analysis/rop4/native/libroomofprey1.arm32');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(appSource, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const noop = () => {};
const plain = (value) => JSON.parse(JSON.stringify(value));

const ARROW_INK = Object.freeze([
  [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1],
  [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2],
  [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [3, 4], [4, 4], [5, 4], [4, 5],
]);

function makeHost(command, text = 'ABCD', opcode = 37) {
  const h = makeDialogueChoiceHost(host, modules, { opcode, command, text });
  const c = h.ctx;
  Object.assign(c, {
    request: 1,
    pendingActions: [],
    paintBusy: false,
    paintOwner: { busy: () => c.paintBusy },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    requestAnimationFrame: noop,
    gameTickMs: 55,
    lastTick: 100,
    lastPlaytimeTick: 100,
    playtimeMs: 0,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    tickTimer: noop,
    resumeTimer: noop,
    revalidateMenuOwnership: noop,
    runAction: (_label, action) => action(1),
    consumeEntryEffects: noop,
  });
  vm.runInContext(
    extractHostFunctions(appSource, [
      'createPortraitTracker', 'advanceInput', 'afterResume', 'frameLoop', 'nextTickAnchor',
    ]).source,
    c,
  );
  c.GAME_PACK = { id: 1 };
  c.portraits = c.createPortraitTracker({ nativePack1: true });
  const render = c.renderGame;
  c.renderGame = (token) => {
    const row = render(token);
    return row === undefined ? undefined : Promise.resolve(row);
  };
  h.paint();
  return h;
}

function countArrowCellInk(rgba, baseX = 219, baseY = 377) {
  let count = 0;
  for (let y = baseY - 1; y <= baseY + 6; y += 1) {
    for (let x = baseX; x < baseX + 9; x += 1) {
      const idx = (y * 240 + x) * 4;
      if (rgba[idx] === 231 && rgba[idx + 1] === 48 && rgba[idx + 2] === 24 && rgba[idx + 3] === 255) {
        count += 1;
      }
    }
  }
  return count;
}

test('Approved ROP1-B140 (S09-01): marker hygiene in src/app.js and native EventMgr arrow words', {
  skip: !existsSync(elfPath) && 'Original Pack1 ELF unavailable',
}, () => {
  const buildSceneSrc = extractHostFunctions(appSource, ['buildSceneState']).source;
  assert.match(buildSceneSrc, /\/\/\s*Approved ROP1-B140 \(S09-01\):/);
  assert.doesNotMatch(buildSceneSrc, /ORIGINAL-BUG\s+S09-01/);
  assert.doesNotMatch(buildSceneSrc, /nativeBirthArrow/);

  const elf = readFileSync(elfPath);
  const blTarget = (va) => {
    const w = elf.readUInt32LE(va);
    assert.equal(w >>> 24, 0xeb, `BL @0x${va.toString(16)}`);
    return va + 8 + ((w << 8) >> 8) * 4;
  };
  // EventMgr_isProceedTalk 0x353e8: _talkPageOffset < _talkPageTotalLength.
  assert.equal(elf.readUInt32LE(0x35408), 0xe1500003, 'cmp r0, r3 @0x35408');
  assert.equal(elf.readUInt32LE(0x3540c), 0xa3a00000, 'movge r0, #0 @0x3540c');
  assert.equal(elf.readUInt32LE(0x35410), 0xb3a00001, 'movlt r0, #1 @0x35410');
  // EventMgr_drawTextFrame 0x36dbc framed tail: bl isProceedTalk; bne return; b drawDnArrow.
  assert.equal(blTarget(0x36f34), 0x353e8, 'EventMgr_drawTextFrame -> EventMgr_isProceedTalk');
  assert.equal(elf.readUInt32LE(0x36f3c), 0x1affffdb, 'bne 0x36eb0 @0x36f3c');
  assert.equal(elf.readUInt32LE(0x36f68), 0xeafffc69, 'b 0x36114 (EventMgr_drawDnArrow) @0x36f68');
  // EventMgr_Render 0x39688 -> EventMgr_tickEvent 0x39510 (tickMovie 0x37c28 then tick 0x39380) -> EventMgr_drawText 0x370fc.
  assert.equal(blTarget(0x396a8), 0x39510, 'EventMgr_Render -> EventMgr_tickEvent');
  assert.equal(blTarget(0x3957c), 0x37c28, 'EventMgr_tickEvent -> EventMgr_tickMovie');
  assert.equal(blTarget(0x3960c), 0x39380, 'EventMgr_tickEvent -> EventMgr_tick');
  assert.equal(blTarget(0x3977c), 0x370fc, 'EventMgr_Render -> EventMgr_drawText');
});

test('Approved ROP1-B140 (S09-01): chained standard framed box paints no arrow on its blank birth frame and restores the 23-pixel blinking arrow once fully revealed', async () => {
  const h = makeHost([37, 255, 7, 37, 255, 7], 'ABCD', 37);
  const c = h.ctx;

  // Complete first textbox via natural typing (4 steps for 'ABCD').
  for (let i = 1; i <= 4; i += 1) {
    const row = h.step();
    assert.equal(row.revealed, i);
    assert.equal(row.arrow, i === 4, `box 1 tick ${i}`);
  }
  const box1 = h.session.dialogue;

  // Confirm box 1; the next scheduled gameStep retires box 1 and creates box 2 inside EventMgr_tick.
  c.advanceInput();
  const birthPaint = h.step();
  assert.notEqual(h.session.dialogue, box1, 'chained textbox created inside gameStep');
  assert.equal(birthPaint.revealed, 0);
  assert.equal(birthPaint.drawn, 0);
  assert.equal(c.pagesCache.nativePagePending, true);
  assert.equal(birthPaint.arrow, false, 'Approved ROP1-B140: no arrow on chained box birth frame');

  const birthScene = c.buildSceneState(h.session.snapshot());
  assert.ok(birthScene.frame, 'standard frame is present on birth paint');
  assert.equal(birthScene.arrow, null, 'scene.arrow is null on blank birth frame');

  // Verify actual Renderer pixel output on the blank birth frame vs completed frames.
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new rendererModule.Renderer(env.createCanvas(240, 400));
    await renderer.render(birthScene);
    await env.settle();
    const birthBytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    assert.equal(countArrowCellInk(birthBytes, 219, 377), 0, 'zero orange arrow pixels on blank birth canvas');

    // Typing ticks 1..3 keep arrow absent; tick 4 completes the page and restores the arrow.
    for (let shown = 1; shown <= 3; shown += 1) {
      const typing = h.step();
      assert.equal(typing.revealed, shown);
      assert.equal(typing.arrow, false, `box 2 typing tick ${shown}`);
      assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
    }

    const done = h.step();
    assert.equal(done.revealed, 4);
    assert.equal(done.arrow, true, 'arrow appears once chained page is fully revealed');
    const doneScene = c.buildSceneState(h.session.snapshot());
    assert.deepEqual(
      { x: doneScene.arrow.x, y: doneScene.arrow.y, up: doneScene.arrow.up },
      { x: 219, y: 377, up: c.gameFrame % 6 === 1 },
    );
    await renderer.render(doneScene);
    await env.settle();
    const doneBytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    assert.equal(countArrowCellInk(doneBytes, 219, 377), ARROW_INK.length, 'all 23 arrow ink pixels restored on completion');

    // Verify MainFrame % 6 === 1 bobbing rule across a full 6-frame cycle on the completed box.
    const phases = [];
    for (let f = 0; f < 6; f += 1) {
      c.gameFrame = f;
      const sc = c.buildSceneState(h.session.snapshot());
      await renderer.render(sc);
      await env.settle();
      const bytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
      const topRowY = f % 6 === 1 ? 377 : 378;
      const topPixelIdx = (topRowY * 240 + 220) * 4;
      assert.deepEqual(
        [bytes[topPixelIdx], bytes[topPixelIdx + 1], bytes[topPixelIdx + 2]],
        [231, 48, 24],
        `phase ${f} top ink row`,
      );
      phases.push(sc.arrow.up);
    }
    assert.deepEqual(phases, [false, true, false, false, false, false]);
  } finally {
    env.restore();
  }
});

test('Approved ROP1-B140 (S09-01): chained fullscreen mode-1 box and choice-body box suppress birth arrow while preserving completion arrow', () => {
  // Fullscreen framed dialogue (opcode 39, mode 1): frame (1, 2, 238, 385) -> arrow at (219, 379).
  const full = makeHost([39, 7, 39, 7], 'ABCD', 37);
  for (let i = 0; i < 4; i += 1) full.step();
  assert.equal(full.paints.at(-1).arrow, true);
  full.ctx.advanceInput();
  const fullBirth = full.step();
  assert.equal(fullBirth.revealed, 0);
  assert.equal(fullBirth.arrow, false, 'mode 1 chained birth frame has no arrow');
  assert.equal(full.ctx.buildSceneState(full.session.snapshot()).arrow, null);
  for (let i = 1; i <= 3; i += 1) {
    assert.equal(full.step().arrow, false);
  }
  assert.equal(full.step().arrow, true);
  const fullDone = full.ctx.buildSceneState(full.session.snapshot());
  assert.deepEqual({ x: fullDone.arrow.x, y: fullDone.arrow.y }, { x: 219, y: 379 });

  // Choice-body framed textbox (opcodes 50 and 51) created after a delay.
  for (const [opcode, cmd] of [
    [50, [14, 5, 50, 7, 8, 9, 10, 3, 4, 5]],
    [51, [14, 5, 51, 7, 8, 9, 3, 4]],
  ]) {
    const ch = makeHost(cmd, 'ABCD', opcode);
    for (let i = 0; i < 5; i += 1) ch.step();
    assert.equal(ch.session.wait, 'select');
    assert.equal(ch.ctx.revealShown, 0);
    assert.equal(ch.ctx.pagesCache.nativePagePending, true);
    assert.equal(ch.paints.at(-1).arrow, false, `opcode ${opcode} choice birth has no arrow`);
    assert.equal(ch.ctx.buildSceneState(ch.session.snapshot()).arrow, null);
    for (let shown = 1; shown <= 4; shown += 1) {
      const stepRow = ch.step();
      assert.equal(stepRow.revealed, shown);
      assert.equal(stepRow.arrow, shown === 4, `opcode ${opcode} shown=${shown}`);
    }
    const chDone = plain(ch.ctx.buildSceneState(ch.session.snapshot()).arrow);
    assert.equal(chDone.x, 219);
    assert.equal(chDone.y, 377);
  }
});

test('Approved ROP1-B140 (S09-01): frameless modes 2/3 and portrait talking/stopped expression remain native', () => {
  // Mode 2 (centered, op 34) and mode 3 (caption, op 38) never show frame or arrow.
  for (const [opcode, cmd] of [
    [34, [14, 1, 34, 7]],
    [38, [14, 1, 38, 7]],
  ]) {
    const h = makeHost(cmd, 'ABCD', opcode);
    assert.equal(h.step().arrow, false, `opcode ${opcode} birth`);
    assert.equal(h.ctx.buildSceneState(h.session.snapshot()).frame, null);
    assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
    for (let i = 1; i <= 4; i += 1) {
      assert.equal(h.step().arrow, false, `opcode ${opcode} step ${i}`);
      assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
    }
  }

  // Portrait talking/stopped switch on chained op 35: even motion 2 talks (seq 2) on birth + typing and stops (seq 1) when revealed; odd motion 1 stays seq 1.
  for (const [motion, expectedStopped] of [[2, 1], [1, 1]]) {
    const op = [35, 1, motion, 7];
    const h = makeHost([...op, ...op], 'ABCD', 35);
    const def = h.ctx.sprites.get('s/RCC1');
    const seq0Parts = JSON.stringify(directionParts(def, expectedStopped, 0, 1));
    const seqTalkParts = JSON.stringify(directionParts(def, motion, 0, 1));
    for (let i = 0; i < 4; i += 1) h.step();
    h.ctx.advanceInput();
    const birth = h.step();
    assert.equal(birth.arrow, false, `motion ${motion} chained birth suppresses arrow`);
    assert.equal(JSON.stringify(birth.faceParts), seqTalkParts, `motion ${motion} chained birth uses talking motion`);
    for (let shown = 1; shown <= 3; shown += 1) {
      const typing = h.step();
      assert.equal(typing.arrow, false);
      assert.equal(JSON.stringify(typing.faceParts), seqTalkParts, `motion ${motion} typing tick ${shown}`);
    }
    const done = h.step();
    assert.equal(done.arrow, true);
    assert.equal(JSON.stringify(done.faceParts), seq0Parts, `motion ${motion} completed switches to stopped iff even`);
  }
});

test('Approved ROP1-B140 (S09-01): shipped map 105 opening first framed textbox (created after op46/op14/op15/op17) has no birth-frame arrow', async () => {
  const rawManifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  const catalogs = catalogModule.loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
  const bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'), 'utf8')));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };

  const roomModules = {
    ...modules,
    renderer: rendererModule,
    cursor: cursorModule,
    catalog: catalogModule,
    catalogs,
    spritesJson,
    bitmapFont,
    fingerprint: fingerprintOf(rawManifest),
  };
  roomModules.originalContext = {
    mapsJson: modules.mapsJson,
    spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(roomModules),
  };
  const h = makeRoomHost(extractRoomHost(appSource), roomModules, 240, 400);
  const c = h.ctx;
  const session = new GameSession({
    mapsJson: modules.mapsJson,
    spritesJson,
    imageDimensions,
    nativeRandom: createPack1NativeRandom(),
  });
  session.startNewGame();
  const initialEffects = session.drainEffects();
  Object.assign(c, {
    session,
    maps: session.mapsById,
    imageDimensions,
    bitmapFont,
    sprites: new Map(spritesJson.sprites.map((s) => [s.name, s])),
    lastSnap: session.snapshot(),
    request: 1,
    pendingActions: [],
    menuRepaintWanted: null,
    lastGeometry: null,
    secondary: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {},
    takeOwnedAction: (action) => action,
    runAction: (_name, run) => run(1),
    syncChrome: noop,
  });
  vm.runInContext(
    extractHostFunctions(appSource, [
      'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame', 'advanceInput',
      'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer',
      'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'nativeTitleReturnOwnsInput',
      'processNativeTitleReturn', 'gameTouchClock',
    ]).source,
    c,
  );
  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const recording = makeRecordingRenderer(roomModules);
  c.renderer = recording.renderer;
  const origRender = c.renderer.render.bind(c.renderer);
  const scenes = [];
  c.renderer.render = async (scene) => {
    scenes.push({ revealed: c.revealShown, arrow: scene.arrow, text: scene.text });
    return origRender(scene);
  };
  const pending = [];
  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const p = origRenderGame(...args);
    pending.push(p);
    return p;
  };
  const step = async () => {
    c.gameStep(1);
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  c.processEffects(initialEffects, 1);

  // Step through map 105 chunk 1 until the first framed dialogue wait is born inside gameStep.
  let guard = 0;
  while (session.wait !== 'dialogue' && guard < 250) {
    await step();
    guard += 1;
  }
  assert.equal(session.wait, 'dialogue', 'reached first framed dialogue in shipped map 105');
  assert.equal(c.revealShown, 0, 'born on blank birth frame inside gameStep');
  assert.equal(scenes.at(-1).arrow, null, 'Approved ROP1-B140: shipped map 105 first framed box has no birth-frame arrow');

  // Next gameStep types the first glyph (still no arrow); completing the page shows the arrow.
  await step();
  assert.ok(c.revealShown > 0, 'first owner tick reveals glyphs');
  assert.equal(scenes.at(-1).arrow, null, 'arrow stays hidden while typing');

  let typeGuard = 0;
  while (scenes.at(-1).arrow === null && typeGuard < 200) {
    await step();
    typeGuard += 1;
  }
  assert.ok(scenes.at(-1).arrow !== null, 'arrow appears once shipped map 105 line is fully revealed');
  assert.equal(scenes.at(-1).arrow.x, 219);
  assert.equal(scenes.at(-1).arrow.y, 377);
});
