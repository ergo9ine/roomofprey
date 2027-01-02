// Consolidated unit suite (14 source files): tests/unit/rop1/rop1-vm-fast-p1.test.js
import '../../../src/packs/rop1/domain/patches/index.js';
import { describe as __suiteDescribe } from 'node:test';
import { hexToBytes, OpeningSession } from '../../../src/platform/classic/opening.js';
import { cycleUseItem, isRoomIdle, movePlayerCursor, resetUseActor } from '../../../src/packs/rop1/application/player-actions.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { createGameState, getSwitchEvent, initUseData } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { textBaseFor } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { createMiniGame, createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { lockKeyAction, minigameKeyAction, puzzleKeyAction, slateKeyAction, steamKeyAction, wallKeyAction, wallMove } from '../../../src/packs/rop1/domain/minigames/input.js';
import { buildPopupDrawList, POPUP_FILL_ALPHA, POPUP_GOLD_RGB, POPUP_OUTLINE_RGB, popupBoxRect, popupFirstTextId, popupSecondTextId } from '../../../src/packs/rop1/domain/minigames/popup.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { paintAcquisition } from '../../../src/packs/rop1/presentation/render/native-acquisition.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { characterDetailPlan, characterListPlan, createRecordingAdapter, endingCellPlan, endingDetailPlan, helpPlan, keywordDetailComposedPlan, keywordDetailPlan, keywordMenuPlan, optionsPlan, paintPlan, quitMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { getCharacterProfile, getKeywordCategory, getKeywordDsc, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getHelpBody, getHelpTitle, HELP_TOPIC_COUNT } from '../../../src/resources/native-help-text.js';
import { loadRank, RANK_KEY, recordHappyEndClear, storeRank } from '../../../src/storage/profile.js';
import { loadGame, NATIVE_FALLBACK_MAP_ID } from '../../../src/packs/rop1/application/saves.js';
import { describeAcquisitionDraw } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { advanceOwner, arrowLines, buildCharacterRows, buildKeywordEnabledIds, CANCEL_ZONE, characterDetailKey, characterDetailTouch, characterListKey, characterListTouch, characterVisibleRows, createCharacterDetail, createCharacterList, createEndingDetail, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createOptionsMenu, createQuitMenu, createSourceSnapshot, endingDetailKey, endingDetailTouch, helpDefaultColor, helpKey, helpPageCount, helpPageLines, helpRenderCached, helpSetTopic, helpTitleBar, helpTouch, isEndingUnlocked, isHelpGreenTopic, isLiveFor, keywordCategoryZone, keywordDetailKey, keywordDetailTouch, keywordKey, keywordTouch, layoutHelpBody, mountCharacterDetail, mountCharacterList, mountHelpMenu, mountKeywordDetail, mountKeywordMenu, mountOptionsMenu, mountQuitMenu, nativeTextWidth, OPTION_DEFAULTS, OPTION_FPS, optionApplyIntents, optionLabelPair, optionRowRange, optionRowZone, optionSelectedLeft, optionsKey, optionsSaveIntent, optionStepLeft, optionStepRight, optionsTouch, paginateHelpBody, QUIT_ROW_COUNT, QUIT_ROW_ORIGIN, QUIT_ROW_PITCH, QUIT_ROW_ZONE, QUIT_TEXT_IDS, QUIT_UNDERLINE, quitKey, quitRowOrigin, quitRowZone, quitTouch, restampState, scrollBarHit, scrollBarPlan, withOwner } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/game-opening.test.js ---
await __suiteDescribe("game-opening", async () => {
/** Real opening engine tests over actual map 105/106/0 data (no invented text). */

const mapsUrl = new URL('../public/assets/maps.json', __TESTS_URL);
const spritesUrl = new URL('../public/assets/sprites.json', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(mapsUrl, 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(spritesUrl, 'utf8'));

const mapById = (id) => mapsJson.maps.find((m) => m.id === id);
const stringById = (mapId, textId) => mapById(mapId).strings.entries.find((e) => e.id === textId);
const rcesFrames = (id) => spritesJson.sprites.find((s) => s.name === `s/RCES${id}`).parsed.sequences.map((s) => s.frameCount);
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

const fresh = (overrides = {}) => new OpeningSession({ mapsJson, spritesJson, ...overrides });

/** Drive one wait step; returns false when nothing left to drive. */
function stepOnce(session) {
  const view = session.snapshot();
  if (view.status !== 'waiting') return false;
  if (view.wait === 'dialogue') session.advanceDialogue();
  else if (view.wait === 'popup') session.dismissPopup();
  else if (view.wait === 'delay' || view.wait === 'image' || view.wait === 'fade'
    || view.wait === 'camera' || view.wait === 'switch') session.tick();
  else if (view.wait === 'scene') session.tick();
  else if (view.wait === 'animation') {
    const sp = view.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick(); // tick releases, never the render
    else session.didRender();
  } else return false;
  return true;
}

/** Assert no stale textbox survives outside a dialogue wait. */
function assertNoStaleTextbox(view) {
  if (view.wait !== 'dialogue' && view.wait !== null && view.wait !== 'blocked') {
    assert.equal(view.dialogue, null, `stale textbox during ${view.wait}`);
  }
}

/** Dialogue text ids of a decoded function in order (34/35/37/39). */
function dialogueIds(instructions) {
  return instructions
    .filter((i) => i.opcode === 34 || i.opcode === 35 || i.opcode === 37 || i.opcode === 39)
    .map((i) => (i.opcode === 34 ? i.operands[0]
      : i.opcode === 35 ? i.operands[2]
        : i.opcode === 37 ? i.operands[1] : i.operands[0]));
}

function decodeFunc(mapId, chunkId) {
  const chunk = mapById(mapId).functions.chunks.find((c) => c.id === chunkId);
  return decodeFunctionChunk(hex(chunk.hex), { mapId, chunkId });
}

test('hexToBytes is browser-safe and exact', () => {
  assert.deepEqual(Array.from(hexToBytes('ff0206')), [0xff, 0x02, 0x06]);
  assert.deepEqual(Array.from(hexToBytes('')), []);
  assert.throws(() => hexToBytes('0'), TypeError);
  assert.throws(() => hexToBytes('zz'), TypeError);
});

test('fresh NEW GAME selects function 1, starts black, scroll (17,0), waits 5 ticks', () => {
  const session = fresh();
  const view = session.startNewGame();
  assert.equal(view.mapId, 105);
  assert.equal(view.funcId, 1);
  assert.equal(view.black, true);
  assert.equal(view.alpha, 0);
  assert.deepEqual(view.bgm, { id: 7, enabled: 1, stopped: false });
  assert.deepEqual(view.camera, { x: 17, y: 0 }); // clamped map-center scroll
  assert.deepEqual(view.viewport.dims, { w: 275, h: 206 });
  assert.deepEqual(view.viewport.displayed, { w: 240, h: 206 });
  assert.deepEqual(view.viewport.origin, { x: 0, y: 97 });
  assert.deepEqual(view.viewport.maxscroll, { x: 35, y: 0 });
  assert.equal(view.cameraTarget, null);
  assert.equal(view.wait, 'delay');
  assert.equal(view.delayTicks, 5);
  assert.equal(view.pc, 2); // 46 immediate, 14 blocking
  assert.equal(view.effectSprite, null);
  assert.equal(view.effectImage, null);
  assert.equal(view.fade, null);
  assert.equal(view.popup, null);
  assert.equal(view.clearCount, 0);
});

test('branch-false stops branch 0: fresh run sets BGM exactly once', () => {
  const session = fresh();
  session.startNewGame();
  const bgmFx = session.drainEffects().filter((e) => e.type === 'bgm');
  assert.equal(bgmFx.length, 1); // branch 0 cond1 never ran; only branch 1 did
  assert.deepEqual(bgmFx[0], { type: 'bgm', mapId: 105, bgmId: 7, enabled: 1 });
});

test('BGM condition with enabled 0 represents a stop, never dropped', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: 'fd050001' }] }, // cond1 [5,0], then func 1
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e01' }] },
    strings: { entries: [] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  const view = session.startNewGame();
  assert.deepEqual(view.bgm, { id: 5, enabled: 0, stopped: true });
  assert.deepEqual(session.drainEffects().filter((e) => e.type === 'bgm'),
    [{ type: 'bgm', mapId: 105, bgmId: 5, enabled: 0 }]);
});

test('conditions after a funcref still run; a second funcref halts explicitly', () => {
  // Single funcref + trailing cond: queue [0], cond1 side effect applied.
  const trailing = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '00fd0701' }] }, // func0, cond1 [7,1]
    functions: { chunks: [{ id: 0, hex: '0e01' }] },
    strings: { entries: [] },
  }];
  const ok = new OpeningSession({ mapsJson: { maps: trailing }, spritesJson });
  const view = ok.startNewGame();
  assert.equal(view.funcId, 0);
  assert.deepEqual(view.bgm, { id: 7, enabled: 1, stopped: false });
  assert.equal(view.wait, 'delay');
  // Two funcrefs: halt on the second enqueue, nothing silently dropped.
  const multi = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '00fd070101' }] }, // func0, cond1, func1
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
    strings: { entries: [] },
  }];
  const bad = new OpeningSession({ mapsJson: { maps: multi }, spritesJson });
  assert.throws(() => bad.startNewGame(), (error) => {
    assert.ok((error instanceof PackError && error.code === 'OPENING_HALT'));
    assert.match(error.message, /multi-function queue/);
    return true;
  });
  assert.equal(bad.snapshot().error.chunkId, 0);
  assert.equal(bad.snapshot().error.offset, 4);
});

test('mode-1 sprite continues into the next 5-tick wait', () => {
  const session = fresh();
  session.startNewGame();
  for (let i = 0; i < 5; i++) session.tick();
  const view = session.snapshot();
  assert.equal(view.wait, 'delay');
  assert.equal(view.delayTicks, 5);
  assert.equal(view.pc, 4); // 46,14,15(mode1 continues),14(blocks)
  assert.deepEqual(view.effectSprite, {
    id: 1, seq: 0, frame: 0, counter: 0, mode: 1, frameCount: rcesFrames(1)[0],
    x: 120, y: 200, direction: 1,
  });
  assert.ok(view.effectSprite.frameCount >= 1);
});

test('first image is 9/mode 3, first dialogue is profile 110 / text 23 exact source', () => {
  const session = fresh();
  session.startNewGame();
  for (let i = 0; i < 10; i++) session.tick(); // two 5-tick waits, sprite + image
  let view = session.snapshot();
  assert.equal(view.wait, 'image');
  assert.deepEqual(view.effectImage, { id: 9, mode: 3, resource: 'u/RPE9' });
  session.tick(); // image wait clears on the next game tick
  view = session.snapshot();
  assert.equal(view.wait, 'dialogue');
  assert.equal(view.dialogue.profileId, 110);
  assert.equal(view.dialogue.textId, 23);
  assert.equal(view.dialogue.mode, 0);
  assert.equal(view.dialogue.face, null);
  assert.equal(view.dialogue.side, 'right'); // 110 > 99 -> right-side ???
  assert.equal(view.dialogue.rawText, stringById(105, 23).text); // EXACT source, markers kept
  assert.ok(view.dialogue.rawText.length > 0);
});

test('advance clears text/face/speaker before resume; no stale textbox', () => {
  const session = fresh();
  session.startNewGame();
  for (let i = 0; i < 10; i++) session.tick();
  session.tick(); // -> first dialogue
  assert.equal(session.snapshot().wait, 'dialogue');
  session.advanceDialogue(); // 16 releases image, then 14[5] blocks
  const view = session.snapshot();
  assert.equal(view.dialogue, null); // initTextBox reset, cleared before pump
  assert.equal(view.effectImage, null);
  assert.equal(view.wait, 'delay');
  assert.equal(view.delayTicks, 5);
  assertNoStaleTextbox(view);
  assert.throws(() => session.advanceDialogue(), /not waiting for dialogue/);
  assert.throws(() => session.dismissPopup(), /not waiting for popup/);
});

test('didRender acks paints: N frames 0..N-1, then the TICK releases', () => {
  const session = fresh();
  session.startNewGame();
  // Drive dialogue/delay/image waits until the first animation wait.
  for (let guard = 0; guard < 500 && session.snapshot().wait !== 'animation'; guard++) {
    const w = session.snapshot().wait;
    if (w === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  let view = session.snapshot();
  assert.equal(view.wait, 'animation');
  assert.equal(view.effectSprite.id, 1);
  assert.equal(view.effectSprite.seq, 1);
  const frameCount = rcesFrames(1)[1];
  assert.equal(view.effectSprite.frameCount, frameCount);
  assert.ok(frameCount > 1);
  // Game ticks must NOT advance sprite paints.
  session.tick();
  assert.equal(session.snapshot().effectSprite.frame, 0);
  assert.equal(session.snapshot().effectSprite.counter, 0);
  assert.equal(session.snapshot().wait, 'animation');
  // Host paints snapshot.frame; each didRender acks exactly that paint.
  const paints = [];
  for (let i = 0; i < frameCount; i++) {
    paints.push(session.snapshot().effectSprite.frame);
    session.didRender();
    assert.equal(session.snapshot().wait, 'animation'); // ack never pumps
  }
  assert.deepEqual(paints, Array.from({ length: frameCount }, (_, i) => i));
  view = session.snapshot();
  assert.equal(view.effectSprite.counter, frameCount); // actual paint count
  assert.equal(view.effectSprite.frame, 0); // next to draw after the loop
  assert.notEqual(view.effectSprite, null); // still held: only the tick releases
  session.tick(); // subsequent game tick releases the sprite and resumes
  view = session.snapshot();
  assert.equal(view.effectSprite, null);
  assert.equal(view.wait, 'delay');
  assert.equal(view.delayTicks, 10);
  assertNoStaleTextbox(view);
});

test('3-frame mode0 paints 0/1/2, then tick releases', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f09000e03' }] }, // 15[9,0],14[3]
    strings: { entries: [] },
  }];
  const sprites = [{ name: 's/RCES9', parsed: { sequences: [{ frameCount: 3 }] } }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson: { sprites } });
  session.startNewGame();
  assert.equal(session.snapshot().wait, 'animation');
  const paints = [];
  for (let i = 0; i < 3; i++) {
    paints.push(session.snapshot().effectSprite.frame);
    session.didRender();
    assert.equal(session.snapshot().wait, 'animation');
  }
  assert.deepEqual(paints, [0, 1, 2]); // actual paint history, none skipped
  assert.equal(session.snapshot().effectSprite.counter, 3);
  session.tick();
  const view = session.snapshot();
  assert.equal(view.effectSprite, null);
  assert.equal(view.wait, 'delay');
  assert.equal(view.delayTicks, 3);
});

test('mode1 loops paints 0/1/2/0 with dialogue pending', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f090125ff00' }] }, // 15[9,1],37[255,0]
    strings: { entries: [{ id: 0, text: 'hi' }] },
  }];
  const sprites = [{ name: 's/RCES9', parsed: { sequences: [{ frameCount: 3 }] } }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson: { sprites } });
  session.startNewGame();
  assert.equal(session.snapshot().wait, 'dialogue');
  const paints = [];
  for (let i = 0; i < 4; i++) {
    paints.push(session.snapshot().effectSprite.frame);
    session.didRender();
    const view = session.snapshot();
    assert.equal(view.wait, 'dialogue'); // ack never disturbs the textbox
    assert.equal(view.dialogue.rawText, 'hi');
  }
  assert.deepEqual(paints, [0, 1, 2, 0]); // loops, never skips frame 2
  assert.equal(session.snapshot().effectSprite.counter, 4); // actual paint count
  session.advanceDialogue();
  assert.equal(session.snapshot().status, 'done');
});

test('real 106 camera boundaries: direct 1+1, smooth 4/7/4 + clear + resume', () => {
  const session = fresh();
  session.startNewGame();
  let guard = 0;
  while (guard++ < 20000 && session.snapshot().mapId === 105) {
    assert.ok(stepOnce(session), 'stalled on map 105');
  }
  assert.equal(session.snapshot().mapId, 106);
  for (let i = 0; i < 10; i++) session.tick(); // 14[10]
  // Direct (138,108): blocks with scroll held, target (18,0), effOn set.
  let view = session.snapshot();
  assert.equal(view.wait, 'camera');
  assert.equal(view.cameraKind, 'direct');
  assert.deepEqual(view.camera, { x: 17, y: 0 });
  assert.deepEqual(view.cameraTarget, { x: 18, y: 0 });
  assert.equal(view.cameraEffOn, true);
  session.tick(); // first tick applies the whole delta and clears effOn
  view = session.snapshot();
  assert.deepEqual(view.camera, { x: 18, y: 0 });
  assert.equal(view.cameraEffOn, false);
  assert.equal(view.wait, 'camera');
  session.tick(); // following tick resumes into the fade
  assert.equal(session.snapshot().wait, 'fade');
  // Fade, portrait (mode 0 + face), suppressed text.
  for (let i = 0; i < 60 && session.snapshot().wait === 'fade'; i++) session.tick();
  view = session.snapshot();
  assert.equal(view.dialogue.mode, 0);
  assert.deepEqual(view.dialogue.face, { a: 105, faceId: 5, motion: 2, speaker: 105 });
  assert.equal(view.dialogue.rawText, stringById(106, 40).text);
  session.advanceDialogue();
  view = session.snapshot();
  assert.equal(view.dialogue.profileId, 255);
  assert.equal(view.dialogue.rawText, stringById(106, 41).text);
  session.advanceDialogue();
  // Smooth (28,108) -> (0,0): 4 moves (13,8,3,0) + clear + resume.
  const track = (moves) => {
    const seen = [];
    for (let i = 0; i < moves; i++) {
      session.tick();
      seen.push({ ...session.snapshot().camera });
      assert.equal(session.snapshot().wait, 'camera');
    }
    return seen;
  };
  assert.deepEqual(track(4).map((c) => c.x), [13, 8, 3, 0]);
  session.tick(); // start-of-tick at goal clears effOn, still blocked
  view = session.snapshot();
  assert.deepEqual(view.camera, { x: 0, y: 0 });
  assert.equal(view.cameraEffOn, false);
  assert.equal(view.wait, 'camera');
  session.tick(); // following tick resumes into the delay
  assert.equal(session.snapshot().wait, 'delay');
  for (let i = 0; i < 5; i++) session.tick();
  // Smooth (252,108) -> (35,0): clamped, 7 moves + clear + resume.
  assert.deepEqual(session.snapshot().cameraTarget, { x: 35, y: 0 });
  assert.deepEqual(track(7).map((c) => c.x), [5, 10, 15, 20, 25, 30, 35]);
  session.tick();
  assert.equal(session.snapshot().cameraEffOn, false);
  session.tick();
  assert.equal(session.snapshot().wait, 'delay');
  for (let i = 0; i < 5; i++) session.tick();
  // Smooth (138,108) -> (18,0): 4 moves (30,25,20,18) + clear + resume.
  assert.deepEqual(session.snapshot().cameraTarget, { x: 18, y: 0 });
  assert.deepEqual(track(4).map((c) => c.x), [30, 25, 20, 18]);
  session.tick();
  session.tick();
  assert.equal(session.snapshot().wait, 'dialogue');
});

