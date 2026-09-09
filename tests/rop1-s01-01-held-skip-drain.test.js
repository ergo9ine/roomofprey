// S01-01 review (round 2): a SKIP accepted in the frame of the OK that
// closes a held (Approved ROP1-B30) acquisition popup must not freeze the
// game. The r25-S01 head admitted the SKIP soft key for every closed
// pack-1 popup (src/app.js eventZoneTapDecision), but the VM's B227 arm
// in src/game/vm.js tickSkipping only acknowledged a closed popup after
// opcodes 23/24/53/56, so a held popup (opened before its opcode 23 with
// the PC unmoved, or at room idle with an empty queue) left
// wait='popup', popup=null, skipping=true and the ACK pending on every
// later tick: the frame held, keys dropped, taps consumed.
//
// Native basis (libroomofprey1.arm32): EventMgr_closeEvtPopup 0x354dc
// stores 0xff at descriptor +0x1e/+0x1c/+0x1d (0x354f0..0x354f8), so
// EventMgr_isNtPopup 0x35518 is false from the OK on; the SKIP tap posts
// 0x23 via MainFrame_checkPointSoftKey 0x4dc1c (0x4dc70..0x4dc80) and
// EventMgr_KeyPressed 0x379ac..0x379c0 then stores _bSkipEvent=1. The APK
// has no held state (every acquisition is owned by its opcode:
// EventMgr_increaseItem 0x364e0 -> EvetMgr_stopSkip 0x35570 at 0x36518),
// and EventMgr_movieSkip table 0x37a80 slots 23/24/53/56 -> 0x37bc4
// (EvetMgr_stopSkip) always clears the flag on the next tick, so the APK
// never holds skip across a closed acquisition. The port keeps the skip
// (Approved ROP1-B227) and must therefore ack any closed popup whose ACK
// is current, whatever precedes the queue PC.
//
// Each test drives the production path: real GameSession ticks, the real
// host admission predicates (eventZoneTapDecision / skipEntryAllows) on
// the real snapshot, the real host consumer actions (dismiss via
// requestPopupDismiss, skip via setSkipEvent), and the real VM drain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';

const stubCanvas = (rect) => ({
  width: 240,
  height: 400,
  addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
  getBoundingClientRect: () => ({ ...rect }),
});
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};
async function importApp() {
  const rect = { left: 0, top: 0, width: 360, height: 600 };
  const canvas = stubCanvas(rect);
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas(rect) : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot; helpers need no boot
  globalThis.localStorage = memoryStorage();
  return import('../src/app.js');
}

const pending = (session) => {
  const current = session.funcQueue[0];
  return current?.instructions[current.pc - 1] ?? null;
};

/** Held popup inside an event: full bag at op23, op12 frees a slot, the
 *  held popup opens before the pending op23 re-dispatches (PC unmoved),
 *  so the instruction before the queue PC is opcode 12. */
function heldEventSession() {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...Array(15).keys()];
  session.funcQueue = [
    { id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(16), offset: 0 }] },
    { id: 2, pc: 0, instructions: [
      { opcode: 12, operands: Uint8Array.of(0), offset: 0 },
      { opcode: 23, operands: Uint8Array.of(16), offset: 2 },
    ] },
  ];
  session.tick(); // full bag: hold + yield
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.pendingAcquisitions, [16]);
  session.tick(); // op12 frees slot 0; held popup opens
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(pending(session).opcode, 12, 'preceding instruction is opcode 12, not 23/24/53/56');
  return session;
}

/** Held popup at room idle: held in one event, freed in a later event
 *  that ends to idle; postDrain -> presentHeldAcquisition opens the
 *  popup with an empty queue. */
function heldIdleSession() {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...Array(15).keys()];
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(16), offset: 0 }] }];
  session.tick();
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.pendingAcquisitions, [16]);
  session.tick(); // queue empties; bag still full, nothing delivered
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
  session.funcQueue = [{ id: 2, pc: 0, instructions: [{ opcode: 12, operands: Uint8Array.of(0), offset: 0 }] }];
  session.tick(); // op12 frees slot 0; event ends to idle
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.funcQueue.length, 0, 'room idle: empty queue');
  return session;
}

