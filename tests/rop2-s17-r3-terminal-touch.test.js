/** S17 round 3 — retired terminal input ownership (touch).
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - EventMgr_freeStaff @0x3b844 clears staff-active at the END of the
 *    threshold drawStaff (0x3ba64) but leaves the EventMgr element installed
 *    (EventMgr_OnMsgEvent @0x39b9c owns the callbacks for the whole event).
 *  - GameFrame_freeGameOver @0x43710 writes GO-active=0xff at 0x43734 in the
 *    state-4 black draw. Only ids 3..9 take the rewind arm @0x43764..0x43788:
 *    LoadFrame_setLoadWhat @0x5b598 -> LoadFrame_SetElementFunc @0x5b53c
 *    installs MainFrame_Null for PointPress (0x5b568-0x5b578). Every other
 *    id keeps EventMgr.
 *  - EventMgr_Render @0x3fcb8..0x3fcc4 tests MainFrame_isTouchState @0x5bf60
 *    and calls EventMgr_checkTouchPoint @0x39b04 on the next callback. In the
 *    lower-right softkey zone MainFrame_checkPointSoftKey @0x5bb2c calls
 *    0x5bb80: EventMgr_KeyPressed(0x23), the same '#' arm that stores
 *    skip=1 at 0x3d398. Elsewhere it posts OK (-5 @0x39b74).
 *  - EventMgr_setTouchPoint is MainFrame_setTouchPoint @0x5be18: a press is
 *    only stored; the next EventMgr_Render consumes it, so the tap taken
 *    after the final terminal paint must not advance the VM by itself.
 *
 * Port: the real host route (routeRoP2LogicalTap), the real EventMgr frame
 * head (rop2EventTouchFrameHead -> rop2EventTouchFrame -> rop2MovieSkipArm)
 * and the real credits/gameover adapters, extracted from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2CreditsAdapter } from '../src/ui/rop2/host/credits.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { layoutRoP2Text } from '../src/render/rop2/text.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { buildHostHarness } from './helpers/rop2-host-test-harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));

function makeCtx2d() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
}

const noopFont = { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 };

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifestJson.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifestJson.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const gameoverAssets = {
  banks: { GOV: [{ width: 122, height: 162 }] },
  sprites: { GA_OV: parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV') },
  spriteImages: {
    GA_OV: childSizes('i/IMG_GA_OV').map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })),
  },
  font: noopFont,
};

/** The shipped credits trigger: SCR_M_120 function1 = op53(1) op26 op10(40)
 *  op41(37,1) op70(12) op24. op26 parks the session on the staff roll; the
 *  following op10(40) is the delay the retired SKIP tap must cut. */
function shippedCreditsSession() {
  const scene = mapsJson.scenes.find((s) => s.id === 120);
  assert.ok(scene, 'scene 120 exists');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 120;
  session.map = scene;
  session.funcQueue.push({ id: 1, pc: 0, instructions: session.decodeFunction(scene, 1) });
  session.pump();
  assert.equal(session.wait, 'credits');
  const next = session.funcQueue[0].instructions[session.funcQueue[0].pc];
  assert.equal(next.opcode, 10, 'the next command is op10');
  assert.equal(next.operands[0], 40, 'the following script delay is 40 frames');
  return session;
}