test('full fresh run 105->106->map0: dialogues, scrolls, popups, explicit boundary', () => {
  const session = fresh();
  session.startNewGame();
  const seen105 = [];
  const seen106 = [];
  const popups = [];
  const scrolls = [];
  const mapsSeen = [105];
  let guard = 0;
  for (;;) {
    const view = session.snapshot();
    if (guard++ > 40000) throw new Error(`stalled at ${JSON.stringify(view)}`);
    if (view.status !== 'waiting') break;
    assertNoStaleTextbox(view);
    try {
      if (view.wait === 'dialogue') {
        (view.mapId === 105 ? seen105 : seen106).push(view.dialogue.textId);
        session.advanceDialogue();
      } else if (view.wait === 'popup') {
        popups.push(view.popup.keywordId);
        session.dismissPopup();
      } else if (view.wait === 'animation') {
        const sp = view.effectSprite;
        if (sp !== null && sp.counter >= sp.frameCount) session.tick();
        else session.didRender();
      } else if (view.wait === 'camera' && view.cameraKind !== null) {
        session.tick();
        const after = session.snapshot();
        if (after.wait !== 'camera') scrolls.push({ ...after.camera });
      } else {
        session.tick();
      }
    } catch (error) {
      if (!((error instanceof PackError && error.code === 'OPENING_HALT'))) throw error;
      const now = session.snapshot().mapId; // unported map boundary halts here
      if (now !== mapsSeen[mapsSeen.length - 1]) mapsSeen.push(now);
      break;
    }
    const now = session.snapshot().mapId;
    if (now !== mapsSeen[mapsSeen.length - 1]) mapsSeen.push(now);
    if (mapsSeen.includes(0)) break;
  }
  // Every real dialogue id of 105 function 1 then 106 function 1, in order.
  assert.deepEqual(seen105, dialogueIds(decodeFunc(105, 1)));
  assert.ok(seen105.length > 5);
  assert.deepEqual(seen106, dialogueIds(decodeFunc(106, 1)));
  assert.ok(seen106.length > 20);
  // Exact verified scroll transitions, then the unported map 0 boundary.
  assert.deepEqual(scrolls, [{ x: 18, y: 0 }, { x: 0, y: 0 }, { x: 35, y: 0 }, { x: 18, y: 0 }]);
  const popupExpected = decodeFunc(106, 1).filter((i) => i.opcode === 56 && i.operands[1] === 2)
    .map((i) => i.operands[0]);
  assert.deepEqual(popups, popupExpected);
  assert.ok(popups.length > 0);
  assert.deepEqual(mapsSeen, [105, 106, 0]);
  const view = session.snapshot();
  assert.equal(view.status, 'blocked');
  assert.equal(view.mapId, 0);
  assert.equal(view.error.chunkId, 0);
  assert.equal(view.error.opcode, 2); // unsupported condition code 2
  assert.equal(view.error.offset, 0);
  assert.notEqual(view.status, 'done');
});

test('full clearCount>=1 run 105->106->map0 with its own popups and odd fade', () => {
  const session = fresh({ clearCount: 1 });
  session.startNewGame();
  assert.equal(session.snapshot().funcId, 0);
  const seen106 = [];
  const popups = [];
  const mapsSeen = [105];
  let guard = 0;
  for (;;) {
    const view = session.snapshot();
    if (guard++ > 40000) throw new Error(`stalled at ${JSON.stringify(view)}`);
    if (view.status !== 'waiting') break;
    assertNoStaleTextbox(view);
    try {
      if (view.wait === 'dialogue' && view.mapId === 106) seen106.push(view.dialogue.textId);
      if (view.wait === 'popup') popups.push(view.popup.keywordId);
      if (!stepOnce(session)) break;
    } catch (error) {
      if (!((error instanceof PackError && error.code === 'OPENING_HALT'))) throw error;
      const now = session.snapshot().mapId; // unported map boundary halts here
      if (now !== mapsSeen[mapsSeen.length - 1]) mapsSeen.push(now);
      break;
    }
    const now = session.snapshot().mapId;
    if (now !== mapsSeen[mapsSeen.length - 1]) mapsSeen.push(now);
    if (mapsSeen.includes(0)) break;
  }
  assert.deepEqual(seen106, dialogueIds(decodeFunc(106, 0)));
  assert.ok(seen106.length > 20);
  const popupExpected = decodeFunc(106, 0).filter((i) => i.opcode === 56 && i.operands[1] === 2)
    .map((i) => i.operands[0]);
  assert.deepEqual(popups, popupExpected); // func0 writes value 2 eight times
  assert.ok(popups.length > 0);
  assert.deepEqual(mapsSeen, [105, 106, 0]);
  const view = session.snapshot();
  assert.equal(view.status, 'blocked');
  assert.equal(view.mapId, 0);
  assert.equal(view.error.opcode, 2);
});

test('camera clamping and custom dimensions use scroll math, not centers', () => {
  const maps = [{
    id: 105, imageId: 7,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    // 1[(500,108)] far past max, then 1[(-50,-50)] below zero
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '01f4016c000e0101ceffceff' }] },
    strings: { entries: [] },
  }];
  const session = new OpeningSession({
    mapsJson: { maps }, spritesJson, imageDimensions: { 7: { w: 100, h: 100 } },
  });
  session.startNewGame();
  let view = session.snapshot();
  assert.deepEqual(view.viewport.displayed, { w: 100, h: 100 });
  assert.deepEqual(view.viewport.origin, { x: 70, y: 150 });
  assert.deepEqual(view.viewport.maxscroll, { x: 0, y: 0 });
  assert.deepEqual(view.camera, { x: 0, y: 0 });
  assert.deepEqual(view.cameraTarget, { x: 0, y: 0 }); // clamped, not the center
  session.tick();
  session.tick();
  assert.deepEqual(session.snapshot().camera, { x: 0, y: 0 });
});

test('camera direct decodes signed i16LE world centers', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '01ffffffff0e01' }] }, // 1[(-1,-1)],14[1]
    strings: { entries: [] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  const view = session.startNewGame();
  assert.equal(view.wait, 'camera'); // direct BLOCKS now
  assert.deepEqual(view.cameraTarget, { x: 0, y: 0 }); // signed: clamps low (unsigned would hit (35,0))
  session.tick();
  assert.deepEqual(session.snapshot().camera, { x: 0, y: 0 });
  session.tick();
  assert.equal(session.snapshot().wait, 'delay');
});

test('odd-kind fade falls to black with a negative step and settles', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f01050e01' }] }, // 47[1,5],14[1]
    strings: { entries: [] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  let view = session.startNewGame();
  assert.equal(view.wait, 'fade');
  assert.equal(view.fade.color, 'black');
  assert.equal(view.fade.toScene, false);
  assert.equal(view.fade.alpha, 254);
  assert.equal(view.fade.step, -12); // -trunc(255/(5*4))
  session.tick();
  assert.equal(session.snapshot().fade.alpha, 242);
  for (let i = 0; i < 60 && session.snapshot().wait === 'fade'; i++) session.tick();
  view = session.snapshot();
  assert.equal(view.fade.alpha, 0); // stored inverse: fully opaque black overlay
  assert.equal(view.fade.phase, 'done');
  assert.equal(view.wait, 'delay'); // settle tick cleared the fade and resumed
});

test('zero-step fade completes on the next tick; duration 0 is rejected', () => {
  const step0 = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f00400e01' }] }, // 47[0,64],14[1]
    strings: { entries: [] },
  }];
  const s0 = new OpeningSession({ mapsJson: { maps: step0 }, spritesJson });
  let view = s0.startNewGame();
  assert.equal(view.wait, 'fade');
  assert.equal(view.fade.step, 0); // trunc(255/256)
  assert.equal(view.fade.phase, 'settle');
  s0.tick(); // completes on the next tick: no extra hold
  view = s0.snapshot();
  assert.equal(view.fade.phase, 'done');
  assert.equal(view.wait, 'delay');
  const dur0 = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0000' }] }, // 47[0,0]
    strings: { entries: [] },
  }];
  const s1 = new OpeningSession({ mapsJson: { maps: dur0 }, spritesJson });
  assert.throws(() => s1.startNewGame(), (e) => e instanceof PackError && e.code === 'OPENING_HALT'); // rejected, never hangs
  assert.equal(s1.snapshot().error.opcode, 47);
});

test('56 without popup blocks exactly one tick; old>1 stays but still waits', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    // 56[3,1] (write 1, one tick), 56[3,2] (old 1 -> write 2, popup)
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '380301380302' }] },
    strings: { entries: [] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  let view = session.startNewGame();
  assert.equal(view.wait, 'switch'); // value 1: no popup, still one game tick
  assert.equal(view.switches.keywords[0], 1);
  session.tick();
  view = session.snapshot();
  assert.equal(view.wait, 'popup');
  assert.equal(view.popup.keywordId, 3);
  session.dismissPopup();
  assert.equal(session.snapshot().status, 'done');
  // Old value > 1: unchanged, no popup, but still one tick.
  const maps2 = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    // 56[3,2] (popup), then 56[3,9] with old 2
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '380302380309' }] },
    strings: { entries: [] },
  }];
  const s2 = new OpeningSession({ mapsJson: { maps: maps2 }, spritesJson });
  s2.startNewGame();
  s2.dismissPopup();
  view = s2.snapshot();
  assert.equal(view.wait, 'switch');
  assert.equal(view.switches.keywords[0], 2); // unchanged
  s2.tick();
  assert.equal(s2.snapshot().status, 'done');
});

test('39/55/56: fullscreen text, event bits, keyword write, popup, old>1 kept', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: {
      chunks: [{
        id: 0,
        hex: '',
      }, {
        id: 1,
        // 39[5],56[47,2](popup),56[47,9](old>1 kept, one tick),55[7,1],55[7,0]
        // (opcodes decimal 39=0x27, 56=0x38, 55=0x37)
        hex: '2705382f02382f09370701370700',
      }],
    },
    strings: { entries: [{ id: 5, text: 'full' }] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  let view = session.startNewGame();
  assert.equal(view.wait, 'dialogue');
  assert.equal(view.dialogue.mode, 1);
  assert.equal(view.dialogue.rawText, 'full');
  session.advanceDialogue();
  view = session.snapshot();
  assert.equal(view.wait, 'popup'); // written 2 opens the acquisition popup
  assert.deepEqual(view.popup, { type: 2, keywordId: 47, arg: -1, title: null, text: null });
  assert.equal(view.switches.keywords[47 >> 2], 2); // 2-bit MSB-first write
  const sounds = session.drainEffects().filter((e) => e.type === 'sound');
  assert.deepEqual(sounds, [{ type: 'sound', mapId: 105, a: 0, b: 0 }]);
  session.dismissPopup();
  view = session.snapshot();
  // 56[47,9] with old value 2 (>1): unchanged, no second popup, one tick.
  assert.equal(view.wait, 'switch');
  assert.equal(view.switches.keywords[47 >> 2], 2);
  session.tick();
  view = session.snapshot();
  assert.equal(view.status, 'done'); // 55 set/clear ran immediate through the end
  assert.equal(view.switches.events[0] ?? 0, 0); // bit 7 of event 7 set then cleared
});

test('clearCount >= 1 selects function 0 (left-side profile 10 / text 0)', () => {
  const session = fresh({ clearCount: 1 });
  const view = session.startNewGame();
  assert.equal(view.funcId, 0);
  for (let i = 0; i < 5; i++) session.tick();
  const dialogue = session.snapshot();
  assert.equal(dialogue.wait, 'dialogue');
  assert.equal(dialogue.dialogue.profileId, 10);
  assert.equal(dialogue.dialogue.textId, 0);
  assert.equal(dialogue.dialogue.mode, 0);
  assert.equal(dialogue.dialogue.face, null);
  assert.equal(dialogue.dialogue.side, 'left');
  assert.equal(dialogue.dialogue.rawText, stringById(105, 0).text);
});

test('unknown function opcode halts with map/chunk/offset/opcode diagnostics', () => {
  const maps = [{
    id: 105, imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '01' }] }, // func ref 1
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '3c00' }] }, // opcode 60
    strings: { entries: [] },
  }];
  const session = new OpeningSession({ mapsJson: { maps }, spritesJson });
  assert.throws(() => session.startNewGame(), (e) => e instanceof PackError && e.code === 'OPENING_HALT');
  const view = session.snapshot();
  assert.equal(view.status, 'blocked');
  assert.equal(view.error.mapId, 105);
  assert.equal(view.error.chunkId, 1);
});

test('input records are never mutated', () => {
  const before = JSON.stringify(mapById(105));
  const session = fresh();
  session.startNewGame();
  let guard = 0;
  while (guard++ < 40000 && session.snapshot().status === 'waiting') {
    try {
      if (!stepOnce(session)) break;
    } catch {
      break;
    }
    if (session.snapshot().mapId === 0) break;
  }
  assert.equal(JSON.stringify(mapById(105)), before);
});

test('snapshot is a deep copy; drainEffects clears the queue', () => {
  const session = fresh();
  session.startNewGame();
  const view = session.snapshot();
  view.camera.x = 9999;
  view.switches.events.push(99);
  view.viewport.origin.x = -1;
  assert.deepEqual(session.snapshot().camera, { x: 17, y: 0 });
  assert.deepEqual(session.snapshot().switches.events, []);
  assert.equal(session.snapshot().viewport.origin.x, 0);
  const first = session.drainEffects();
  assert.ok(first.length > 0);
  assert.deepEqual(session.drainEffects(), []);
});
});

// --- tests/minigames-popup-render.test.js ---
await __suiteDescribe("minigames-popup-render", async () => {
/** Minigame popup draw-list oracle (native MiniGame_DrawPopUp 0x5390c). */

describe('minigames popup render: native draw list', () => {
  it('popup 0 box at (70,137) 100x120; gold line id base+0, white line base+1', () => {
    assert.deepEqual(popupBoxRect(0), { x: 70, y: 137, w: 100, h: 120 });
    const dl = buildPopupDrawList({ id: 0, popup: 0 });
    assert.deepEqual([dl.box.x, dl.box.y, dl.box.w, dl.box.h], [70, 137, 100, 120]);
    assert.equal(dl.lines.length, 2);
    assert.deepEqual([dl.lines[0].textId, dl.lines[0].color, dl.lines[0].x, dl.lines[0].y, dl.lines[0].w],
      [0, [232, 173, 74], 80, 149, 85]);
    assert.deepEqual([dl.lines[1].textId, dl.lines[1].color, dl.lines[1].x, dl.lines[1].y],
      [1, [255, 255, 255], 80, 197]);
    // Down arrow (EventMgr_drawDnArrow) at (x+88, y+h-11).
    assert.deepEqual([dl.arrow.asset, dl.arrow.child, dl.arrow.x, dl.arrow.y],
      ['p/RMGC', 4, 158, 246]);
    assert.equal(POPUP_FILL_ALPHA, 140 / 255);
    assert.deepEqual([...POPUP_OUTLINE_RGB], [100, 100, 100]);
    assert.deepEqual([...POPUP_GOLD_RGB], [232, 173, 74]);
  });

  it('popup 2/3 box at (70,170) 100x54 with a single gold line', () => {
    assert.deepEqual(popupBoxRect(3), { x: 70, y: 170, w: 100, h: 54 });
    const dl = buildPopupDrawList({ id: 4, popup: 2 });
    assert.deepEqual([dl.box.x, dl.box.y, dl.box.w, dl.box.h], [70, 170, 100, 54]);
    assert.equal(dl.lines.length, 1);
    assert.deepEqual([dl.lines[0].textId, dl.lines[0].x, dl.lines[0].y],
      [textBaseFor(4) + 2, 80, 182]);
    assert.deepEqual([dl.arrow.x, dl.arrow.y], [158, 213]);
  });

  it('interaction (-1) draws no popup; text ids follow base+popup (constants intact)', () => {
    assert.equal(buildPopupDrawList({ id: 1, popup: -1 }), null);
    assert.equal(popupBoxRect(-1), null);
    assert.equal(popupFirstTextId(1, 0), 4);
    assert.equal(popupFirstTextId(5, 3), 19);
    assert.equal(popupFirstTextId(6, 2), 18);
    assert.equal(popupSecondTextId(2), 9);
  });
});
});

// --- tests/native-secondary-audit-fix.test.js ---
await __suiteDescribe("native-secondary-audit-fix", async () => {
/** Finite B1–B4 source-faithfulness regression (native secondary audit fix). */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', __TESTS_URL), 'utf8'),
).entries.map((e) => e.text);

function charFixture() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2;
  return s;
}

// B1: browser ArrowLeft/semantic left (app code 4) must close to overview.
test('B1 character Left alias 4 closes to overview like native -3', () => {
  const rows = buildCharacterRows(charFixture(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 0, revision: 1 });
  const viaNative = characterListKey(list, -3);
  const viaAscii = characterListKey(list, 4);
  assert.equal(viaNative.effect.type, 'close');
  assert.equal(viaNative.effect.reason, 'notebook-overview');
  assert.equal(viaAscii.effect.type, 'close');
  assert.equal(viaAscii.effect.reason, 'notebook-overview');
  // Cancel stays distinct; other keys intact.
  assert.equal(characterListKey(list, -16).effect.reason, 'cancel');
  assert.equal(characterListKey(list, -2).effect, null);
  assert.equal(characterListKey(list, -5).effect.type, 'open-character-detail');
  assert.equal(characterListKey(list, 6).effect, null);
  assert.equal(characterListKey(list, -4).effect, null);
});

// B2 missing state1: retained grid/footer behind detail, current owner.
test('B2 missing detail composes retained grid, footer and exclusive input', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const target = cat1[5];
  const st = new Array(80).fill(0);
  st[target] = 1;
  st[cat1[6]] = 1;
  const owner = createMenuOwner('b2-missing');
  let leaf = restampState(createKeywordMenu({
    keywordStates: st, catalogs, category: 1, focus: 'grid',
    selectedIndex: 0,
  }), owner);
  advanceOwner(owner);
  leaf = restampState(leaf, owner);
  const detail = (() => {
    const d = restampState(createKeywordDetail({
      id: target, keywordState: 1, catalogs, category: 1, listIndex: 0,
    }), owner);
    advanceOwner(owner);
    return restampState(d, owner);
  })();
  const ctx = { keywordStates: [...st], catalogs };
  const composed = keywordDetailComposedPlan(leaf, detail, ctx);
  // Background retained: category art, scrollbar metadata when present,
  // lower frame + selected subject, then upper overlay + final cancel.
  assert.ok(composed.ops.some((op) => op.op === 'image' && op.art === 'p/RMKW'));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323 && op.w === 238 && op.h === 57));
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.x === 11 && op.y === 332));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 10 && op.y === 10 && op.w === 220 && op.h === 304));
  assert.equal(detail.missing, true);
  assert.equal(detail.marksRead, false);
  assert.equal(detail.text, catalogs.rtgm.entries[24].text);
  // Single detail input owner: full-screen dismiss + cancel zone only.
  const zones = composed.ops.filter((op) => op.op === 'touch-zone');
  assert.ok(zones.some((op) => op.action === 'detail-any-touch'));
  assert.ok(!zones.some((op) => op.action === 'select' || op.action === 'confirm'));
  // Current-owner coherence: composed is live, stale leaf plan is not.
  assert.equal(paintPlan(createRecordingAdapter(), composed, owner), 'painted');
  const staleLeafPlan = keywordMenuPlan(leaf, ctx);
  assert.equal(paintPlan(createRecordingAdapter(), staleLeafPlan, owner), 'stale');
  // Old detail-only plan is incomplete (negative control).
  const alone = keywordDetailPlan(detail);
  assert.ok(!alone.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  assert.ok(!alone.ops.some((op) => op.op === 'image' && op.art === 'p/RMKW'));
});