function assertUnstuck(session, label) {
  for (let i = 0; i < 8; i++) {
    if (session.wait === 'popup' && session.popup !== null) session.requestPopupDismiss(() => true);
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  assert.equal(session.skipping, false, `${label}: skipping must clear, not hold`);
  assert.equal(session.hasPendingNativeWaitAck(), false, `${label}: popup ACK must be consumed`);
  assert.notEqual(session.wait, 'popup', `${label}: must not stay on the closed popup wait`);
  assert.equal(session.snapshot().status, 'done', `${label}: event runs to its end`);
}

for (const [name, build] of [['inside an event', heldEventSession], ['at room idle', heldIdleSession]]) {
  test(`S01-01: OK + SKIP tap on a held acquisition ${name} does not freeze`, async () => {
    const app = await importApp();
    const session = build();
    // Live popup: tap dismisses, '#' never admitted.
    assert.equal(app.skipEntryAllows(session.snapshot()), false);
    assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'dismiss-popup');
    // OK closes the descriptor at key time; the SKIP tap is then admitted.
    assert.equal(session.requestPopupDismiss(() => true), true);
    assert.equal(session.popup, null);
    assert.equal(session.hasPendingNativeWaitAck(), true);
    assert.equal(app.skipEntryAllows(session.snapshot()), true);
    assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'start-skip');
    // Host consumer (src/app.js:16091..16093): start-skip -> setSkipEvent.
    session.setSkipEvent(true);
    assertUnstuck(session, `held ${name}, OK + tap`);
  });

  test(`S01-01: OK + # on a held acquisition ${name} does not freeze`, async () => {
    const app = await importApp();
    const session = build();
    assert.equal(session.requestPopupDismiss(() => true), true);
    // Host consumer (src/app.js:21524..21528): '#' admitted -> setSkipEvent.
    if (app.skipEntryAllows(session.snapshot())) session.setSkipEvent(true);
    assert.equal(session.skipping, true, '# must arm the skip');
    assertUnstuck(session, `held ${name}, OK + #`);
  });
}

test('S01-01: shipped map 106 function 1 56(2,2)@132: OK + SKIP tap skips text 63 and shows keyword 79', async () => {
  const app = await importApp();
  const readJson = (name) => JSON.parse(readFileSync(new URL(`../public/assets/${name}`, import.meta.url), 'utf8'));
  const mapsJson = readJson('maps.json');
  const spritesJson = readJson('sprites.json');
  const manifest = readJson('manifest.json');
  const imageDimensions = {};
  const imageById = new Map(manifest.images.map((image) => [image.id, image]));
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imageById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  session.drainEffects();
  // Function 1 runs through the production decoder on the shipped data.
  const map = session.mapsById.get(106);
  session.funcQueue = [{ id: 1, pc: 0, instructions: session.decodeFunction(map, 1) }];
  session.wait = null;
  session.dialogue = null;
  session.popup = null;

  for (let frame = 0; frame < 300; frame++) {
    const ins = pending(session);
    if (session.wait === 'popup' && session.popup !== null
      && ins?.opcode === 56 && ins.operands[0] === 2 && ins.operands[1] === 2
      && ins.offset === 132) break;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  assert.equal(session.wait, 'popup', 'the 56(2,2) keyword popup must open');
  assert.equal(session.popup.keywordId, 2);

  // OK closes the descriptor; the SKIP tap (before the next tick) is admitted.
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'start-skip');
  session.setSkipEvent(true);
  session.tick();

  // The B227 drain consumes the ACK and runs on: text 63 (opcode 39 arg 63
  // at index 40) is skipped and the keyword-79 popup opens interactively.
  assert.equal(session.skipping, false, 'the acquisition stopSkip clears the flag');
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup.keywordId, 79);
  assert.equal(session.funcQueue[0].pc, 42, 'text 63 is ahead of the keyword 79 popup');
  assert.equal(pending(session).opcode, 56);
  assert.deepEqual([...pending(session).operands], [79, 2]);
});

test('S01-01: packs 2-6 keep the old closed-popup verdict (dismiss, never skip)', async () => {
  const app = await importApp();
  // Pure host predicate with hand snapshots shaped like room-touch-input's.
  const closed = { error: null, wait: 'popup', queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null };
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed, 2), 'dismiss-popup');
  assert.equal(app.eventZoneTapDecision({ x: 220, y: 390 }, closed, 6), 'dismiss-popup');
});