function syntheticGameoverSession(id) {
  const instructions = [
    { opcode: 15, operands: Uint8Array.from([id]), offset: 0 },
    { opcode: 24, operands: new Uint8Array(), offset: 2 },
  ];
  const session = new RoP2GameSession({
    maps: [{
      id: 0,
      imageId: 0,
      functions: { count: 1, chunks: [{ id: 0, instructions }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'gameover');
  assert.equal(session.pendingRequest.id, id);
  return session;
}

function makeHost({ session, credits = null, gameover = null }) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const latch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content: contentJson,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    collSaveBusy: false,
    collSavePopup: null,
    frameSampleAt: 0,
    advanceRoomTick: () => false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    tickGameFrameSitu: () => {},
  };
  const rop2Host = {
    title: { tick() {}, hideNotify() {}, showNotify() {}, networkHide() {}, status: () => ({ mounted: false }) },
    select: { tick() {}, handlePointer: () => null },
    acquisition: { tick() {}, handlePointer: () => null },
    gameover: gameover ?? {
      status: () => ({ mounted: false, inputRetired: false }),
      stepFrame() {}, paint() {}, handlePointer: () => null, handleKey: () => null,
    },
    credits: credits ?? {
      status: () => ({ mounted: false, inputRetired: false }),
      stepFrame() {}, paint() {}, handlePointer: () => null, handleKey: () => null,
    },
    audio: { noteGesture() {}, handle() {}, suspend() {}, resume() {} },
    saves: { flushCollectionSave: () => true },
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness();
  const host = factory(
    rop2, canvas, latch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  return { host, latch, canvas, rop2, rop2Host };
}

function makeCredits(session) {
  const adapter = createRoP2CreditsAdapter({
    ctx: makeCtx2d(),
    gameTickMs: 50,
    content: () => contentJson,
    assets: () => ({ font: noopFont }),
    session: {
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
      creditsFinished: () => session.resolveCredits(),
    },
  });
  assert.equal(adapter.mount(), true);
  return adapter;
}

function driveCreditsToRetired(adapter) {
  let slices = 0;
  while (adapter.status().inputRetired !== true && slices < 800) {
    adapter.stepFrame(50);
    adapter.paint();
    slices += 1;
  }
  assert.equal(adapter.status().inputRetired, true);
  assert.equal(adapter.status().frame, 681);
}

function makeGameover(session, id) {
  const adapter = createRoP2GameOverAdapter({
    ctx: makeCtx2d(),
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => contentJson,
    assets: () => gameoverAssets,
    session: {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? id : null),
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
      gameoverResolve: () => session.resolveGameOver(),
      gameoverFinish: () => {},
    },
  });
  assert.equal(adapter.mount({ endingId: id }), true);
  for (let i = 1; i <= 59; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(adapter.dismiss(), true);
  adapter.stepFrame(50, 0);
  assert.equal(adapter.status().inputRetired, false, 'state 4 owns input until its black draw runs');
  adapter.paint();
  assert.equal(adapter.status().inputRetired, true, 'freeGameOver ran at the end of the state-4 black draw');
  return adapter;
}

test('S17-R3-02 a retired credits SKIP tap parks in the EventMgr latch and cuts the following delay', async () => {
  const session = shippedCreditsSession();
  const credits = makeCredits(session);
  driveCreditsToRetired(credits);
  const { host, latch, canvas } = makeHost({ session, credits });
  const pcAtTap = session.funcQueue[0].pc;

  await host.routeRoP2LogicalTap(220, 390);
  assert.deepEqual(latch.touch, { x: 220, y: 390 },
    'MainFrame_setTouchPoint @0x5be18 stores the finishing-frame point');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:credits:touch-pending');
  assert.equal(session.wait, 'credits', 'the tap never advances the VM at press time');
  assert.equal(session.skipping, false, 'the skip arm belongs to the next scheduled EventMgr callback');
  assert.equal(session.funcQueue[0].pc, pcAtTap, 'the op10(40) delay word is untouched at press time');

  // Next scheduled callback: EventMgr_Render @0x3fcb8 consumes the stored
  // point before tickEvent, so MainFrame_checkPointSoftKey @0x5bb80 posts
  // '#' (EventMgr_KeyPressed 0x23) and the delay is cleared in this frame.
  host.rop2EventTouchFrameHead();
  assert.equal(latch.touch, null, 'EventMgr_checkTouchPoint consumed the point');
  assert.equal(session.skipping, true, 'the lower-right softkey zone posts # like the phone key');
  assert.equal(session.wait, 'credits', 'consuming the point still does not step the terminal');

  host.rop2GameSlice();
  assert.equal(session.wait, 'yield', 'the op10(40) delay was cut and the script reached op41\'s yield');
  assert.equal(session.funcQueue[0].pc, 5);
  assert.equal(session.delayTicks, 0);
  assert.equal(session.skipping, false, 'the resumed script cleared skip at its own opcode');
});

test('S17-R3-02 the tap path ends exactly where the keyboard # path ends', async () => {
  const run = async (via) => {
    const session = shippedCreditsSession();
    const credits = makeCredits(session);
    driveCreditsToRetired(credits);
    const { host, latch } = makeHost({ session, credits });
    if (via === 'keyboard') {
      host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
      assert.equal(session.skipping, true, 'the keyboard # stores skip=1 immediately');
    } else {
      await host.routeRoP2LogicalTap(220, 390);
      host.rop2EventTouchFrameHead();
      assert.equal(session.skipping, true, 'the lower-right tap reaches the same EventMgr key arm');
    }
    assert.equal(latch.touch ?? null, null);
    host.rop2GameSlice();
    return {
      wait: session.wait,
      pc: session.funcQueue[0]?.pc ?? null,
      delayTicks: session.delayTicks,
      skipping: session.skipping,
    };
  };
  const keyboard = await run('keyboard');
  const touch = await run('touch');
  assert.deepEqual(touch, keyboard, 'a finishing-frame SKIP tap is indistinguishable from the phone # key');
  assert.deepEqual(touch, { wait: 'yield', pc: 5, delayTicks: 0, skipping: false });
});

test('S17-R3-02 an ordinary gameover black/free frame parks the tap for EventMgr and arms skip', async () => {
  const session = syntheticGameoverSession(11);
  const gameover = makeGameover(session, 11);
  const { host, latch, canvas } = makeHost({ session, gameover });

  await host.routeRoP2LogicalTap(220, 390);
  assert.deepEqual(latch.touch, { x: 220, y: 390 },
    'freeGameOver @0x43710 keeps EventMgr: the point is stored, not handed to the freed adapter');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:gameover:touch-pending');
  assert.equal(session.wait, 'gameover', 'the press does not resolve the terminal');
  assert.equal(session.skipping, false);

  host.rop2EventTouchFrameHead();
  assert.equal(latch.touch, null);
  assert.equal(session.skipping, true, 'EventMgr_KeyPressed(0x23) stores skip=1');
  host.rop2GameSlice();
  assert.equal(session.wait, 'yield', 'the staged teardown resumed the script tail (op24 yields)');
});

test('S17-R3-02 gameover ids 3..9 keep the LoadFrame null point', async () => {
  for (const id of [3, 7, 9]) {
    const session = syntheticGameoverSession(id);
    const gameover = makeGameover(session, id);
    const { host, latch, canvas } = makeHost({ session, gameover });
    await host.routeRoP2LogicalTap(220, 390);
    assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:gameover:null-input',
      `id ${id}: freeGameOver's rewind arm installs MainFrame_Null, so the tap is dropped`);
    assert.equal(latch.touch ?? null, null, `id ${id}: no EventMgr latch`);
    assert.equal(session.skipping, false);
    host.rop2EventTouchFrameHead();
    assert.equal(session.skipping, false, `id ${id}: no # reaches EventMgr`);
  }
});

/** SCR_M_16 function20 byte63 carries op15(3), the shipped rewind ending
 *  that GameFrame_freeGameOver sends through LoadFrame_setLoadWhat(4). */
function shippedEnding3Session() {
  const scene = mapsJson.scenes.find((s) => s.id === 16);
  assert.ok(scene, 'scene 16 exists');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 16;
  session.map = scene;
  const instructions = session.decodeFunction(scene, 20);
  const pc = instructions.findIndex((x) => x.opcode === 15 && x.operands[0] === 3);
  assert.ok(pc >= 0, 'SCR_M_16 function20 contains op15(3)');
  session.funcQueue.push({ id: 20, pc, instructions });
  session.pump();
  assert.equal(session.wait, 'gameover');
  assert.equal(session.pendingRequest.id, 3);
  return session;
}

test('S17-R3-02 gameover ids 3..9 keep the LoadFrame null key for #', () => {
  const cases = [[3, shippedEnding3Session()], [7, syntheticGameoverSession(7)], [9, syntheticGameoverSession(9)]];
  for (const [id, session] of cases) {
    const gameover = makeGameover(session, id);
    const { host } = makeHost({ session, gameover });
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, false,
      `id ${id}: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_NullKey @0x5b888 leaves skip clear`);
    assert.equal(session.wait, 'gameover', `id ${id}: # does not resolve the terminal`);
    host.rop2EventTouchFrameHead();
    assert.equal(session.skipping, false, `id ${id}: no # reaches EventMgr on the next frame head`);
  }
});

test('S17-R3-02 an ordinary retired gameover keeps the EventMgr # arm', () => {
  const session = syntheticGameoverSession(11);
  const gameover = makeGameover(session, 11);
  const { host } = makeHost({ session, gameover });
  host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
  assert.equal(session.skipping, true,
    'freeGameOver ids outside 3..9 keep EventMgr_KeyPressed and store skip=1 at 0x3d398');
});

test('S17-R3-02 a live credits frame still goes to the roll adapter', async () => {
  const session = shippedCreditsSession();
  const credits = makeCredits(session);
  for (let i = 0; i < 20; i += 1) { credits.stepFrame(50); credits.paint(); }
  assert.equal(credits.status().inputRetired, false);
  const { host, latch, canvas } = makeHost({ session, credits });
  await host.routeRoP2LogicalTap(220, 390);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:credits:impulse',
    'before the threshold draw the staff roll owns the tap (keyStaff 0x395e8 impulse)');
  assert.equal(latch.touch ?? null, null, 'the roll adapter never parks the point');
});