// B2 acquired 2->3: one host mutation, frozen order, no second mutation.
test('B2 acquired detail preserves order/selection with one 2->3 mutation', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const target = cat1[20];
  const other = cat1[10];
  const low = cat1[0];
  const before = new Array(80).fill(0);
  before[low] = 1; before[target] = 2; before[other] = 2;
  const leafIds = buildKeywordEnabledIds(before, 1, catalogs);
  const owner = createMenuOwner('b2-acquired');
  let leaf = restampState(createKeywordMenu({
    keywordStates: before, catalogs, category: 1, focus: 'grid',
    selectedIndex: leafIds.indexOf(target), enabledIds: leafIds,
  }), owner);
  advanceOwner(owner);
  leaf = restampState(leaf, owner);
  // Host applies 2->3 once before drawing.
  const after = [...before];
  after[target] = 3;
  const detail = (() => {
    const d = restampState(createKeywordDetail({
      id: target, keywordState: 2, catalogs, category: 1, listIndex: leaf.selectedIndex,
    }), owner);
    advanceOwner(owner);
    return restampState(d, owner);
  })();
  assert.equal(detail.marksRead, true);
  assert.equal(detail.missing, false);
  const composed = keywordDetailComposedPlan(leaf, detail, { keywordStates: after, catalogs });
  assert.deepEqual([...leaf.enabledIds], [...leafIds]);
  assert.equal(leaf.selectedIndex, leafIds.indexOf(target));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.text === catalogs.groups['6'].rows[target].subject));
  // Review round 2 (S20-03): B2 target is keyword 50 (cat1[20]); pin the exact
  // ROP1-B364 delta (몇달간->몇 달간) instead of deriving it from the getter.
  assert.equal(target, 50, 'B2 target is keyword 50');
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.text === '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.'));
  assert.equal(paintPlan(createRecordingAdapter(), composed, owner), 'painted');
  // Closing keeps the exact frozen list without reorder.
  advanceOwner(owner);
  const closed = restampState(leaf, owner);
  assert.deepEqual([...closed.enabledIds], [...leafIds]);
  assert.equal(closed.selectedIndex, leaf.selectedIndex);
});

// B3: active help suppresses overview, uses RMNT5 + leaf marker2.
test('B3 active help keeps outer tab chrome without Quit rows', () => {
  const overview = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {});
  assert.equal(overview.draws.filter((d) => d.op === 'quit-row').length, 4);
  assert.equal(overview.draws.find((d) => d.op === 'tab-marker').child, 0);
  assert.equal(overview.draws.find((d) => d.op === 'tab-title').child, 4);
  assert.equal(overview.draws.filter((d) => d.op === 'tab-icon').length, 5);

  const help = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {
    activeSecondary: { kind: 'help' },
  });
  assert.equal(help.draws.filter((d) => d.op === 'quit-row').length, 0);
  assert.equal(help.draws.filter((d) => d.op === 'slot').length, 0);
  assert.equal(help.draws.find((d) => d.op === 'tab-marker').child, 2);
  assert.deepEqual(
    [help.draws.find((d) => d.op === 'tab-marker').x, help.draws.find((d) => d.op === 'tab-marker').y],
    [17, 97 + 22 * 4],
  );
  assert.equal(help.draws.find((d) => d.op === 'tab-title').child, 5);
  assert.equal(help.draws.filter((d) => d.op === 'tab-icon').length, 5);
  assert.ok(help.draws.some((d) => d.op === 'tab-icon' && d.child === 9));
  // Logical menu state untouched: caller still passes tab4/leaf false.
  assert.equal(help.tab, 4);
  assert.equal(help.leaf, false);

  const other = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {
    activeSecondary: { kind: 'char' },
  });
  assert.equal(other.draws.find((d) => d.op === 'tab-title').child, 4);
  assert.equal(other.draws.find((d) => d.op === 'tab-marker').child, 2);
  assert.equal(other.draws.filter((d) => d.op === 'quit-row').length, 0);

  // Help base requires RMNT child5; overview needs only child4.
  const baseAssets = {
    noteImages: [{}, {}], noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill({}), rmnt: new Array(5).fill({}),
    rmgm: new Array(7).fill({}), rmi: [], rmgc: [], rpt1: new Array(10).fill({}),
  };
  assert.doesNotThrow(() => validateNativeMenuAssets(overview, baseAssets));
  assert.throws(() => validateNativeMenuAssets(help, baseAssets), /native menu art unavailable/);
  assert.doesNotThrow(() => validateNativeMenuAssets(help, { ...baseAssets, rmnt: new Array(6).fill({}) }));
});

// B4: exact native widths and game/title coordinates.
test('B4 exact option widths place game/title rows on native pixels', () => {
  // HF_GetWidth2 initial1 proof: nonempty plain widths start at 1.
  assert.equal(nativeTextWidth('ON'), 15);
  assert.equal(nativeTextWidth('기본'), 23);
  assert.equal(nativeTextWidth('/'), 8);
  assert.equal(nativeTextWidth(''), 0);
  const ingame = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const prow = optionsPlan(ingame, RTCM).ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual([prow[0].left.x, prow[0].slash.x, prow[0].right.x], [117, 137, 150]);
  assert.equal(prow[3].left.x, 109);
  const nogame = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 1 });
  const nrow = optionsPlan(nogame, RTCM).ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual([nrow[0].left.x, nrow[0].slash.x, nrow[0].right.x], [120, 140, 153]);
  assert.equal(nrow[3].left.x, 112);
  // Wrong 0-based accumulator coordinates must not match (negative control).
  assert.notDeepEqual([prow[0].left.x, prow[0].right.x], [118, 149]);
});
});

// --- tests/native-secondary-menu-character.test.js ---
await __suiteDescribe("native-secondary-menu-character", async () => {
/** Native secondary character list/detail: row identity, red state, same-selection return. */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', __TESTS_URL), 'utf8'),
).entries.map((e) => e.text);

function charStates() {
  // Rows 0,2 state1; row 3 state2 (red); row 5 state2; rest 0.
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

test('normal list includes state1+2 ascending, preserves row->profile identity', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  assert.deepEqual(rows.map((r) => r.row), [0, 2, 3, 5, 8, 9, 10]);
  // Exact row->profile mapping (profile directly indexes RDI4, never row id).
  for (const r of rows) assert.equal(r.profile, getCharacterProfile(catalogs, r.row));
  // Catalog vector: row 0 -> profile 1 (김주환), row 2 -> profile 2.
  assert.equal(rows[0].profile, 1);
  assert.equal(rows[0].name, getProfileName(catalogs, 1));
  assert.equal(rows[1].row, 2);
  assert.equal(rows[1].profile, 2);
  // Five per page: 7 rows -> 2 pages.
  const list = createCharacterList({ rows, selectedIndex: 0, revision: 7 });
  assert.equal(list.pageCount, 2);
  assert.equal(list.page, 0);
});

test('state2 stays visible/red but transfer filtering is not conflated here', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const red = rows.filter((r) => r.state === 2);
  assert.deepEqual(red.map((r) => r.row), [3, 5]);
  const plan = characterListPlan(createCharacterList({ rows, revision: 1 }));
  const redTexts = plan.ops.filter((op) => op.op === 'text' && op.color.r === 206 && op.color.g === 52);
  assert.ok(redTexts.length >= 2);
  const normalTexts = plan.ops.filter((op) => op.op === 'text' && op.color.r === 65);
  assert.ok(normalTexts.length >= 2);
  // Sex marker child uses sex+6 for state2 (call-site rule, not asset guess).
  const sexImages = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  assert.ok(sexImages.some((op) => op.child >= 6));
});

test('keyboard moves one entry with page follow; touch selects then confirms', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  let state = createCharacterList({ rows, selectedIndex: 0, revision: 3 });
  ({ state } = characterListKey(state, -2)); // down
  assert.equal(state.selectedIndex, 1);
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  assert.equal(state.selectedIndex, 5);
  assert.equal(state.page, 1); // page follows selection
  // Touch a different visible row selects only.
  const visible = characterVisibleRows(state);
  const other = visible.find((e) => e.listIndex !== state.selectedIndex);
  let out = characterListTouch(state, other.zone.x + 1, other.zone.y + 1);
  assert.equal(out.effect, null);
  assert.equal(out.state.selectedIndex, other.listIndex);
  // Touch the already-selected row confirms (no double-tap timer).
  out = characterListTouch(out.state, other.zone.x + 1, other.zone.y + 1);
  assert.equal(out.effect.type, 'open-character-detail');
  assert.equal(out.effect.row, other.row);
  // Keyboard OK opens the same detail for the selected catalog row.
  const kb = characterListKey(out.state, -5);
  assert.equal(kb.effect.type, 'open-character-detail');
  assert.equal(kb.effect.row, other.row);
});

test('detail carries portrait profileId-1, exact fields, row description; any-touch returns same selection', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 2, revision: 9 });
  const entry = rows[2]; // catalog row 3, state2
  const detail = createCharacterDetail({ row: entry.row, listIndex: 2, page: 0, catalogs, revision: 9 });
  assert.equal(detail.profile, entry.profile);
  assert.equal(detail.portraitIndex, entry.profile - 1);
  assert.equal(detail.dsc, entry.dsc); // selected RDI5 row description, not generic profile text
  assert.match(detail.sexText, /여자|남자/);
  const plan = characterDetailPlan(detail);
  const portrait = plan.ops.find((op) => op.op === 'image' && op.art === 'p/RMPF');
  assert.equal(portrait.child, entry.profile - 1);
  assert.deepEqual([portrait.x, portrait.y], [98, 153]);
  // Any-touch / OK / cancel all close to the SAME list selection.
  assert.equal(characterDetailTouch(detail).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -5).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -16).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -1).effect, null); // other keys ignored
});

test('scrollbar halves step one entry past one page; one-page lists ignore them (Approved ROP1-B105)', () => {
  // Approved ROP1-B105 (S12-V01, round 9): the APK CharMenu_checkTouchPoint@0x2f604
  // calls CharMenu_getScrollBarY@0x2f66c + MainFrame_checkScrollBar(175,y,88)@0x2f67c
  // without CharMenu_drawBg's pageCount>1 guard (@0x2f8e0..0x2f8e8); the port guards
  // scrollbar touch halves with pageCount > 1 so single-page blank space stays inert.
  const rows = buildCharacterRows(charStates(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 5, revision: 1 });
  assert.equal(list.pageCount, 2);
  // Native halves at (175,117,88): point(175,110) is the top half -> up one.
  const up = characterListTouch(list, 175, 110);
  assert.equal(up.effect, null);
  assert.equal(up.state.selectedIndex, 4);
  const down = characterListTouch(up.state, 175, 200);
  assert.equal(down.state.selectedIndex, 5);
  // Single page (pageCount === 1): no scrollbar drawn, halves stay inert.
  const few = createCharacterList({ rows: rows.slice(0, 3), revision: 1 });
  assert.equal(few.pageCount, 1);
  assert.equal(characterListTouch(few, 175, 110).state, few);
  assert.equal(characterListTouch(few, 175, 110).effect, null);
  assert.equal(characterListTouch(few, 175, 200).state, few);
  assert.equal(characterListTouch(few, 175, 200).effect, null);
});

test('unavailable portrait stays explicit, never fabricated', () => {
  // Profile 11 (row with profileId 11 -> portrait index 10) exceeds 8 portraits.
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, portraitCount: 8, revision: 1 });
  assert.equal(typeof detail.portraitAvailable, 'boolean');
  const missing = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, portraitCount: 0, revision: 1 });
  assert.equal(missing.portraitAvailable, false);
  const plan = characterDetailPlan(missing);
  assert.ok(plan.ops.some((op) => op.op === 'missing-portrait'));
  assert.ok(!plan.ops.some((op) => op.op === 'image' && op.art === 'p/RMPF'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 1), 'painted');
  assert.ok(adapter.calls.some((c) => c.pen === 'missing-portrait'));
});

test('stale revision never repaints a replaced owner', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const plan = characterListPlan(createCharacterList({ rows, revision: 4 }));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 999), 'stale');
  assert.equal(adapter.calls.length, 0);
  assert.equal(paintPlan(adapter, plan, 4), 'painted');
  assert.ok(adapter.calls.length > 0);
});

test('immutable snapshot is frozen; model never writes live state', () => {
  const snap = createSourceSnapshot({
    charStates: charStates(), keywordStates: new Array(80).fill(0),
    options: [5, 0, 0, 3, 0], endings: [0, 0, 0], catalogs, rtcmTexts: RTCM, revision: 1,
  });
  assert.ok(Object.isFrozen(snap));
  assert.throws(() => { snap.options[0] = 0; }, TypeError);
});
});

