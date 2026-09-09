/** Real opening engine tests over actual map 105/106/0 data (no invented text). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OpeningSession, OpeningHaltError, hexToBytes } from '../src/game/opening.js';
import { decodeFunctionChunk } from '../src/game/script.js';

const mapsUrl = new URL('../public/assets/maps.json', import.meta.url);
const spritesUrl = new URL('../public/assets/sprites.json', import.meta.url);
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
    assert.ok(error instanceof OpeningHaltError);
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
      if (!(error instanceof OpeningHaltError)) throw error;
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
      if (!(error instanceof OpeningHaltError)) throw error;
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
  assert.throws(() => s1.startNewGame(), OpeningHaltError); // rejected, never hangs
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
  assert.throws(() => session.startNewGame(), OpeningHaltError);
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