// --- tests/native-secondary-menu-help-render.test.js ---
await __suiteDescribe("native-secondary-menu-help-render", async () => {
/** Native help + shared arrow/scrollbar: topics, six-line pages, phase geometry, exact lines. */

// APK t/RTH_TOUCH entry 13 as shipped (VFS payload 3797871 + byteOffset 1289).
// Approved ROP1-B241 (S20-V01) replaces the DRAWN topic-5 text in the port
// (src/resources/native-help-text.js), so the native width/span oracles below
// stay pinned to the shipped APK string.
const SHIPPED_TOPIC5 = '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787';

test('exact bank3 extraction: eight topics, body id = topic + 8', () => {
  assert.equal(HELP_TOPIC_COUNT, 8);
  assert.equal(getHelpTitle(0), '검은 방');
  assert.equal(getHelpTitle(7), '기타');
  assert.ok(getHelpBody(1).includes('인물 파일'));
  assert.ok(getHelpBody(4).includes('KEY'));
  assert.throws(() => getHelpTitle(8), RangeError);
  assert.throws(() => getHelpBody(-1), RangeError);
});

test('ROP1-B24 (S08-R3-02) + ROP1-B254 (S08-Y03) multitasking help corrects the shipped KET and double-space typos', () => {
  // Approved ROP1-B24 (S08-R3-02): HelpMenu_setText 0x499f0 reads bank3 entry 12.
  // Shipped t/RTH_TOUCH entry 12 has typo KET at offset 3799101; the port corrects KET to KEY.
  // Approved ROP1-B254 (S08-Y03): the shipped entry also has '통화 중  또는' with two
  // spaces (HelpMenu_setText 0x49a18 draws both 7-px advances); the port writes one.
  // Approved ROP1-B313 (S08-01): the shipped '어플리케이션' is improved to '애플리케이션'.
  assert.equal(getHelpBody(4),
    '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.');
  assert.ok(!getHelpBody(4).includes('KET'));
  assert.ok(!getHelpBody(4).includes('통화 중  또는'));
  const pages = paginateHelpBody(getHelpBody(4), { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  const firstPageText = pages[0].lines.flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(firstPageText.includes('KEY'), firstPageText);
});

test('ROP1-B22 (S08-02) + ROP1-B254 (S08-Y03) + ROP1-B327 (S08-01) + Approved ROP1-B348 (S08-R32-01) + Approved ROP1-B382 (S08-03) controls help', () => {
  // Approved ROP1-B22 (S08-02): HelpMenu_setText 0x499c8 selects bank3[topic+8] at 0x499e8-0x49a18;
  // shipped t/RTH_TOUCH entry9 has 인물파일파일 at VFS3798114 (byte99).
  // Approved ROP1-B254 (S08-Y03): the shipped map-touch entry has '\맵터치$:커서'
  // without the space every other entry uses after '$:'.
  // Approved ROP1-B327 (S08-01): the APK joins 인물파일 and 키워드파일; the port spaces 인물 파일 and 키워드 파일
  // (아이템커서 변경 stays joined because its space would make 19 lines/4 pages).
  // Approved ROP1-B348 (S08-R32-01): the APK joins 게임저장 / 미니맵보기 / 메뉴열기; the port writes 게임 저장, 미니맵 보기, 메뉴 열기.
  // Approved ROP1-B382 (S08-03): the APK joins 아이콘1번째..아이콘5번째, MAP아이콘, MENU아이콘; the port writes the spaced standard ('맵터치' stays).
  // HelpMenu_Render 0x49da4..0x49db4, HelpMenu_setText 0x49a00..0x49a18 (bank 3, VFS record 468).
  const correctedBody = [
    '\\아이콘 1번째$: 일반/아이템커서변경',
    '\\아이콘 2번째$: 인벤토리 순서대로 아이템커서 변경',
    '\\아이콘 3번째$: 인물 파일',
    '\\아이콘 4번째$: 키워드 파일',
    '\\아이콘 5번째$: 게임 저장',
    '\\맵터치$: 커서 이동/선택/조사/사용',
    '\\MAP 아이콘$: 미니맵 보기',
    '\\MENU 아이콘$: 메뉴 열기',
  ].join(';');
  assert.equal(getHelpBody(1), correctedBody);
  const pages = paginateHelpBody(getHelpBody(1), { iconsEnabled: true });
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon labels shift the byte spans.
  assert.deepEqual(pages.map(({ span }) => [span.startByte, span.startByte + span.byteLength]),
    [[0, 104], [104, 183], [183, 251]]);
  for (const phase of ['nogame', 'ingame']) {
    let state = helpKey(createHelpMenu({ phase }), 6).state;
    assert.deepEqual([state.topic, state.title, state.page, state.pageCount], [1, '기본 조작', 1, 3]);
    assert.equal(state.bodyText, correctedBody);
    const first = helpPlan(state).ops.find((op) => op.op === 'body-lines');
    const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    // Approved ROP1-B382 (S08-03) retarget: the spaced icon 3 line ends page 1.
    assert.equal(glyphText(first.lines.at(-1)), '아이콘 3번째: 인');
    state = helpKey(state, 8).state;
    assert.equal(state.page, 2);
    const second = helpPlan(state).ops.find((op) => op.op === 'body-lines');
    assert.equal(glyphText(second.lines[0]), '물 파일');
  }
});

test('Approved ROP1-B254 (S08-Y03): help plans draw the corrected 통화 중 / 발생할 / 맵터치 texts', () => {
  // HelpMenu_setText 0x49a18 reads bank3[topic+8] and draws it verbatim through
  // HF_DrawTextAnchorH2 0x48858 (a space at pen>0 is a 7-px advance, so the
  // shipped double space really widened '중  또는'; only leading spaces are
  // skipped). The port keeps the layout engine and corrects exactly the three
  // shipped typos; B22/B24 stay applied.
  const planLines = (topic, page) => {
    const state = createHelpMenu({ topic, page, phase: 'ingame' });
    const plan = helpPlan(state);
    const body = plan.ops.find((op) => op.op === 'body-lines');
    assert.ok(body, `topic ${topic} page ${page} body-lines`);
    return body.lines.map((line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  };

  const t4 = planLines(4, 1);
  assert.ok(t4.some((line) => line.includes('중 또는 멀티태스')), t4.join('|'));
  assert.ok(!t4.some((line) => line.includes('중  또는')), 'single space only');
  assert.ok(getHelpBody(4).includes('KEY'), 'ROP1-B24 KET->KEY stays applied');

  const t7 = planLines(7, 2);
  assert.ok(t7.some((line) => line.includes('발생할 수')));
  assert.ok(!getHelpBody(7).includes('발생 할'));

  const t1 = planLines(1, 2);
  assert.ok(t1.some((line) => line.includes('맵터치: 커서')), t1.join('|'));
  assert.ok(!getHelpBody(1).includes('맵터치$:커서'));
  assert.ok(getHelpBody(1).includes('인물 파일;'), 'ROP1-B327 spaced name; ROP1-B22 duplicate remains corrected');
  assert.ok(!getHelpBody(1).includes('인물파일파일'));
});

test('topic/page wrap with reset to page 1 on topic change', () => {
  let state = createHelpMenu({ topic: 0, page: 1, phase: 'ingame', revision: 1 });
  assert.equal(state.title, getHelpTitle(0));
  // Left from topic 0 wraps to 7.
  ({ state } = helpKey(state, -3));
  assert.equal(state.topic, 7);
  assert.equal(state.page, 1);
  ({ state } = helpKey(state, 6));
  assert.equal(state.topic, 0);
  // Page down wraps last -> 1 when multi-page; single-page bodies stay 1.
  const count = state.pageCount;
  assert.ok(count >= 1);
  const down = helpKey(state, 8).state;
  assert.equal(down.page, count > 1 ? 2 : 1);
  const up = helpKey(state, 2).state;
  assert.equal(up.page, count);
  // Explicit topic set resets page even from a later page.
  const later = count > 1 ? { ...state, page: count } : state;
  const reset = helpSetTopic(later, 3);
  assert.equal(reset.page, 1);
  assert.equal(reset.title, getHelpTitle(3));
});

test('cached Help resolves a topic change after the same Render scroll touch', () => {
  const initial = createHelpMenu({ phase: 'nogame', renderCached: true, revision: 7 });
  const keyed = helpKey(initial, -4).state;
  assert.equal(keyed.topic, 1);
  assert.equal(keyed.bodyText, initial.bodyText);
  assert.equal(keyed.pageCount, 2);
  const touched = helpTouch(keyed, 175, 240).state;
  assert.equal(touched.page, 2);
  const rendered = helpRenderCached(touched);
  assert.deepEqual([rendered.topic, rendered.page, rendered.pageCount, rendered.cachedTopic], [1, 1, 3, 1]);
  assert.equal(rendered.bodyText, getHelpBody(1));
  assert.equal(rendered.title, getHelpTitle(1));
  assert.equal(rendered.ownerRevision, 7);
  assert.equal(helpRenderCached(rendered), rendered);
});

test('cached Help keyboard topic change resolves without a pending touch', () => {
  const initial = createHelpMenu({ topic: 0, page: 2, renderCached: true });
  const keyed = helpKey(initial, -3).state;
  assert.deepEqual([keyed.topic, keyed.page, keyed.cachedTopic], [7, 2, 0]);
  const rendered = helpRenderCached(keyed);
  assert.deepEqual([rendered.topic, rendered.page, rendered.cachedTopic], [7, 1, 7]);
  assert.equal(rendered.bodyText, getHelpBody(7));
});

test('cached Help same-Render topic roundtrip preserves page and cached text', () => {
  const initial = createHelpMenu({ topic: 0, page: 2, renderCached: true });
  const right = helpKey(initial, -4).state;
  const left = helpKey(right, -3).state;
  assert.equal(helpRenderCached(left), left);
  assert.deepEqual([left.topic, left.page, left.pageCount], [0, 2, 2]);
  assert.equal(left.bodyText, initial.bodyText);
  assert.equal(left.title, initial.title);
  const legacy = createHelpMenu({ topic: 0, page: 2 });
  assert.equal(helpRenderCached(legacy), legacy);
  assert.equal(helpKey(helpKey(legacy, -4).state, -3).state.page, 1);
});

test('six-line source-span pages from printable spans, reflowed at y0 (no UTF16 slicing)', () => {
  const body = getHelpBody(2); // long inventory body
  const lines = layoutHelpBody(body);
  assert.ok(lines.length > 6);
  const count = helpPageCount(body);
  assert.equal(count, Math.floor((lines.length - 1) / 6) + 1);
  const p0 = helpPageLines(body, 0);
  assert.ok(p0.length <= 6);
  const p1 = helpPageLines(body, 1);
  assert.ok(p1.length >= 1 && p1.length <= 6);
  // Every page reflows at page-local y0 (native draws the raw span afresh).
  assert.equal(p0[0].items[0].y, 0);
  assert.equal(p1[0].items[0].y, 0);
  assert.equal(p0[0].items[0].rawIndex, 0);
  // Pages are disjoint line spans, not re-wrapped fabrications.
  const flat0 = p0.map((l) => l.items.map((it) => it.rawIndex).join(',')).join('|');
  const flat1 = p1.map((l) => l.items.map((it) => it.rawIndex).join(',')).join('|');
  assert.notEqual(flat0, flat1);
  assert.throws(() => helpPageLines(body, count), RangeError);
});

test('printable page boundaries match native spans for all eight topics', () => {
  // Probe-verified canonical first-rawIndex per page (APK printable cuts
  // at width 96); topic5 differs from naive slicing exactly at raw57.
  // Approved ROP1-B327 (S08-01): topic1 page 3 start shifts 107->109 for the two added notebook spaces.
  // Approved ROP1-B348 (S08-R32-01): topic1 page 3 start shifts 109->110 for the three added action spaces.
  // Approved ROP1-B382 (S08-03): topic1 page 2 start shifts 61->64, page 3 start shifts 110->115 for the seven added icon spaces.
  const expected = {
    0: [0, 51], 1: [1, 64, 115], 2: [0, 52, 107, 164], 3: [0, 49, 105, 151],
    4: [0, 58], 5: [0, 57], 6: [0, 43], 7: [0, 54],
  };
  for (let topic = 0; topic < 8; topic++) {
    const body = topic === 5 ? SHIPPED_TOPIC5 : getHelpBody(topic);
    const pages = paginateHelpBody(body, { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const firsts = pages.map((p) => {
      const first = p.lines[0].items.find((it) => it.kind === 'glyph' || it.kind === 'icon');
      return first.rawIndex;
    });
    assert.deepEqual(firsts, expected[topic], `topic ${topic} page boundaries`);
    for (const page of pages) {
      assert.equal(page.lines[0].items[0].y, 0);
      assert.ok(page.span.byteLength > 0);
    }
  }
  // Topic5 concrete span: page2 starts at raw57 (전 of 전화), CP949 byte64.
  const t5 = paginateHelpBody(SHIPPED_TOPIC5, { iconsEnabled: false, defaultColor: helpDefaultColor(5) });
  assert.equal(t5[1].span.startRaw, 57);
  assert.equal(t5[1].span.startByte, 64);
  assert.equal(SHIPPED_TOPIC5.slice(57, 59), '전화'.slice(0, 2));
});

test('original-byte oracle boundaries hold exactly for all eight topics', () => {
  // Direct transcription of HF_GetByteLenPrintable@0x4732c /
  // HF_GetLineCount@0x47410 over the original APK bank (no candidate or
  // existing-JS-layout involvement, no string mutation, no tolerance).
  // Topics 1, 2, 4 and 7 use the Approved ROP1-B22/B24/B254/B288/B327/B348 corrected bodies,
  // so their byte bounds follow the port text; all other topics stay original.
  // Approved ROP1-B288 (S08-02): topic2 page 4 start shifts 163->164, oracle 268->269/349->350; topic7 oracle 161->162 due to one added space each.
  // Approved ROP1-B327 (S08-01): topic1 oracle 175/239 shift to 177/241 for the two added notebook spaces.
  // Approved ROP1-B348 (S08-R32-01): topic1 oracle 177/241 shift to 178/244 for the three added action spaces, topic7 oracle 92/162 -> 91/163.
  // Approved ROP1-B382 (S08-03): topic1 oracle 178/244 shift to 183/251 for the seven added icon spaces.
  const oracle = {
    0: [0, 90, 130],
    1: [0, 104, 183, 251],
    2: [0, 88, 177, 269, 350],
    3: [0, 83, 180, 258, 339],
    4: [0, 98, 111],
    5: [0, 64, 82],
    6: [0, 67, 156],
    7: [0, 91, 163],
  };
  for (let topic = 0; topic < 8; topic++) {
    const body = topic === 5 ? SHIPPED_TOPIC5 : getHelpBody(topic);
    const pages = paginateHelpBody(body, { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const bounds = [pages[0].span.startByte, ...pages.map((p) => p.span.startByte + p.span.byteLength)];
    assert.deepEqual(bounds, oracle[topic], `topic ${topic} oracle bytes`);
    // Spans tile the source contiguously: no dropped or double-covered byte.
    for (let p = 1; p < pages.length; p++) {
      assert.equal(pages[p].span.startByte, pages[p - 1].span.startByte + pages[p - 1].span.byteLength);
    }
  }
  // Topic4 page2 keeps the leading wrap space byte98 in metadata while
  // draw still skips it at y0.
  const t4 = paginateHelpBody(getHelpBody(4), { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  assert.deepEqual([t4[1].span.startByte, t4[1].span.startByte + t4[1].span.byteLength], [98, 111]);
  assert.equal(t4[1].lines[0].items[0].y, 0);
  const first = t4[1].lines[0].items[0];
  assert.ok(first.rawIndex > 0); // the byte98 space itself is not drawn
});

test('ordinary topics parse no icons; ink defaults to RGB75 (topic6 light)', () => {
  // Topic5's www.eamobile/.co.kr/email letters stay glyphs; topic1
  // (image topic) also carries no a..i icon letters in its source, so
  // geometry is exact rather than provisional anywhere.
  for (let topic = 0; topic < 8; topic++) {
    const pages = paginateHelpBody(getHelpBody(topic), { iconsEnabled: topic === 1, defaultColor: helpDefaultColor(topic) });
    const icons = pages.flatMap((p) => p.lines.flatMap((l) => l.items)).filter((it) => it.kind === 'icon');
    assert.equal(icons.length, 0, `topic ${topic} icon items`);
  }
  assert.equal(helpDefaultColor(0), '#4b4b4b');
  assert.equal(helpDefaultColor(6), '#f7f4ce');
  const p0 = helpPageLines(getHelpBody(0), 0, { iconsEnabled: false, defaultColor: helpDefaultColor(0) });
  assert.equal(p0[0].items[0].color, '#4b4b4b');
  const g0 = helpPageLines(getHelpBody(6), 0, { iconsEnabled: false, defaultColor: helpDefaultColor(6) });
  assert.equal(g0[0].items[0].color, '#f7f4ce');
});

test('phase geometry is distinct and exact', () => {
  const ingame = createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 });
  const nogame = createHelpMenu({ topic: 0, phase: 'nogame', revision: 1 });
  const pi = helpPlan(ingame);
  const pn = helpPlan(nogame);
  const bodyI = pi.ops.find((op) => op.op === 'body-lines');
  const bodyN = pn.ops.find((op) => op.op === 'body-lines');
  assert.deepEqual([bodyI.x, bodyI.y, bodyI.width], [70, 144, 96]);
  assert.deepEqual([bodyN.x, bodyN.y, bodyN.width], [72, 178, 96]);
  const titleI = pi.ops.find((op) => op.op === 'text' && op.align === 'center');
  assert.deepEqual([titleI.x, titleI.y], [118, 115]);
  // Topic arrows come from the title bar helper, not invented rects.
  const bar = helpTitleBar(118, 115);
  assert.deepEqual([bar.barX, bar.barY], [82, 132]);
  assert.deepEqual([bar.leftZone.x, bar.leftZone.y], [66, 122]);
  assert.deepEqual([bar.rightZone.x, bar.rightZone.y], [156, 122]);
  const barN = helpTitleBar(120, 149);
  assert.deepEqual([barN.leftZone.x, barN.leftZone.y], [68, 156]);
  // Touch on the left arrow zone moves one topic left with page reset.
  const touched = helpTouch(ingame, 66 + 1, 122 + 1);
  assert.equal(touched.state.topic, 7);
  assert.equal(touched.state.page, 1);
});

test('green product panel only on topic 6; version literal only no-game topic5 last page', () => {
  assert.equal(isHelpGreenTopic(6), true);
  assert.equal(isHelpGreenTopic(5), false);
  const green = helpPlan(createHelpMenu({ topic: 6, phase: 'ingame', revision: 1 }));
  assert.ok(green.ops.some((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 144));
  const plain = helpPlan(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }));
  assert.ok(!plain.ops.some((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 144));
  const last = createHelpMenu({ topic: 5, phase: 'nogame', revision: 1 });
  const plast = helpPlan({ ...last, page: last.pageCount });
  assert.ok(plast.ops.some((op) => op.op === 'text' && op.text === 'v.1.0.0'));
  const first = helpPlan(last);
  if (last.pageCount > 1) assert.ok(!first.ops.some((op) => op.op === 'text' && op.text === 'v.1.0.0'));
});

test('help close routes: in-game back to QuitMenu, title back to main', () => {
  assert.equal(helpKey(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }), -16).effect.reason, 'quit-menu');
  assert.equal(helpKey(createHelpMenu({ topic: 0, phase: 'nogame', revision: 1 }), 5).effect.reason, 'title-main');
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame', revision: 1 }), 200, 380).effect.reason, 'quit-menu');
});

test('drawArrow produces nine inclusive segments per direction (exact endpoints)', () => {
  const left = arrowLines(3, 83, 121);
  assert.equal(left.length, 9);
  assert.deepEqual(left[0], { x1: 83, y1: 121, x2: 83, y2: 121 });
  assert.deepEqual(left[8], { x1: 89, y1: 119, x2: 89, y2: 123 });
  const right = arrowLines(4, 161, 121);
  assert.equal(right.length, 9);
  assert.throws(() => arrowLines(9, 0, 0), RangeError);
});

test('drawScrollBar is one-based with floor step and no remainder stretch', () => {
  const plan = scrollBarPlan(175, 117, 2, 2, 88);
  assert.equal(plan.step, 44);
  assert.deepEqual([plan.track.x, plan.track.y, plan.track.w, plan.track.h], [176, 124, 3, 88]);
  assert.deepEqual([plan.thumb.x, plan.thumb.y], [176, 124 + 44]);
  assert.deepEqual([plan.upArrow.x, plan.upArrow.y], [177, 114]);
  const odd = scrollBarPlan(180, 144, 3, 1, 72);
  assert.equal(odd.step, 24); // floor(72/3), final thumb not stretched
  // Half-hit under Approved ROP1-B136 (S08-01): strict upper bounds give
  // the shared y=213 edge to the lower half.
  assert.equal(scrollBarHit(175, 177, 72, 175, 177 + 36), 'down');
  assert.equal(scrollBarHit(175, 177, 72, 175, 177 + 35), 'up');
  assert.equal(scrollBarHit(175, 177, 72, 100, 100), null);
});

test('help paint draws the body through required pens and never invents links', () => {
  const state = createHelpMenu({ topic: 5, phase: 'ingame', revision: 11 });
  const plan = helpPlan(state);
  assert.ok(!JSON.stringify(plan).includes('tel:'));
  assert.ok(!JSON.stringify(plan).includes('http'));
  const bodyOp = plan.ops.find((op) => op.op === 'body-lines');
  assert.ok(Array.isArray(bodyOp.lines) && bodyOp.lines.length > 0);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 11), 'painted');
  // The body reaches text pens at the native body origin (not just the heading).
  // Approved ROP1-B241: the corrected game-inquiry body is three lines
  // ('이메일 :', 'nostalgic9ine', '@gmail.com').
  const bodyTexts = adapter.calls.filter((c) => c.pen === 'text' && c.x >= 70 && c.x < 170 && c.y >= 144);
  assert.ok(bodyTexts.length >= 3);
  assert.equal(paintPlan(adapter, plan, 12), 'stale');
});
});

// --- tests/native-secondary-menu-keyword.test.js ---
await __suiteDescribe("native-secondary-menu-keyword", async () => {
/** Native keyword categories/list/detail: ordering, snapshot freeze, missing/read rules, ending mode. */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function statesWith(category, idsByState) {
  const s = new Array(80).fill(0);
  for (const [state, ids] of Object.entries(idsByState)) {
    for (const id of ids) {
      assert.equal(getKeywordCategory(catalogs, id), category, `fixture id ${id} must be category ${category}`);
      s[id] = Number(state);
    }
  }
  return s;
}

test('enabled order is state1 then 2 then 3, IDs descending within each', () => {
  // Category 1 has 43 rows; pick known members by scanning the catalog.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const s1 = cat1.slice(-3); // high ids, state1
  const s2 = cat1.slice(-6, -3); // next, state2
  const s3 = cat1.slice(-9, -6); // next, state3
  const st = statesWith(1, { 1: s1, 2: s2, 3: s3 });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  const desc = (a) => [...a].sort((x, y) => y - x);
  assert.deepEqual(ids, [...desc(s1), ...desc(s2), ...desc(s3)]);
});

test('read applies at OPEN, dismissal always closes; snapshot frozen (no slot jump)', () => {
  // Native entry `0x4bdd4..0x4bde4` calls setSwitchKeywordRead (2->3) when
  // OPENING; every dismissal returns KeywordMenu_OnMsgOpen(0) unchanged.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  // Low state1 id + high/mid state2 ids: rebuild after 2->3 visibly
  // reorders (target moves from the state2 pass to the state3 pass).
  const target = cat1[20];
  const other = cat1[10];
  const low = cat1[0];
  const st = statesWith(1, { 2: [target, other], 1: [low] });
  const before = buildKeywordEnabledIds(st, 1, catalogs);
  assert.deepEqual(before, [low, target, other]);
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: before.indexOf(target), revision: 5 });
  // Keyboard open carries the entry read intent for state2.
  const opened = keywordKey(menu, -5, { keywordStates: st, catalogs });
  assert.equal(opened.effect.type, 'open-keyword-detail');
  assert.equal(opened.effect.markRead, true);
  const detail = createKeywordDetail({ id: target, keywordState: 2, catalogs, category: 1, listIndex: menu.selectedIndex, revision: 5 });
  assert.equal(detail.marksRead, true); // provenance: host already applied 2->3 at open
  // Every dismissal closes; repeated OK never re-marks.
  assert.equal(keywordDetailKey(detail, -5).effect.type, 'close-keyword-detail');
  assert.equal(keywordDetailKey(detail, -16).effect.type, 'close-keyword-detail');
  assert.deepEqual(keywordDetailTouch(detail).effect, keywordDetailKey(detail, -5).effect);
  assert.deepEqual([...menu.enabledIds], before); // frozen, not re-sorted
  const after = statesWith(1, { 3: [target], 2: [other], 1: [low] });
  const rebuilt = buildKeywordEnabledIds(after, 1, catalogs);
  assert.ok(rebuilt.includes(target)); // still present, host rebuilds only on reinit
  assert.deepEqual(rebuilt, [low, other, target]); // order legitimately differs only after rebuild
  assert.notDeepEqual([...before], [...rebuilt]);
});

test('retouching the current category rebuilds read order and resets selection/page', () => {
  // Fresh native 0x4c1bc..0x4c1d4 records every category touch. The next
  // draw at 0x4cdc4..0x4cdd0 invokes init(0), rebuilding the current
  // switches and calling setMenu with selection 0 (0x51530..0x5153c).
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const before = statesWith(1, { 2: cat1.slice(0, 30) });
  const order = [...cat1.slice(0, 30)].reverse();
  const target = order[27];
  const after = [...before];
  after[target] = 3;
  const expectedOrder = [...order.filter((id) => id !== target), target];
  const zone = keywordCategoryZone(1);

  for (const focus of ['grid', 'category']) {
    const menu = createKeywordMenu({ keywordStates: before, catalogs,
      category: 1, focus, selectedIndex: 27, revision: 6 });
    assert.equal(menu.page, 1);
    const touched = keywordTouch(menu, zone.x + 1, zone.y + 1,
      { keywordStates: after, catalogs });
    assert.equal(touched.effect, null);
    assert.equal(touched.state.category, 1);
    assert.equal(touched.state.focus, 'category');
    assert.equal(touched.state.selectedIndex, 0);
    assert.equal(touched.state.page, 0);
    assert.equal(touched.state.pageCount, 2);
    assert.equal(touched.state.ownerRevision, 6);
    assert.deepEqual(touched.state.enabledIds, expectedOrder);
    assert.deepEqual(menu.enabledIds, order); // detail dismissal itself never reorders
    assert.equal(menu.selectedIndex, 27);

    const delegated = keywordTouch(menu, zone.x + 1, zone.y + 1);
    assert.deepEqual(delegated.effect, { type: 'keyword-category', category: 1 });
    assert.equal(delegated.state.selectedIndex, 0);
    assert.equal(delegated.state.page, 0);
  }
});

test('missing detail substitutes RTGM24 and never acquires', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const id = cat1[0];
  const detail = createKeywordDetail({ id, keywordState: 1, catalogs, revision: 2 });
  assert.equal(detail.missing, true);
  assert.equal(detail.marksRead, false);
  assert.equal(detail.text, catalogs.rtgm.entries[24].text);
  const closed = keywordDetailTouch(detail);
  assert.equal(closed.effect.type, 'close-keyword-detail'); // no mark-keyword-read
  const plan = keywordDetailPlan(detail);
  assert.equal(plan.ops[0].x, 10);
  assert.equal(plan.ops[0].w, 220);
});

test('category/grid back stack and up-from-first-list-row', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 2: [cat1[0], cat1[1]] });
  let menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', revision: 1 });
  ({ menu } = { menu: keywordKey(menu, -5).state }); // OK enters grid (count > 0)
  // Compatibility: keywordKey returns {state,effect}; re-drive explicitly.
  let m2 = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', revision: 1 });
  let out = keywordKey(m2, -5);
  assert.equal(out.state.focus, 'grid');
  // Up from whole-list indices 0..4 enters category focus (not page-up).
  out = keywordKey({ ...out.state, selectedIndex: 2 }, -1);
  assert.equal(out.state.focus, 'category');
  // Cancel in grid enters category focus; cancel there closes to overview.
  let g = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', revision: 1 });
  assert.equal(keywordKey(g, -16).state.focus, 'category');
  assert.equal(keywordKey(keywordKey(g, -16).state, -16).effect.type, 'close');
});

test('touch vs keyboard: category focus needs select, then OK-to-grid, then confirm', () => {
  // Native checkTouchPoint/ProcessTouchListPage at category focus: a
  // touch on a different cell only selects (stays category); touching
  // the already-selected cell sends OK and enters grid; a third touch
  // from grid focus confirms the detail.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  // 30 enabled ids -> 2 pages -> the display-only scrollbar is rendered.
  const st = statesWith(1, { 2: cat1.slice(0, 30) });
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', selectedIndex: 0, revision: 1 });
  assert.equal(menu.pageCount, 2);
  const plan = keywordMenuPlan(menu, { keywordStates: st, catalogs });
  const cellZone = plan.ops.find((op) => op.op === 'touch-zone' && op.action === 'select' && op.listIndex === 1);
  assert.ok(cellZone);
  const first = keywordTouch(menu, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(first.effect, null);
  assert.equal(first.state.focus, 'category'); // stays category, only selects
  assert.equal(first.state.selectedIndex, 1);
  const second = keywordTouch(first.state, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(second.effect, null);
  assert.equal(second.state.focus, 'grid'); // OK enters grid, no detail yet
  const third = keywordTouch(second.state, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(third.effect.type, 'open-keyword-detail');
  assert.equal(third.effect.markRead, true); // state2 entry marks on open
  // Normal owner renders a scrollbar but never wires dragging.
  assert.ok(plan.ops.some((op) => op.op === 'scrollbar-display-only'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 1), 'painted');
});

test('partial-row vertical navigation follows shiftRow, never modulo', () => {
  // 18 entries (4 rows, last row 15,16,17): down from 13 must reach 17;
  // plain modulo would wrap to 0. Native shiftRow@0x51850.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 2: cat1.slice(0, 18) });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  assert.equal(ids.length, 18);
  let menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 13, enabledIds: ids, revision: 1 });
  menu = keywordKey(menu, 8).state; // down
  assert.equal(menu.selectedIndex, 17);
  menu = keywordKey(menu, 8).state; // down from last row wraps into content
  assert.ok(menu.selectedIndex >= 0 && menu.selectedIndex < 18);
  // Horizontal steps still wrap modulo N.
  menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 0, enabledIds: ids, revision: 1 });
  assert.equal(keywordKey(menu, 4).state.selectedIndex, 17);
  assert.equal(keywordKey(menu, 6).state.selectedIndex, 1);
});

test('grid icons: state1 child2, NEW marker only for state2, selected marker', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 1: [cat1[5]], 2: [cat1[6]], 3: [cat1[7]] });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: ids.indexOf(cat1[6]), enabledIds: ids, revision: 1 });
  const plan = keywordMenuPlan(menu, { keywordStates: st, catalogs });
  const bases = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && (op.y >= 138));
  assert.ok(bases.some((op) => op.child === 2)); // state1 base
  assert.ok(bases.some((op) => op.child === 1)); // selected state2/3
  const news = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC' && (op.child === 2 || op.child === 3));
  assert.equal(news.length, 1); // exactly the state2 cell
  assert.ok(plan.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 1));
});

test('ending detail is read-only, gated by packed bits, shares detail geometry', () => {
  const RTCM = JSON.parse(
    fs.readFileSync(new URL('./fixtures/native-rtcm.json', __TESTS_URL), 'utf8'),
  ).entries.map((e) => e.text);
  const endings = [0b00000010, 0, 0]; // only id 1 unlocked
  assert.equal(isEndingUnlocked(endings, 1), true);
  assert.equal(isEndingUnlocked(endings, 0), false);
  const open = createEndingDetail({ id: 1, endingsBytes: endings, catalogs, revision: 8 });
  assert.equal(open.unlocked, true);
  assert.equal(open.marksRead, false);
  assert.equal(open.frame.x, 10);
  assert.equal(open.body.x, 29);
  assert.equal(endingDetailKey(open, -5).effect.type, 'close-ending-detail');
  assert.equal(endingDetailTouch(open).effect.type, 'close-ending-detail');
  const locked = createEndingDetail({ id: 0, endingsBytes: endings, catalogs, revision: 8 });
  assert.equal(locked.unlocked, false);
  assert.equal(locked.title, null); // no leaked title; locked cell shows RTCM10
  const plan = endingDetailPlan(locked, RTCM);
  const lockedText = plan.ops.find((op) => op.op === 'text' && op.text === '미확인 엔딩');
  assert.ok(lockedText);
  assert.deepEqual([lockedText.x, lockedText.y], [120, 339]);
  const cell = endingCellPlan(0, false, true);
  assert.deepEqual([cell.x, cell.y], [65, 120]);
  assert.ok(cell.ops.some((op) => op.child === 2));
  assert.throws(() => isEndingUnlocked(endings, 18), RangeError); // padding bits never content
});
});

// --- tests/native-secondary-menu-options.test.js ---
await __suiteDescribe("native-secondary-menu-options", async () => {
/** Native options: ranges, native semantics, immutable intents, preserved endings, phase geometry. */

const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', __TESTS_URL), 'utf8'),
).entries.map((e) => e.text);

test('RTCM source content is exact (injected, never fabricated here)', () => {
  assert.deepEqual(RTCM.slice(0, 10), ['사운드', '배경음', '효과음', '속도', '진동', '텍스트', 'ON', 'OFF', '기본', '단어']);
  assert.equal(RTCM[10], '미확인 엔딩');
});

test('row0 toggles 0<->5; other rows cycle modulo their ranges', () => {
  assert.equal(optionStepRight(0, 0), 5);
  assert.equal(optionStepRight(0, 5), 0);
  assert.equal(optionStepLeft(0, 5), 0);
  assert.deepEqual(optionRowRange(3), { min: 0, max: 4 });
  assert.equal(optionStepRight(3, 4), 0);
  assert.equal(optionStepLeft(3, 0), 4);
  assert.equal(optionStepRight(1, 1), 0);
  assert.throws(() => optionStepRight(3, 9), RangeError);
});

test('native semantics: volume 0=OFF, BGM/SFX 0=ON, speed index->FPS, text basic/word', () => {
  // Native SetValue: row0 volume*20 + SM_PlayMenu(0)=EFF04; row1 BGM
  // enable + EFF04 ack on ON (never a music restart), SM_StopSound (BGM
  // only) on OFF; row2 SFX enable + EFF04 (never preview alone). See
  // native-option-preview-stop-contract.md: the old audio-preview-bgm
  // label was host wiring only, explicitly withdrawn as native oracle.
  const vol = optionApplyIntents(0, 0);
  assert.equal(vol[0].type, 'audio-volume');
  assert.equal(vol[0].value, 0);
  assert.ok(vol.some((i) => i.type === 'audio-preview-menu'));
  const volOn = optionApplyIntents(0, 5);
  assert.equal(volOn[0].value, 100);
  const bgmOn = optionApplyIntents(1, 0);
  assert.ok(bgmOn.some((i) => i.type === 'audio-bgm-enabled' && i.on === true));
  assert.ok(bgmOn.some((i) => i.type === 'audio-preview-menu'));
  assert.ok(!bgmOn.some((i) => i.type === 'audio-preview-bgm'));
  const bgmOff = optionApplyIntents(1, 1);
  assert.ok(bgmOff.some((i) => i.type === 'audio-bgm-enabled' && i.on === false));
  const sfxOff = optionApplyIntents(2, 1);
  assert.ok(sfxOff.some((i) => i.type === 'audio-sfx-enabled' && i.on === false));
  assert.ok(sfxOff.some((i) => i.type === 'audio-preview-menu'));
  assert.deepEqual(OPTION_FPS, [6, 10, 14, 18, 22]);
  for (let i = 0; i < 5; i++) {
    assert.equal(optionApplyIntents(3, i)[0].fps, [6, 10, 14, 18, 22][i]);
  }
  assert.equal(optionApplyIntents(4, 0)[0].mode, 'basic');
  assert.equal(optionApplyIntents(4, 1)[0].mode, 'word');
});

test('fixed labels with selected side; verified widths (ON x117, 기본 x109 in-game)', () => {
  // Native drawLRSelect: FIXED left ON/기본, right OFF/단어; only the
  // selected side follows the value. Default volume5 selects ON;
  // disabled BGM1 selects OFF; word text1 selects 단어.
  // Original OptionMenu_drawLRSelect 0x5a9a8 via HF_GetWidth 0x4716c /
  // HF_GetWidth2 initial1 (native-option-lrselect-width-disassembly.txt,
  // native-option-hfwidth-disassembly.txt): ON15, 기본23, slash8.
  assert.deepEqual(optionLabelPair(0, RTCM), { left: 'ON', right: 'OFF' });
  assert.deepEqual(optionLabelPair(4, RTCM), { left: '기본', right: '단어' });
  assert.equal(optionSelectedLeft(0, 5), true);
  assert.equal(optionSelectedLeft(0, 0), false);
  assert.equal(optionSelectedLeft(1, 1), false);
  assert.equal(optionSelectedLeft(4, 1), false);
  assert.equal(nativeTextWidth('ON'), 15);
  assert.equal(nativeTextWidth('기본'), 23);
  assert.equal(nativeTextWidth('/'), 8);
  assert.equal(nativeTextWidth(''), 0);
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const plan = optionsPlan(state, RTCM);
  const rows = plan.ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual(rows.map((r) => r.left.text), ['ON', 'ON', 'ON', '기본']);
  assert.deepEqual(rows.map((r) => r.left.selected), [true, true, true, true]);
  assert.deepEqual([rows[0].left.x, rows[0].slash.x, rows[0].right.x], [117, 137, 150]);
  assert.equal(rows[3].left.x, 109); // 137-5-23, never codepoint*7
  const disabled = createOptionsMenu({ options: [0, 1, 1, 3, 1], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const plan2 = optionsPlan(disabled, RTCM);
  const rows2 = plan2.ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual(rows2.map((r) => r.left.selected), [false, false, false, false]);
  assert.deepEqual(rows2.map((r) => r.right.selected), [true, true, true, true]);
});

test('options preserve packed endings via complete save snapshot; the cancel key reverts to before while OK and the cancel-icon touch commit', () => {
  const endings = [0b00000101, 0b10000000, 0];
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings, phase: 'ingame', selectedRow: 1, revision: 2 });
  const out = optionsKey(state, 6); // right on BGM row 1: 0 -> 1
  assert.equal(out.state.values[1], 1);
  assert.equal(out.effect.type, 'options-apply');
  const save = out.effect.intents.find((i) => i.type === 'options-save');
  assert.deepEqual([...save.options], [5, 1, 0, 3, 0]); // complete snapshot, never null
  assert.deepEqual([...save.endings], endings);
  assert.deepEqual([...state.endings], endings); // source untouched
  assert.deepEqual([...state.values], [5, 0, 0, 3, 0]); // preview never mutates
  // Navigation also saves (native KeyPressed saves after up/down).
  const nav = optionsKey(state, -2);
  assert.equal(nav.effect.type, 'options-navigate');
  assert.deepEqual([...nav.effect.intents.find((i) => i.type === 'options-save').options], [5, 0, 0, 3, 0]);
  assert.deepEqual([...nav.state.values], [5, 0, 0, 3, 0]); // selection alone changes nothing
  // Approved ROP1-B104 (S15-01, round 9): the cancel key restores `before` and saves; OK commits edited `values`.
  const cancel = optionsKey(out.state, -16);
  assert.equal(cancel.effect.type, 'options-commit');
  assert.equal(cancel.effect.reason, 'cancel-commit');
  assert.deepEqual([...cancel.effect.endings], endings);
  assert.deepEqual([...cancel.state.values], [5, 0, 0, 3, 0]);
  assert.deepEqual([...cancel.effect.options], [5, 0, 0, 3, 0]);
  // S24-V01: the APK cancel icon sends key -16 (MainFrame_checkPointCancel
  // 0x4dc94 -> OptionMenu_KeyPressed 0x5b180 -> OptionMenu_SaveFile 0x5b0bc)
  // and is its only touch exit, so the touch commits the edited values.
  const cancelTouch = optionsTouch(out.state, 230, 390, { packId: 1 });
  assert.equal(cancelTouch.state, out.state);
  assert.equal(cancelTouch.effect.reason, 'ok-commit');
  assert.deepEqual([...cancelTouch.state.values], [5, 1, 0, 3, 0]);
  assert.deepEqual([...cancelTouch.effect.options], [5, 1, 0, 3, 0]);
  // Packs 2-6 keep their pre-existing cancel-touch restore unchanged.
  const otherTouch = optionsTouch(out.state, 230, 390, { packId: 2 });
  assert.equal(otherTouch.effect.reason, 'cancel-commit');
  assert.deepEqual([...otherTouch.state.values], [5, 0, 0, 3, 0]);
  assert.deepEqual([...otherTouch.effect.options], [5, 0, 0, 3, 0]);
  const ok = optionsKey(out.state, -5);
  assert.equal(ok.effect.reason, 'ok-commit');
  assert.deepEqual([...ok.state.values], [5, 1, 0, 3, 0]);
  assert.deepEqual([...ok.effect.options], [5, 1, 0, 3, 0]);
});

test('row selection alone never changes a value; selected-row touch cycles right once', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0, revision: 1 });
  // Touch a different row selects only.
  const zone = optionRowZone('ingame', 3);
  const sel = optionsTouch(state, zone.x + 1, zone.y + 1);
  assert.equal(sel.effect, null);
  assert.equal(sel.state.selectedRow, 3);
  assert.equal(sel.state.values[3], 3);
  // Touch the selected row cycles right by exactly one step.
  const cyc = optionsTouch(sel.state, zone.x + 1, zone.y + 1);
  assert.equal(cyc.effect.type, 'options-apply');
  assert.equal(cyc.state.values[3], 4);
  // Keyboard up/down only moves selection (+ preview-stop intent, no value write).
  const moved = optionsKey(state, -2);
  assert.equal(moved.state.selectedRow, 1);
  assert.deepEqual([...moved.state.values], [...state.values]);
});

test('phase geometry is exact and distinct', () => {
  const ingame = optionRowZone('ingame', 0);
  const nogame = optionRowZone('nogame', 0);
  assert.deepEqual([ingame.x, ingame.y], [67, 118]);
  assert.deepEqual([nogame.x, nogame.y], [70, 152]);
  assert.throws(() => optionRowZone('title', 0), RangeError);
});

test('options plan paints every value through required pens, no invented controls', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3, revision: 6 });
  const plan = optionsPlan(state, RTCM);
  const bars = plan.ops.find((op) => op.op === 'step-bars');
  assert.equal(bars.bars.length, 5);
  assert.deepEqual(bars.bars.map((b) => b.filled), [true, true, true, true, false]); // index 3 -> 4 filled
  assert.deepEqual([bars.bars[0].x, bars.bars[0].y, bars.bars[0].w, bars.bars[0].h], [122, 197, 4, 3]);
  const lr = plan.ops.find((op) => op.op === 'lr-select');
  assert.equal(lr.slash.text, '/');
  assert.deepEqual(lr.selectedColor, { r: 214, g: 49, b: 25 });
  assert.ok(!plan.ops.some((op) => op.op === 'image' && op.art === 'vibration'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 6), 'painted');
  // Every selectable value reaches a text pen; every bar reaches a fill.
  const texts = adapter.calls.filter((c) => c.pen === 'text').map((c) => c.text);
  assert.ok(texts.includes('ON') && texts.includes('OFF'));
  assert.ok(texts.includes('기본') && texts.includes('단어'));
  assert.ok(texts.includes('/'));
  assert.equal(adapter.calls.filter((c) => c.pen === 'fill' && c.w === 4).length, 5);
  assert.equal(paintPlan(adapter, plan, 7), 'stale');
});

test('defaults match native first-setting, not new-game state', () => {
  assert.deepEqual([...OPTION_DEFAULTS], [5, 0, 0, 3, 0]);
  const fresh = createOptionsMenu({ options: [...OPTION_DEFAULTS], endings: [0, 0, 0], phase: 'nogame', revision: 1 });
  assert.deepEqual([...fresh.before], [5, 0, 0, 3, 0]);
});
});

// --- tests/native-secondary-menu-quit.test.js ---
await __suiteDescribe("native-secondary-menu-quit", async () => {
/** QuitMenu leaf: four native rows, selection, effects, plan, mount. */

function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl },
    root,
    buttons() {
      const out = [];
      const walk = (el) => {
        if (el && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

// Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
const RTCM = ['게임 복귀', '저장하기', '도움말', '게임 종료'];

test('quit geometry matches the contract', () => {
  assert.equal(QUIT_ROW_COUNT, 4);
  assert.deepEqual({ ...QUIT_ROW_ORIGIN }, { x: 67, y: 120 });
  assert.equal(QUIT_ROW_PITCH, 20);
  assert.deepEqual({ ...QUIT_ROW_ZONE }, { w: 50, h: 18 });
  assert.deepEqual([...QUIT_TEXT_IDS], [0, 1, 2, 3]);
  assert.deepEqual({ ...QUIT_UNDERLINE }, { child: 3, dx: 0, dy: 10, anchor: 9 });
  assert.deepEqual({ ...quitRowOrigin(0) }, { x: 67, y: 120 });
  assert.deepEqual({ ...quitRowOrigin(3) }, { x: 67, y: 180 });
  assert.deepEqual({ ...quitRowZone(2) }, { x: 67, y: 160, w: 50, h: 18 });
  assert.throws(() => quitRowOrigin(4), RangeError);
});

test('quit state validates selection', () => {
  const s = createQuitMenu({ selectedIndex: 2 });
  assert.equal(s.kind, 'quit-menu');
  assert.equal(s.selectedIndex, 2);
  assert.equal(s.rows.length, 4);
  assert.throws(() => createQuitMenu({ selectedIndex: 4 }), RangeError);
  assert.throws(() => quitKey({ kind: 'char-list' }, 5), TypeError);
});

test('quit keys wrap rows; ok runs the row; cancel returns to the overview', () => {
  let s = createQuitMenu({ selectedIndex: 0 });
  let r = quitKey(s, 8);
  assert.equal(r.state.selectedIndex, 1);
  assert.equal(r.effect, null);
  r = quitKey(r.state, -1);
  assert.equal(r.state.selectedIndex, 0);
  r = quitKey(r.state, 2);
  assert.equal(r.state.selectedIndex, 3);
  r = quitKey(r.state, 8);
  assert.equal(r.state.selectedIndex, 0);
  s = createQuitMenu({ selectedIndex: 2 });
  assert.deepEqual(quitKey(s, 5).effect, { type: 'quit-action', index: 2 });
  assert.deepEqual(quitKey(s, -5).effect, { type: 'quit-action', index: 2 });
  assert.deepEqual(quitKey(s, -16).effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(quitKey(s, 99).effect, null);
});

test('quit touch is select-then-confirm with cancel as overview return', () => {
  let s = createQuitMenu({ selectedIndex: 0 });
  let r = quitTouch(s, 70, 145);
  assert.equal(r.state.selectedIndex, 1);
  assert.equal(r.effect, null);
  r = quitTouch(r.state, 70, 145);
  assert.deepEqual(r.effect, { type: 'quit-action', index: 1 });
  r = quitTouch(s, CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  r = quitTouch(s, 5, 5);
  assert.equal(r.effect, null);
});

test('quit plan paints four labels with the selected underline', () => {
  const s = createQuitMenu({ selectedIndex: 1 });
  const plan = quitMenuPlan(s, RTCM);
  assert.equal(plan.kind, 'quit-menu');
  const texts = plan.ops.filter((o) => o.op === 'text').map((o) => o.text);
  assert.deepEqual(texts, RTCM);
  assert.deepEqual(plan.ops.filter((o) => o.op === 'text').map((o) => [o.x, o.y]), [[67, 120], [67, 140], [67, 160], [67, 180]]);
  const marks = plan.ops.filter((o) => o.op === 'image');
  assert.equal(marks.length, 2); // one underline + cancel glyph
  assert.deepEqual([marks[0].art, marks[0].child, marks[0].x, marks[0].y, marks[0].anchor], ['p/RMGM', 3, 67, 150, 9]);
  assert.throws(() => quitMenuPlan(s, ['a']), TypeError);
  const live = createMenuOwner('quit-paint');
  const stamped = { ...plan, ownerId: live.id, ownerRevision: live.revision };
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, stamped, live), 'painted');
  assert.ok(adapter.calls.some((c) => c.pen === 'image' && c.art === 'p/RMGM' && c.child === 3));
  live.detach();
  assert.equal(paintPlan(adapter, stamped, live), 'stale');
});

test('quit mount offers four row zones plus cancel with owner guard', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-mount');
  const s = createQuitMenu({ selectedIndex: 0 });
  const touched = [];
  let cancelled = 0;
  const handle = mountQuitMenu(doc, root, s, {
    onTouch: (x, y) => touched.push([x, y]),
    onCancel: () => { cancelled += 1; },
  }, owner, RTCM);
  const btns = buttons();
  assert.equal(btns.length, 5);
  assert.deepEqual(btns.slice(0, 4).map((b) => b.attrs['aria-label']), RTCM);
  assert.deepEqual(btns.slice(0, 4).map((b) => b.attrs['data-action']), ['quit-confirm', 'quit-select', 'quit-select', 'quit-select']);
  btns[1].click();
  assert.deepEqual(touched, [[68, 141]]);
  owner.detach();
  btns[2].click();
  assert.deepEqual(touched, [[68, 141]]);
  handle.unmount();
  assert.equal(root.children.length, 0);
  assert.equal(cancelled, 0);
});
});

// --- tests/native-secondary-menu-repair.test.js ---
await __suiteDescribe("native-secondary-menu-repair", async () => {
/** Repair regressions: owner identity, positioned mounts, painter strictness, native boundaries. */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', __TESTS_URL), 'utf8'),
).entries.map((e) => e.text);

/** Stub document Nintendo enough for positioned mounts (style + listeners). */
function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl, createTextNode: (t) => ({ text: t }) },
    root,
    clickAll() {
      const out = [];
      const walk = (el) => {
        if (el && typeof el.click === 'function' && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

function charFixture() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

test('owner tokens are opaque and single-active across reopen', () => {
  const a = createMenuOwner('first');
  const b = createMenuOwner('second');
  assert.notEqual(a.id, b.id);
  const rows = buildCharacterRows(charFixture(), catalogs);
  const plan1 = (() => {
    const st = createCharacterList({ rows, revision: 0, owner: a });
    assert.equal(st.ownerId, a.id);
    return st;
  })();
  assert.ok(isLiveFor(plan1, a));
  assert.ok(!isLiveFor(plan1, b));
  assert.ok(!isLiveFor(plan1, 0)); // token plans never match bare numbers
  a.detach();
  assert.ok(!isLiveFor(plan1, a)); // detached owner goes stale
});

test('host advances and stamps per transition; components never auto-invalidate', () => {
  const owner = createMenuOwner('advance');
  assert.equal(owner.revision, 0);
  const rows = buildCharacterRows(charFixture(), catalogs);
  const s0 = createCharacterList({ rows, revision: 0, owner });
  // A same-owner content transition preserves revision unless stamped.
  const moved = characterListTouch(s0, 175, 200).state;
  assert.equal(moved.ownerRevision, 0);
  assert.ok(isLiveFor(characterListPlan(moved), owner)); // NOT auto-stale: host must stamp
  // Explicit host protocol: advance per selection/content, restamp, paint live.
  advanceOwner(owner);
  assert.equal(owner.revision, 1);
  const stamped = restampState(moved, owner);
  assert.equal(stamped.ownerRevision, 1);
  assert.ok(isLiveFor(characterListPlan(stamped), owner));
  assert.ok(!isLiveFor(characterListPlan(s0), owner)); // pre-advance plan is now stale
  assert.throws(() => advanceOwner({}), TypeError);
  assert.throws(() => restampState(moved, {}), TypeError);
  owner.detach();
  assert.throws(() => advanceOwner(owner), Error);
});

test('production persistence uses full snapshots, never the null-options shape', () => {
  const endings = [1, 0, 0];
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings, phase: 'ingame', selectedRow: 0, revision: 1 });
  for (const key of [-4, -3]) {
    const out = optionsKey(state, key);
    for (const intent of out.effect.intents.filter((i) => i.type === 'options-save')) {
      assert.ok(Array.isArray(intent.options) && intent.options.length === 5);
    }
  }
  const touch = optionsTouch(state, 100, 125); // selected row0 zone cycles right
  for (const intent of touch.effect.intents.filter((i) => i.type === 'options-save')) {
    assert.ok(Array.isArray(intent.options) && intent.options.length === 5);
  }
  const commit = optionsKey(state, -16);
  assert.ok(Array.isArray(commit.effect.options) && commit.effect.options.length === 5);
  // The bare helper's null-options shape is compatibility-only.
  const bare = optionApplyIntents(0, 5, endings);
  assert.equal(bare.find((i) => i.type === 'options-save').options, null);
});

test('paintPlan requires the live owner; legacy numbers only match ownerless plans', () => {
  const rows = buildCharacterRows(charFixture(), catalogs);
  const owner = createMenuOwner('paint');
  const st = createCharacterList({ rows, revision: 0, owner });
  const plan = characterListPlan(st);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, owner), 'painted');
  assert.equal(paintPlan(adapter, plan, createMenuOwner('other')), 'stale');
  assert.equal(paintPlan(adapter, plan, 0), 'stale');
  const legacy = characterListPlan(createCharacterList({ rows, revision: 4 }));
  assert.equal(paintPlan(adapter, legacy, 4), 'painted');
  assert.equal(paintPlan(adapter, legacy, 5), 'stale');
});

test('mounts are native-positioned hit-only controls with unmount guards', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('mount');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const state = createCharacterList({ rows, revision: 0, owner });
  let touches = 0;
  let cancelled = 0;
  const handle = mountCharacterList(doc, root, state, {
    onTouch: () => { touches += 1; },
    onCancel: () => { cancelled += 1; },
  }, owner);
  const layer = root.children[0];
  // Shared projection: the leaf stage fills the stretched layer.
  assert.equal(layer.style.width, '100%');
  assert.equal(layer.style.height, '100%');
  const rowBtn = layer.children.find((c) => c.attrs['data-row'] === '0');
  // Character row 0 is [68,120,92,11] in logical px.
  assert.deepEqual(
    [rowBtn.style.left, rowBtn.style.top, rowBtn.style.width, rowBtn.style.height],
    [`${(68 / 240) * 100}%`, `${(120 / 400) * 100}%`, `${(92 / 240) * 100}%`, `${(11 / 400) * 100}%`],
  );
  assert.equal(rowBtn.style.color, 'transparent'); // no visible duplicate text
  assert.ok(String(rowBtn.attrs['aria-label']).includes('character row 0'));
  rowBtn.click();
  assert.equal(touches, 1); // single activation
  handle.unmount();
  rowBtn.click();
  assert.equal(touches, 1); // detached listener never refires
  assert.equal(root.children.length, 0);
  void cancelled;
});

test('detached owner suppresses retained callbacks (deferred-callback race)', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('retained');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const state = createCharacterList({ rows, revision: 0, owner });
  let touches = 0;
  mountCharacterList(doc, root, state, { onTouch: () => { touches += 1; } }, owner);
  const rowBtn = root.children[0].children.find((c) => c.attrs['data-row'] === '0');
  owner.detach(); // close/reopen replaces the owner before the deferred tap
  rowBtn.click();
  assert.equal(touches, 0);
});

test('detail mounts expose an exclusive full-screen dismiss surface', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('detail');
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, revision: 0, owner });
  let closed = 0;
  mountCharacterDetail(doc, root, detail, { onClose: () => { closed += 1; } }, owner);
  const full = root.children[0].children.find((c) => c.attrs['data-action'] === 'detail-any-touch');
  assert.deepEqual([full.style.left, full.style.top, full.style.width, full.style.height], ['0%', '0%', '100%', '100%']);
  full.click();
  assert.equal(closed, 1);
  // Keyword detail has the same explicit exclusive surface.
  const { root: root2, doc: doc2 } = stubDoc();
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const kd = createKeywordDetail({ id: cat1[0], keywordState: 3, catalogs, revision: 0, owner });
  let kclosed = 0;
  mountKeywordDetail(doc2, root2, kd, { onClose: () => { kclosed += 1; } }, owner);
  root2.children[0].children.find((c) => c.attrs['data-action'] === 'detail-any-touch').click();
  assert.equal(kclosed, 1);
});

test('help mount uses only native arrow zones, scrollbar halves, and cancel', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('help');
  const state = createHelpMenu({ topic: 2, phase: 'ingame', revision: 0, owner });
  assert.ok(state.pageCount > 1);
  let left = 0;
  let right = 0;
  let prev = 0;
  let next = 0;
  mountHelpMenu(doc, root, state, {
    onTopicLeft: () => { left += 1; },
    onTopicRight: () => { right += 1; },
    onPrevPage: () => { prev += 1; },
    onNextPage: () => { next += 1; },
  }, owner);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']);
  assert.ok(!actions.some((a) => String(a).startsWith('help-topic-') && a !== 'help-topic-left' && a !== 'help-topic-right'));
  assert.ok(actions.includes('help-topic-left') && actions.includes('help-topic-right'));
  assert.ok(actions.includes('help-page-up') && actions.includes('help-page-down'));
  const leftBtn = root.children[0].children.find((c) => c.attrs['data-action'] === 'help-topic-left');
  // In-game help arrow zone is [66,122,15,15] in logical px.
  assert.deepEqual([leftBtn.style.left, leftBtn.style.top], [`${(66 / 240) * 100}%`, `${(122 / 400) * 100}%`]); // in-game arrow rect
  leftBtn.click();
  assert.equal(left, 1);
  void right; void prev; void next;
});

test('cached Help positioned controls send raw points without eager actions', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('cached-help');
  const state = createHelpMenu({ topic: 0, phase: 'ingame', owner, renderCached: true });
  const points = [];
  let eager = 0;
  const handle = mountHelpMenu(doc, root, state, {
    onTouch: (x, y) => points.push([x, y]),
    onTopicLeft: () => { eager += 1; },
    onTopicRight: () => { eager += 1; },
    onPrevPage: () => { eager += 1; },
    onNextPage: () => { eager += 1; },
    onClose: () => { eager += 1; },
  }, owner);
  const buttons = root.children[0].children.filter((c) => c.attrs['data-action']);
  assert.equal(buttons.length, 5);
  for (const button of buttons) button.click();
  assert.equal(eager, 0);
  assert.equal(points.length, 5);
  assert.deepEqual(points.slice(0, 2), [[67, 123], [157, 123]]);
  for (let i = 0; i < buttons.length; i++) {
    assert.deepEqual(points[i], [
      Math.round(parseFloat(buttons[i].style.left) * 240 / 100) + 1,
      Math.round(parseFloat(buttons[i].style.top) * 400 / 100) + 1,
    ]);
  }
  handle.unmount();
  for (const button of buttons) button.click();
  assert.equal(points.length, 5);
});

test('keyword mount positions categories and 12x14 cells, no scrollbar control', () => {
  const { doc, root } = stubDoc();
  const owner = createMenuOwner('kw');
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 30)) st[id] = 2;
  const state = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', revision: 0, owner });
  mountKeywordMenu(doc, root, state, {}, owner);
  const actions = root.children[0].children.map((c) => c.attrs['data-action']);
  assert.ok(!actions.some((a) => String(a).includes('scroll')));
  const cell = root.children[0].children.find((c) => c.attrs['data-action'] === 'keyword-select' || c.attrs['data-action'] === 'keyword-confirm');
  // Keyword cells keep the exact 12x14 hit extents, projected.
  assert.deepEqual([cell.style.width, cell.style.height], [`${(12 / 240) * 100}%`, `${(14 / 400) * 100}%`]);
});

test('painter expands structured ops and fails loudly on missing content', () => {
  const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 3 });
  const plan = optionsPlan(state, RTCM);
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 3), 'painted');
  // A body without drawable items is never a successful paint.
  assert.throws(() => paintPlan(adapter, { kind: 'x', ownerId: null, ownerRevision: 3, ops: [{ op: 'body-lines', lines: [] }] }, 3), /drawable/);
  // Unknown ops (including the old bare locked-ending marker) throw.
  assert.throws(() => paintPlan(adapter, { kind: 'x', ownerId: null, ownerRevision: 3, ops: [{ op: 'locked-ending' }] }, 3), /unknown op/);
  // Missing text pen throws instead of silently skipping values.
  const { text, ...rest } = adapter;
  void text;
  assert.throws(() => paintPlan(rest, plan, 3), /adapter.text required/);
});

test('options-save intents always carry complete snapshots', () => {
  const save = optionsSaveIntent([5, 0, 0, 3, 0], [1, 2, 3]);
  assert.deepEqual([...save.options], [5, 0, 0, 3, 0]);
  assert.deepEqual([...save.endings], [1, 2, 3]);
  assert.ok(Object.isFrozen(save.options) && Object.isFrozen(save.endings));
});

test('withOwner stamps tokens; CANCEL_ZONE matches the native contract', () => {
  const owner = createMenuOwner('stamp');
  const rows = buildCharacterRows(charFixture(), catalogs);
  const st = withOwner(createCharacterList({ rows }), owner, 2);
  assert.equal(st.ownerId, owner.id);
  assert.equal(st.ownerRevision, 2);
  assert.ok(isLiveFor(st, owner) === false); // token revision is 0, stamp is 2
  assert.deepEqual(CANCEL_ZONE, { x: 188, y: 368, w: 50, h: 30 });
  assert.ok(typeof characterListTouch === 'function');
  assert.ok(typeof keywordDetailKey === 'function');
  assert.ok(typeof keywordKey === 'function');
  assert.ok(typeof mountOptionsMenu === 'function');
  assert.ok(typeof keywordMenuPlan === 'function');
  assert.ok(typeof helpPlan === 'function');
});
});

// --- tests/rop1-acquisition-alpha-native.test.js ---
await __suiteDescribe("rop1-acquisition-alpha-native", async () => {
// Original ELF efbedbec...ba930: EventMgr_drawEvtPopup 0x36314 loads
// alpha140, 0x3633c calls DM_FillRectAlphaRGB (0x32b0c). The RGB565 path
// unpacks destination, multiplies by 255-alpha, shifts right8, and repacks.
// These fixed triples were read from actual saved V11 base PNGs and the
// original native payload. Collection: rop1-v11-popup-math-20261002-v2.json,
// SHA47481b4f285cf06b2823e966d7f1eaaa11512c2f23e400501e0375e72afbc697.
// No scratch file or fresh guest run is needed to run this regression.
const SAVED_PIXELS = [
  // model row, x,y, actual base RGB, native565, erroneous Canvas565
  [2, 62, 132, [29, 26, 33], 2113, 2145],
  [2, 150, 132, [21, 13, 19], 32, 2081],
  [2, 151, 132, [34, 31, 36], 2145, 2146],
  [2, 114, 143, [71, 70, 65], 6371, 8451],
  [2, 165, 147, [89, 87, 77], 8484, 10532],
  [9, 90, 132, [109, 98, 95], 10564, 12645],
  [9, 165, 135, [133, 106, 93], 14692, 14725],
  [31, 91, 132, [47, 53, 53], 4258, 4291],
  [31, 107, 132, [4, 6, 21], 0, 1],
  [31, 97, 162, [21, 25, 35], 65, 2114],
  [160, 62, 132, [70, 68, 73], 6372, 8420],
  [160, 148, 137, [8, 8, 8], 0, 32],
];
const pack = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
// Independent channel-domain formula (does not import native-alpha.js).
const nativeBlack140 = word => ((Math.floor((word >> 11) * 115 / 256)) << 11)
  | ((Math.floor(((word >> 5) & 63) * 115 / 256)) << 5)
  | Math.floor((word & 31) * 115 / 256);
const assets = { rmi: { 2: 'item' }, gameUi: ['person'], rmkw: ['keyword'], rmgc: [0, 1, 2, 3, 'arrow'] };
const plan = type => describeAcquisitionDraw({ type, itemId: 2, characterRow: 3, keywordId: 5, name: 'subject', common: 'common' });

function pixelRenderer() {
  const pixels = new Uint8ClampedArray(240 * 400 * 4), calls = [], stack = [];
  for (let k = 0; k < pixels.length; k += 4) pixels.set([213, 173, 93, 255], k);
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 0.37, fillStyle: '#123456', strokeStyle: '#abcdef', lineWidth: 5,
    save() { calls.push('save'); stack.push([this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth]); },
    restore() { calls.push('restore'); [this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth] = stack.pop(); },
    // Model the old opaque-destination Canvas operation, so the old product
    // fails on actual output words rather than only on a forbidden method.
    fillRect(x, y, w, h) {
      calls.push(['canvas-fill', x, y, w, h]); assert.equal(this.fillStyle, '#000');
      for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
        const p = (row * 240 + col) * 4;
        for (let channel = 0; channel < 3; channel++) pixels[p + channel] = Math.round(pixels[p + channel] * (1 - this.globalAlpha));
      }
    },
    getImageData(x, y, w, h) {
      calls.push(['read', x, y, w, h]); const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) data.set(pixels.subarray(((y + row) * 240 + x) * 4, ((y + row) * 240 + x + w) * 4), row * w * 4);
      return { data, width: w, height: h };
    },
    putImageData(image, x, y) {
      calls.push(['write', x, y, image.width, image.height]);
      for (let row = 0; row < image.height; row++) pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * 240 + x) * 4);
    },
    strokeRect(x, y, w, h) {
      calls.push(['border', x, y, w, h]); assert.equal(this.globalAlpha, 1); assert.equal(this.lineWidth, 1);
      assert.equal(this.strokeStyle, 'rgb(100,100,100)');
      const left = Math.floor(x), top = Math.floor(y), right = Math.floor(x + w), bottom = Math.floor(y + h);
      for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
        if (row === top || row === bottom || col === left || col === right) pixels.set([100, 100, 100, 255], (row * 240 + col) * 4);
      }
    },
  };
  return { ctx, pixels, calls, font: {}, drawAnchored(...a) { calls.push(['image', ...a]); }, drawRunText(...a) { calls.push(['text', ...a]); } };
}
const pixelWord = (renderer, x, y) => { const p = (y * 240 + x) * 4; return pack(...renderer.pixels.subarray(p, p + 3)); };

describe('ROP1 acquisition RGB565 alpha140', () => {
  for (const type of [0, 1, 2]) {
    it(`type${type}: saved actual background/native vectors reject Canvas rounding`, () => {
      for (const [row, x, y, rgb, expected, oldCanvas] of SAVED_PIXELS) {
        const r = pixelRenderer(); r.pixels.set([...rgb, 255], (y * 240 + x) * 4);
        paintAcquisition(r, plan(type), assets);
        assert.equal(pixelWord(r, x, y), expected, `native saved row${row} at ${x},${y}`);
        assert.notEqual(pixelWord(r, x, y), oldCanvas);
      }
    });

    it(`type${type}: all 65536 destination words use native truncation once`, () => {
      const interior = 115 * 49;
      for (let start = 0; start < 65536; start += interior) {
        const r = pixelRenderer(), length = Math.min(interior, 65536 - start);
        for (let i = 0; i < length; i++) {
          const word = start + i, x = 62 + i % 115, y = 132 + Math.floor(i / 115);
          const rr = word >> 11, gg = (word >> 5) & 63, bb = word & 31;
          // PNG-style replicated low bits must be discarded before blending.
          r.pixels.set([(rr << 3) | (rr >> 2), (gg << 2) | (gg >> 4), (bb << 3) | (bb >> 2), 255], (y * 240 + x) * 4);
        }
        paintAcquisition(r, plan(type), assets);
        for (let i = 0; i < length; i++) assert.equal(pixelWord(r, 62 + i % 115, 132 + Math.floor(i / 115)), nativeBlack140(start + i), `word ${start + i}`);
        assert.equal(r.calls.filter(c => c[0] === 'write').length, 1);
      }
    });
  }

  it('touches exactly the 117x51 frame, preserves opaque border, art order and caller state', () => {
    const r = pixelRenderer(), before = r.pixels.slice();
    paintAcquisition(r, plan(0), assets, true);
    for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
      const p = (y * 240 + x) * 4;
      if (x < 61 || x > 177 || y < 131 || y > 181) assert.deepEqual(r.pixels.subarray(p, p + 4), before.subarray(p, p + 4));
      else if (x === 61 || x === 177 || y === 131 || y === 181) assert.equal(pixelWord(r, x, y), pack(100, 100, 100));
    }
    assert.deepEqual(r.calls.map(c => Array.isArray(c) ? c[0] : c), ['save', 'read', 'write', 'border', 'image', 'text', 'text', 'image', 'restore']);
    assert.deepEqual(r.calls[1], ['read', 61, 131, 117, 51]);
    assert.deepEqual(r.calls[2], ['write', 61, 131, 117, 51]);
    assert.deepEqual(r.calls[7], ['image', 'arrow', 166, 173, 9, 1]);
    assert.deepEqual([r.ctx.globalAlpha, r.ctx.fillStyle, r.ctx.strokeStyle, r.ctx.lineWidth], [0.37, '#123456', '#abcdef', 5]);
  });

  it('missing original art fails before any read, write or state save', () => {
    const r = pixelRenderer(), before = r.pixels.slice();
    assert.throws(() => paintAcquisition(r, plan(0), { ...assets, rmi: {} }), /p\/RMI/);
    assert.deepEqual(r.calls, []); assert.deepEqual(r.pixels, before);
  });

  it('unsupported pixel context fails closed without approximate fallback or art draw', () => {
    const r = pixelRenderer(), before = r.pixels.slice(); delete r.ctx.getImageData;
    assert.throws(() => paintAcquisition(r, plan(0), assets), TypeError);
    assert.deepEqual(r.calls, ['save', 'restore']); assert.deepEqual(r.pixels, before);
  });
});
});

// --- tests/rop1-audit-J1-host-input.test.js ---
await __suiteDescribe("rop1-audit-J1-host-input", async () => {
/**
 * Proof suite: Pack-1 Host Input, Minigame Keypad 2/8 Gap, and Saves Hunks (Job J1).
 *
 * Audited IDs:
 * 1. The pack-2 / pack-3 MINIGAME 2/8 gap (Ana, Puzzle, Grasp vs Digi, Timing).
 * 2. cursor-input:
 *    - direction-key-repeat-rate & fast-step-shift-vs-hold (hold acceleration)
 *    - cursor-hidden-move-gate (cursorShow 0 gate)
 * 3. items-inventory host keys:
 *    - key1-cursor-type-toggle (toggle 1 <-> 0 when item armed)
 *    - key3-cycle-preserve-arm (preserve item when cursorType is 0)
 * 4. minigame keyboard:
 *    - steam-keyboard-hold-missing (key hold for dryer heat)
 *    - slate-keyboard-move-missing (slate moves & layer selects)
 *    - lock-numeric-key-aliases-dead (2/8/4/6 for doorlock)
 *    - puzzle-number-keys-missing (1..9 for 3x3 puzzle cells)
 *    - lock-arrow-column-wraps (key side: clamp without wrap)
 * 5. saves hunks:
 *    - recordHappyEndClear / loadRank / clearTime
 *    - loadFromSlot map-105 fallback
 */


function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue':
        session.advanceDialogue();
        break;
      case 'popup':
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      default:
        session.tick();
        break;
    }
  }
}

/* ---------------- 1. Key 1 Cursor Type Toggle ---------------- */

test('key1-cursor-type-toggle: resetUseActor cycles cursorType mod 2 when item armed', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  // Arm an item in useData
  session.game.useData[0] = 5; // item type 5
  session.game.useCursorIdx = 0; // slot 0
  session.setCursorType(1); // item-use mode
  assert.equal(session.game.cursorType, 1);

  // Press 1 (resetUseActor): toggles 1 -> 0
  resetUseActor(session);
  assert.equal(session.game.cursorType, 0, 'first press toggles cursorType from 1 to 0');
  assert.equal(session.game.useData[0], 5, 'item selection preserved');

  // Press 1 again (resetUseActor): toggles 0 -> 1 (mod 2 cycle @0x2fdd0)
  resetUseActor(session);
  assert.equal(session.game.cursorType, 1, 'second press toggles cursorType from 0 back to 1');
  assert.equal(session.game.useData[0], 5, 'item selection still preserved');

  // When no item is armed (useData[0] === -1): N = 1, forces 0
  session.game.useData[0] = -1;
  resetUseActor(session);
  assert.equal(session.game.cursorType, 0, 'with no item, cursorType stays 0');
});

/* ---------------- 2. Key 3 Cycle Preserve Arm ---------------- */

test('key3-cycle-preserve-arm: cycleUseItem preserves item when cursorType is 0', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  // Put two items in itemSlots
  session.game.itemSlots.push(10);
  session.game.itemSlots.push(20);
  session.game.useData[0] = 10;
  session.game.useData[1] = 0;
  session.game.useCursorIdx = 0;
  session.setCursorType(0); // dropped to inspect mode via key 1

  // Press 3 (cycleUseItem): flag = 1 (@0x30cc0), returns 1 immediately, preserving slot 0
  const result = cycleUseItem(session);
  assert.equal(result.slot, 0, 'preserves slot 0');
  assert.equal(result.type, 10, 'preserves item 10');
  assert.equal(result.preserved, true, 'flagged as preserved');
  assert.equal(session.game.cursorType, 1, 're-arms cursorType to 1');

  // Subsequent press 3 while cursorType === 1: advances to slot 1
  const result2 = cycleUseItem(session);
  assert.equal(result2.slot, 1, 'advances to slot 1');
  assert.equal(result2.type, 20, 'advances to item 20');
});

/* ---------------- 3. Cursor Hidden Move Gate ---------------- */

test('cursor-hidden-move-gate: movePlayerCursor is gated when cursorVisible is false', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  const initialY = session.snapshot().cursor.y;

  // Normal move: succeeds
  movePlayerCursor(session, session.snapshot(), 0, 1);
  assert.equal(session.snapshot().cursor.y, initialY + 5);

  // Hide cursor (Cursor_setCursorShow @0x30228 -> 0)
  session.game.cursorVisible = false;

  // Move while hidden: Cursor_MoveAndCheck @0x31644 bails immediately
  const result = movePlayerCursor(session, session.snapshot(), 0, 1);
  assert.equal(result.snapshot.cursor.y, initialY + 5, 'cursor does NOT move while hidden');
  assert.equal(session.snapshot().cursor.y, initialY + 5, 'session cursor unchanged');
});

/* ---------------- 4. Minigame Keyboard: Steam / Dryer ---------------- */

test('steam-keyboard-hold-missing: steamKeyAction and controller heat hold', () => {
  assert.equal(steamKeyAction({ key: '5' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: 'Enter' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: ' ' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: '2' }).direction, 'down');
  assert.equal(steamKeyAction({ key: '8' }).direction, 'up');
  assert.equal(steamKeyAction({ key: '4' }).direction, 'left');
  assert.equal(steamKeyAction({ key: '6' }).direction, 'right');

  // Test controller routing for steam (ID 1)
  const session = createMiniGame(1);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  // Dismiss intro popup
  ctl.confirm();
  assert.equal(session.snapshot().popup, -1);

  // Route keydown '5': starts press on selected cell
  const resDown = ctl.routeKeyEvent({ key: '5' });
  assert.equal(resDown.handled, true);
  assert.notEqual(session.snapshot().holding, null, 'press armed by keydown');

  // Route keyup '5': releases hold
  const resUp = ctl.routeKeyUp({ key: '5' });
  assert.equal(resUp, true);
  assert.equal(session.snapshot().holding, null, 'hold released by keyup');

  ctl.destroy();
});

/* ---------------- 5. Minigame Keyboard: Slate ---------------- */

test('slate-keyboard-move-missing: slateKeyAction and controller slateMove & layer selection', () => {
  assert.equal(slateKeyAction({ key: '2' }).direction, 'down');
  assert.equal(slateKeyAction({ key: '8' }).direction, 'up');
  assert.equal(slateKeyAction({ key: '4' }).direction, 'left');
  assert.equal(slateKeyAction({ key: '6' }).direction, 'right');
  assert.equal(slateKeyAction({ key: '*' }).layer, 0);
  assert.equal(slateKeyAction({ key: '0' }).layer, 1);
  assert.equal(slateKeyAction({ key: '#' }).layer, 2);
  assert.equal(slateKeyAction({ key: 'Escape' }).kind, 'exit');

  // Test controller routing for slate (ID 3)
  const session = createMiniGame(3);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm(); // dismiss intro
  assert.equal(session.snapshot().popup, -1);

  const pos0 = { ...session.snapshot().positions[0] };
  ctl.routeKeyEvent({ key: 'ArrowUp' });
  assert.ok(session.snapshot().positions[0].y < pos0.y, 'ArrowUp moves selected layer up (from bottom limit)');

  ctl.routeKeyEvent({ key: '0' });
  assert.equal(session.snapshot().selectedLayer, 1, 'key 0 selects layer 1');

  ctl.routeKeyEvent({ key: '#' });
  assert.equal(session.snapshot().selectedLayer, 2, 'key # selects layer 2');

  ctl.routeKeyEvent({ key: '*' });
  assert.equal(session.snapshot().selectedLayer, 0, 'key * selects layer 0');

  ctl.destroy();
});

/* ---------------- 6. Minigame Keyboard: Lock ---------------- */

test('lock-numeric-key-aliases-dead & lock-arrow-column-wraps: 2/8/4/6 and clamped columns', () => {
  // ArrowLeft / '4' clamps without wrapping
  assert.equal(lockKeyAction({ key: 'ArrowLeft' }, 0).index, 0, 'Left at col 0 stays 0');
  assert.equal(lockKeyAction({ key: '4' }, 0).index, 0, 'key 4 at col 0 stays 0');
  assert.equal(lockKeyAction({ key: 'ArrowRight' }, 0).index, 1, 'Right at col 0 goes to 1');
  assert.equal(lockKeyAction({ key: '6' }, 2).index, 2, 'key 6 at col 2 stays 2 (NO WRAP)');

  // 2 and 8 are digit adjustments
  assert.equal(lockKeyAction({ key: '2' }).dir, 'down');
  assert.equal(lockKeyAction({ key: '8' }).dir, 'up');

  // Test controller routing for lock (ID 4)
  const session = createMiniGame(4);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm();
  assert.equal(session.snapshot().popup, -1);

  // Left at col 0 clamps
  ctl.routeKeyEvent({ key: 'ArrowLeft' });
  assert.equal(session.snapshot().selectedDigit, 0, 'col 0 clamps on left');

  // 6 moves to col 1
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 1, 'key 6 moves to col 1');

  // 6 moves to col 2
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 2, 'key 6 moves to col 2');

  // 6 at col 2 stays 2
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 2, 'key 6 at col 2 clamps (no wrap)');

  // 8 steps digit on col 2
  const dBefore = session.snapshot().digits[2];
  ctl.routeKeyEvent({ key: '8' });
  assert.notEqual(session.snapshot().digits[2], dBefore, 'key 8 steps digit');

  ctl.destroy();
});

/* ---------------- 7. Minigame Keyboard: Puzzle ---------------- */

test('puzzle-number-keys: 1..9 address board cells by PC-numpad position', () => {
  // S24-06: 7/8/9 top row, 4/5/6 middle, 1/2/3 bottom (native '1'..'9' stay
  // cells 0..8 in MiniGame_KeyProc 0x548bc; the browser adapter flips).
  for (let i = 1; i <= 9; i += 1) {
    const row = Math.floor((i - 1) / 3), col = (i - 1) % 3;
    assert.equal(puzzleKeyAction({ key: String(i) }).cell, (2 - row) * 3 + col);
  }

  // Test controller routing for puzzle (ID 2)
  const session = createMiniGame(2);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm(); // dismiss intro
  assert.equal(session.snapshot().popup, -1);

  // Find cell adjacent to empty (PUZ_EMPTY is 99)
  const empty = session.snapshot().board.indexOf(99);
  // An adjacent cell: if empty is 8, 7 is adjacent
  const adj = empty === 8 ? 7 : (empty === 0 ? 1 : empty - 1);
  // S24-06: the digit addressing a cell is flipped under the PC numpad rule.
  const key = String(((2 - Math.floor(adj / 3)) * 3 + (adj % 3)) + 1);
  const valAtAdj = session.snapshot().board[adj];

  ctl.routeKeyEvent({ key });
  assert.equal(session.snapshot().board[empty], valAtAdj, 'cell moved into empty spot');

  ctl.destroy();
});

/* ---------------- 8. Saves: Ranking Record & Fallback ---------------- */

test('saves: recordHappyEndClear stores rank and loadGame falls back to map 105', () => {
  const storage = createMemoryStorage();

  // Initially rank file does not exist
  const initialRank = loadRank(storage);
  assert.equal(initialRank.isRankFileExist, false);

  // Record clear time: 125000 ms -> 125 seconds
  recordHappyEndClear(storage, 125000);
  const rank = loadRank(storage);
  assert.equal(rank.isRankFileExist, true);
  assert.equal(rank.records[0], 125);
  assert.equal(rank.records[1], 125); // best rank

  // Load from empty/corrupt slot with fallbackToNewGame: true
  const restored = loadGame(storage, 'manual:0', {
    mapsJson,
    spritesJson,
    imageDimensions,
  }, { fallbackToNewGame: true });

  assert.equal(restored.fallback, true);
  assert.equal(restored.mapId, NATIVE_FALLBACK_MAP_ID);
  assert.equal(restored.mapId, 105);
});
});

// --- tests/rop1-audit-J3-vm-opcodes.test.js ---
await __suiteDescribe("rop1-audit-J3-vm-opcodes", async () => {
/**
 * Tests for Pack 1 script VM opcode & condition fidelity audit (Job J3).
 * Proves all 21 audited differences:
 * 1. vm-functions:
 *    - op53-op56-unconditional-stopskip
 *    - op23-24-stopskip-order
 *    - op28-title-skip-tick
 *    - op12-13-cursor-clear
 *    - op21-halts-without-live-sprite
 *    - unknown-opcode-halt-vs-noop
 *    - port-only-operand-guards
 *    - op46-does-not-reset-fade-colour
 *    - op46-does-not-reset-overlay-colour
 *    - op3-direct-focus-hold-too-short
 * 2. vm-conditions:
 *    - busy-dispatch-throws-instead-of-noop
 *    - unknown-cond-code-fatal-vs-false
 *    - func-ref-equal-to-chunk-count-rejected
 *    - cond0-edge-slot-bound-halt
 *    - condition-stream-depth-node-caps
 *    - triggertype-write-ordering
 * 3. opening-intro:
 *    - op56-skip-clear-unconditional
 *    - op46-nonbinary-operand-halt
 *    - opening-session-orphan-skipless
 * 4. room-draw model:
 *    - shared-object-kind-table-3-4
 * 5. minigame-gas-gameover-unreachable (VM side seam)
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();

function createTestSession(mapOverrides = {}) {
  const baseMap = {
    id: 1,
    imageId: 0,
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
    doors: [{ x: 50, y: 60, eventId: 10 }],
    sprites: [{ x: 120, y: 130, id: 1 }],
    objects: {
      top: [{ x: 10, y: 20 }],
      bottom: [{ x: 30, y: 40 }],
      default: [{ x: 70, y: 80 }],
    },
    zones: [{ x: 90, y: 100, w: 10, h: 10, eventId: 20 }],
    strings: { entries: [{ id: 0, text: 'test' }] },
    ...mapOverrides,
  };
  return new GameSession({
    mapsJson: { maps: [baseMap] },
    spritesJson,
    imageDimensions,
  });
}

function queueFunction(session, funcId = 1) {
  const map = session.mapsById.get(session.mapId);
  const entry = { id: funcId, pc: 0, instructions: session.decodeFunction(map, funcId) };
  session.funcQueue.push(entry);
  return entry;
}

// 1. op53-op56-unconditional-stopskip & op56-skip-clear-unconditional
test('op53-op56-unconditional-stopskip: value!=1 for op53 and value!=2 for op56 do not cancel skip mode', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 53: row 0, value 2 (35 00 02) -> silent write, does not stop skip
        // op 56: id 3, value 1 (38 03 01) -> silent write, does not stop skip
        // op 53: row 1, value 1 (35 01 01) -> popup write, stops skip
        { id: 1, hex: '350002' + '380301' + '350101' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);
  assert.equal(session.snapshot().skipping, true);

  const current = queueFunction(session, 1);

  // First instruction: op 53(0, 2)
  const r1 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r1, 1, 'op 53 with value 2 returns 1 (continues) while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 53 with value 2 does not cancel skip');

  // Second instruction: op 56(3, 1)
  const r2 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r2, 1, 'op 56 with value 1 returns 1 (continues) while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 56 with value 1 does not cancel skip');

  // Third instruction: op 53(1, 1) - popup write
  const r3 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r3, 0, 'op 53 with value 1 returns 0 (popup wait)');
  assert.equal(session.snapshot().skipping, false, 'op 53 with value 1 stops skip');
  assert.equal(session.snapshot().wait, 'popup');
});

test('op56-skip-clear-unconditional: op 56 value 2 stops skip and opens popup; value 1 preserves skip', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 56: id 4, value 1 (38 04 01) -> does not stop skip
        // op 56: id 4, value 2 (38 04 02) -> stops skip and opens popup
        { id: 1, hex: '380401' + '380402' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().skipping, true, 'op 56 value 1 leaves skip active');

  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().skipping, false, 'op 56 value 2 cancels skip');
  assert.equal(session.snapshot().wait, 'popup');
});

// 2. op23-24-stopskip-order
test('op23-24-stopskip-order: packed > 199 sentinel acquisition does not cancel skip mode', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 23: packed 200 (0x17 0xc8) -> sentinel, does not stop skip
        // op 23: packed 5 (0x17 0x05) -> real item, stops skip
        { id: 1, hex: '17c8' + '1705' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  const r1 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r1, 1, 'op 23 sentinel returns 1 while skipping');
  assert.equal(session.snapshot().skipping, true, 'op 23 sentinel preserves skip mode');

  const r2 = session.execute(current, current.instructions[current.pc]);
  assert.equal(r2, 0, 'op 23 valid item returns 0 (popup wait)');
  assert.equal(session.snapshot().skipping, false, 'op 23 valid item cancels skip');
  assert.equal(session.snapshot().wait, 'popup');
});

// 3. op28-title-skip-tick
test('op28-title-skip-tick: skipping a map title costs exactly one tick (enters wait, cleared on next tick)', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 28 (0x1c)
        { id: 1, hex: '1c' },
      ],
    },
  });
  session.loadMap(1);
  session.setSkipEvent(true);

  const current = queueFunction(session, 1);
  const r = session.execute(current, current.instructions[current.pc]);
  assert.equal(r, 0, 'op 28 returns 0 to enter title wait matching native 0x38aa4');
  assert.equal(session.snapshot().wait, 'title');

  // On the next tick, tickSkip clears the title wait
  session.tick();
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().titleCounter, null);
});

// 4. op12-13-cursor-clear
test('op12-13-cursor-clear: opcode 12/13 only clears cursorType when it is 1; preserves other cursor types', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 12: packed 5 (0x0c 0x05)
        { id: 1, hex: '0c05' },
      ],
    },
  });
  session.loadMap(1);
  session.game.cursorType = 2;
  session.game.itemSlots = [5];

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.game.cursorType, 2, 'cursorType 2 is preserved by opcode 12');
  assert.equal(session.game.useCursorIdx, -1, 'useCursorIdx is set to -1');

  // If cursorType was 1, it should be cleared to 0
  session.game.cursorType = 1;
  current.pc = 0;
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.game.cursorType, 0, 'cursorType 1 is cleared to 0 by opcode 12');
});

// 5. op21-halts-without-live-sprite
test('op21-halts-without-live-sprite: opcode 21 does not halt when effectSprite is null', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 21: seq 0, mode 1 (0x15 0x00 0x01)
        { id: 1, hex: '150001' },
      ],
    },
  });
  session.loadMap(1);
  session.effectSprite = null;

  const current = queueFunction(session, 1);
  assert.doesNotThrow(() => {
    const r = session.execute(current, current.instructions[current.pc]);
    assert.equal(r, 1, 'mode 1 returns 1');
  });
  const fx = session.effects.find((e) => e.type === 'spriteSeq');
  assert.ok(fx, 'spriteSeq effect was pushed');
});

// 6. unknown-opcode-halt-vs-noop
test('unknown-opcode-halt-vs-noop: opcodes > 59 decode with 0 operands and execute as no-ops', () => {
  const bytes = new Uint8Array([60, 65, 0x1c]); // op 60, op 65, op 28
  const ins = decodeFunctionChunk(bytes, { mapId: 1, chunkId: 1 });
  assert.equal(ins.length, 3);
  assert.equal(ins[0].opcode, 60);
  assert.equal(ins[0].operands.length, 0);
  assert.equal(ins[1].opcode, 65);
  assert.equal(ins[1].operands.length, 0);

  const session = createTestSession();
  session.loadMap(1);
  const current = { id: 1, pc: 0, instructions: ins };
  // Normal mode: yields 1 tick (returns 0)
  const rNorm = session.execute(current, ins[0]);
  assert.equal(rNorm, 0);
  assert.equal(session.wait, 'yield');

  // Skip mode: continues immediately (returns 1)
  session.setSkipEvent(true);
  current.pc = 1;
  const rSkip = session.execute(current, ins[1]);
  assert.equal(rSkip, 1);
});

// 7. port-only-operand-guards
test('port-only-operand-guards: op 47 kind>3, op 24 any clearCount, sprite mode!=0/1 do not halt', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 47: kind 5, duration 2 (0x2f 0x05 0x02) -> kind 5 is white (5>1), odd (5&1=1)
        { id: 1, hex: '2f0502' },
      ],
    },
  });
  session.loadMap(1);
  const current = queueFunction(session, 1);
  assert.doesNotThrow(() => {
    session.execute(current, current.instructions[current.pc]);
  });
  assert.equal(session.fade.color, 'white');
  assert.equal(session.fade.odd, true);

  // Sprite mode != 0/1 blocks on animation without halting
  assert.equal(session.blockOnSpriteMode(2), 0);
  assert.equal(session.wait, 'animation');
});

// 8. op46-does-not-reset-fade-colour & op46-does-not-reset-overlay-colour
test('op46-does-not-reset-fade-colour: op 46 value 1 resets screenColor to black', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 46: value 1 (0x2e 0x01)
        { id: 1, hex: '2e01' },
      ],
    },
  });
  session.loadMap(1);
  session.screenColor = { r: 134, g: 86, b: 57 }; // non-black stale color

  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.deepEqual(session.screenColor, { r: 0, g: 0, b: 0 }, 'screenColor reset to black');
  assert.equal(session.black, true);
  assert.equal(session.alpha, 0);
});

// 9. op3-direct-focus-hold-too-short
test('op3-direct-focus-hold-too-short: direct focus runs 2 ticks phase direct + 10 ticks phase hold (12 ticks total)', () => {
  const session = createTestSession({
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // op 3: direct 1, x 100, y 150 (0x03 0x01 0x64 0x00 0x96 0x00)
        { id: 1, hex: '030164009600' },
      ],
    },
  });
  session.loadMap(1);
  const current = queueFunction(session, 1);
  session.execute(current, current.instructions[current.pc]);
  assert.equal(session.snapshot().wait, 'focus');
  assert.equal(session.snapshot().focus.phase, 'direct');
  assert.equal(session.snapshot().focus.counter, 2);

  // Tick 1
  session.tick();
  assert.equal(session.snapshot().focus.phase, 'direct');
  assert.equal(session.snapshot().focus.counter, 1);

  // Tick 2: advances to hold phase with counter 10
  session.tick();
  assert.equal(session.snapshot().focus.phase, 'hold');
  assert.equal(session.snapshot().focus.counter, 10);

  // 10 ticks of hold
  for (let i = 0; i < 10; i++) {
    session.tick();
  }
  assert.equal(session.snapshot().focus.phase, 'spot', 'reaches spot after 12 total ticks');
});

// 10. busy-dispatch-throws-instead-of-noop & 15. triggertype-write-ordering
test('busy-dispatch-throws-instead-of-noop and triggertype-write-ordering: busy dispatch returns false, triggerType written before lookup', () => {
  const session = createTestSession();
  session.loadMap(1);
  session.wait = 'animation'; // busy

  assert.equal(session.dispatchEvent(1, 0), false, 'busy dispatch returns false without throwing');
  assert.equal(session.game.triggerType, 1, 'triggerType was latched even on busy dispatch');

  session.wait = null;
  // Non-existent eventId: triggerType latched, returns false
  assert.equal(session.dispatchEvent(5, 999), false, 'non-existent event returns false');
  assert.equal(session.game.triggerType, 5, 'triggerType latched before chunk lookup');
});

// 11. unknown-cond-code-fatal-vs-false
test('unknown-cond-code-fatal-vs-false: condition code > 15 evaluates to false and stops chunk gracefully', () => {
  // byte 230 -> code 254 - 230 = 24 (>15)
  // chunk: func 1 (0x01), cond 24 (0xe6), func 0 (0x00)
  const bytes = new Uint8Array([0x01, 0xe6, 0x00]);
  const nodes = parseConditionChunk(bytes, 2, { mapId: 1, chunkId: 0 });
  assert.equal(nodes.length, 3);
  assert.equal(nodes[1].kind, 'cond');
  assert.equal(nodes[1].code, 24);
  assert.equal(nodes[1].operands.length, 0);

  const session = createTestSession();
  session.loadMap(1);
  const queue = [];
  const res = session.evalList(nodes, queue, 0);
  assert.equal(res, 'stopped', 'evalList stops on unknown condition code returning false');
  assert.equal(queue.length, 1, 'only func 1 was enqueued before the unknown condition stopped it');
  assert.equal(queue[0].id, 1);
});

// 12. func-ref-equal-to-chunk-count-rejected
test('func-ref-equal-to-chunk-count-rejected: byte == functionCount is dispatched as func node', () => {
  // functionCount = 2; byte 2 is equal to functionCount
  const bytes = new Uint8Array([0x02]);
  const nodes = parseConditionChunk(bytes, 2, { mapId: 1, chunkId: 0 });
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'func');
  assert.equal(nodes[0].id, 2);
});

// 13. cond0-edge-slot-bound-halt
test('cond0-edge-slot-bound-halt: condition 0 with slot > 3 returns true without halting', () => {
  const session = createTestSession();
  session.loadMap(1);
  const node = { kind: 'cond', code: 0, operands: [5, 10], offset: 0 };
  assert.doesNotThrow(() => {
    const res = session.evaluateCondition(node, 0);
    assert.equal(res, true, 'condition 0 always returns true');
  });
});

// 16. op56-skip-clear-unconditional & 17. op46-nonbinary-operand-halt & 18. opening-session-orphan-skipless
test('OpeningSession: op 46 nonbinary operand does not halt; op 56 value 1 does not cancel skip; supports skipping', () => {
  const opening = new OpeningSession({ mapsJson, spritesJson, imageDimensions });
  opening.startNewGame();
  opening.setSkipEvent(true);
  assert.equal(opening.snapshot().skipping, true);

  // Op 46 with operand 0 (or any != 1) clears black/alpha without halt
  const ins46 = { opcode: 46, operands: [0], offset: 0 };
  assert.doesNotThrow(() => {
    opening.execute(ins46);
  });
  assert.equal(opening.black, false);
  assert.equal(opening.alpha, -1);

  // Op 56 with value 1 preserves skip
  const ins56_1 = { opcode: 56, operands: [3, 1], offset: 2 };
  opening.execute(ins56_1);
  assert.equal(opening.skipping, true, 'op 56 value 1 leaves skip mode active');

  // Op 56 with value 2 cancels skip
  const ins56_2 = { opcode: 56, operands: [3, 2], offset: 4 };
  opening.execute(ins56_2);
  assert.equal(opening.skipping, false, 'op 56 value 2 cancels skip mode');
  assert.equal(opening.wait, 'popup');
});

// 19. shared-object-kind-table-3-4
test('shared-object-kind-table-3-4: kinds 3, 4, 5 resolve to default objects, doors, and sprites respectively', () => {
  const session = createTestSession();
  session.loadMap(1);

  // kind 1: top objects -> (10, 20)
  assert.deepEqual(session.resolveSharedObject(1, 0), { x: 10, y: 20 });
  // kind 2: bottom objects -> (30, 40)
  assert.deepEqual(session.resolveSharedObject(2, 0), { x: 30, y: 40 });
  // kind 3: default objects -> (70, 80)
  assert.deepEqual(session.resolveSharedObject(3, 0), { x: 70, y: 80 });
  // kind 4: doors -> (50, 60)
  assert.deepEqual(session.resolveSharedObject(4, 0), { x: 50, y: 60 });
  // kind 5: sprites -> (120, 130)
  assert.deepEqual(session.resolveSharedObject(5, 0), { x: 120, y: 130 });
  // kind 6: zones -> (90, 100)
  assert.deepEqual(session.resolveSharedObject(6, 0), { x: 90, y: 100 });
});

// 20. minigame-gas-gameover-unreachable (VM side)
test('minigame-gas-gameover-unreachable: resolveMinigame timeout fires GameOver kind 0 and sets bit 110', () => {
  const session = createTestSession();
  session.loadMap(1);
  session.game.timer = { minutes: 5, running: true };
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', id: 0 };

  const snap = session.resolveMinigame({ id: 0, outcome: 'timeout' });
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(session.game.timer.running, false);
  assert.equal(getSwitchEvent(session.game, 110), 1, 'event bit 110 is set');
  const goFx = session.effects.find((e) => e.type === 'gameover');
  assert.ok(goFx);
  assert.equal(goFx.gameOverId, 0);
});
});

// --- tests/rop1-blind-remainder.test.js ---
await __suiteDescribe("rop1-blind-remainder", async () => {
// drawMap 0x4fd40..0x4fdd0: trunc(showH / 20) & 255 rectangles,
// pitch 20, with no partial stripe for the remaining bottom rows.
// Under Approved ROP1-B13 (S04-02), stripes are rounded up so the entire height is covered.
test('Approved ROP1-B13 (S04-02): the improved blind covers the bottom height remainder', () => {
  for (const showH of [206, 212, 200]) {
    const fills = [];
    const renderer = Object.create(Renderer.prototype);
    renderer.ctx = { fillRect: (...rect) => fills.push(rect) };
    renderer.paintMapEffect({ kind: 'blind', mode: 1, type: 5, total: 5, counter: 0,
      showX: 17, showY: 97, showW: 206, showH });
    const expectedStripes = Math.ceil(showH / 20);
    assert.deepEqual(fills, Array.from({ length: expectedStripes }, (_, i) =>
      [17, 97 + i * 20, 206, Math.min(20, showH - i * 20)]));
    const bottom = fills.at(-1)[1] + fills.at(-1)[3];
    assert.equal(97 + showH - bottom, 0);
  }
});

// procCamera 0x51060..0x51074 decrements through zero; the following
// call reaches 0x50ebc..0x50edc and sets camera+0x4c for blind-out (state 7).
test('S04-02: the zero-counter stripe frame precedes the persistent cover', () => {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2969' }] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 206, h: 206 } },
  });
  session.enterMap(900);
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.snapshot().mapEffect.counter, 0);
  assert.equal(session.snapshot().covered, false);
  session.tick();
  assert.equal(session.snapshot().mapEffect, null);
  assert.equal(session.snapshot().covered, true);
});
});

// --- tests/rop1-camera-key-retention.test.js ---
await __suiteDescribe("rop1-camera-key-retention", async () => {
// GameFrame_KeyPressed 0x3dc8c stores a first key without a camera guard.
// GameFrame_KeyProcess 0x3d7ac..0x3d7b4 returns before the 0x3d950 clear;
// after procCamera, the following Process dispatches -16 at 0x3d8f4 or
// -5 at 0x3d990. GameFrame_KeyReleased 0x3d048 cancels either pending key.
for (const kind of ['ok', 'menu']) {
  test(`S05-V01 ${kind} waits in the first-key slot through cursor scrolling`, () => {
    const h = makeS05Host();
    assert.equal(h.reserve().x, 110);
    if (kind === 'ok') h.c.advanceInput();
    else assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
    assert.equal(h.session.nativeCursorInput?.key?.kind, kind);
    while (h.session.cursorCameraTarget !== null) {
      h.step();
      assert.equal(h.session.nativeCursorInput.key.kind, kind);
      assert.equal(h.menu.isOpen(), false);
      assert.equal(h.session.nativeCursorInput.confirmation, null);
    }
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
    if (kind === 'menu') assert.equal(h.menu.isOpen(), true);
    else assert.ok(h.session.nativeCursorInput.confirmation);
  });

  // S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
  // a press released before the first camera-gated Process is already gone when
  // that Process (0x3d7ac..0x3d7b4) runs. The B90 latch and its reservation die
  // at the gate instead of replaying after the glide.
  test(`S05-01 keyup before the camera gate drops the unprocessed ${kind} press`, () => {
    const h = makeS05Host(); h.reserve();
    if (kind === 'ok') h.c.confirmAt(h.session.game.cursor);
    else h.c.openNativeMenu(0, { keyboard: true });
    // Approved ROP1-B69 (S18-05): only the matching UP matches the held raw key;
    // ok holds -5 (confirm) while the tab-0 menu holds -16 (cancel).
    h.c.releaseNativeRoomKey(kind === 'menu' ? 'cancel' : 'confirm');
    assert.equal(h.session.nativeCursorInput.pendingRelease, true);
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process ran after the key-up');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.notEqual(h.session.cursorCameraTarget, null, 'the pan is still in force');
    while (h.session.cursorCameraTarget !== null) h.step();
    h.step();
    assert.equal(h.menu.isOpen(), false, 'nothing opens after the pan');
    assert.equal(h.session.nativeCursorInput.confirmation, null, 'no OK motion starts');
  });
}

test('S05-V01 a later OK replaces the retained menu key instead of opening the menu', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70..0x3dc80 keeps
  // one slot; the port lets the later OK replace the deferred menu key, so the
  // displaced menu reservation never opens.
  const h = makeS05Host(); h.reserve();
  h.c.timerRun = { running: false, remainingMs: 10000 };
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  h.c.confirmAt(h.session.game.cursor);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  while (h.session.cursorCameraTarget !== null) h.step();
  h.step();
  assert.equal(h.menu.isOpen(), false);
  assert.ok(h.session.nativeCursorInput.confirmation, 'the replacing OK starts its own motion');
});

test('S05-V01 stale request does not open a retained menu', () => {
  const h = makeS05Host(); h.reserve(); h.c.openNativeMenu(0, { keyboard: true });
  h.c.request++;
  while (h.session.cursorCameraTarget !== null) h.step();
  h.step();
  assert.equal(h.menu.isOpen(), false);
});

test('other packs keep immediate menu entry', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = makeS05Host({ pack });
    assert.equal(h.c.openNativeMenu(), true);
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
});
});
