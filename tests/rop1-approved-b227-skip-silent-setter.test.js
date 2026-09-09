// Approved ROP1-B227 (S01-V01, round 22): a SKIP ('#') request made in the
// one-frame yield after a silent opcode 23/24/53/56 - or in the frame of the
// OK that closes an acquisition popup - now starts the skip.
//
// APK chain (all addresses from libroomofprey1.arm32):
//   * EventMgr_KeyPressed 0x378fc: 0x379ac cmp r6,#0x23; 0x379b4 bl
//     EventMgr_isNtPopup 0x35508; 0x379bc/0x379c0 moveq/strbeq set
//     _bSkipEvent = 1. With a popup open the flag is never set.
//   * EventMgr_tickMovie 0x37c28: 0x37c38..0x37c44 _bSkipEvent -> bl
//     EventMgr_movieSkip 0x37a5c; 0x37d88 beq resumes the ordinary table.
//   * EventMgr_movieSkip 0x37a5c jump table 0x37a80: slots 23 (0x37adc),
//     24 (0x37ae0), 53 (0x37b54) and 56 (0x37b60) branch to 0x37bc4:
//     bl EvetMgr_stopSkip 0x35570 (strb #0 -> _bSkipEvent), mov r0,#0.
//   * The ordinary 23/24/53/56 arm 0x37da4 then clears _lastFuncIndex at
//     0x37d50 and returns 0, so the request had no effect (original bug).
// 0x389bc returns _bSkipEvent != 0 from EventMgr_setSwitch 0x380fc and
// EventMgr_setItemScript 0x36540: the script only yields one frame when no
// skip is active. The improvement keeps the skip: the one-frame wait ends,
// a pending popup acknowledgement is consumed and the ordinary skip drain
// continues, exactly as a '#' one frame earlier or later does. Acquisition
// popups still stop the skip (EvetMgr_stopSkip inside the 53(x,1)/56(x,2)
// arms 0x381e0/0x381e0) and are shown interactively.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';

// The real host admission predicate (EventMgr_KeyPressed 0x379ac..0x379c4)
// from src/app.js: the host calls session.setSkipEvent(true) only when it
// admits '#'.
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const appAst = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
const entry = appAst.body.map(node => node.declaration ?? node)
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'skipEntryAllows');
assert.ok(entry, 'skipEntryAllows must exist in src/app.js');
const skipEntryAllows = vm.runInNewContext(`(${appSource.slice(entry.start, entry.end)})`, {
  GAME_PACK: { id: 1 },
  isRoomIdle: snap => snap.wait === null && (snap.queue?.length ?? 0) === 0,
});

const readJson = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}`, import.meta.url), 'utf8'));
const mapsJson = readJson('maps.json');
const spritesJson = readJson('sprites.json');
const manifest = readJson('manifest.json');
const imageDimensions = {};
{
  const imageById = new Map(manifest.images.map(image => [image.id, image]));
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imageById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
}

function shippedSession(mapId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(mapId);
  session.drainEffects();
  return session;
}

function syntheticSession(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [1, 2, 3].map(id => ({ id, text: `text${id}` })) } };
  const session = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  session.drainEffects();
  return session;
}

const pending = (session) => {
  const current = session.funcQueue[0];
  return current?.instructions[current.pc - 1] ?? null;
};

/** Ordinary host frame drive: OK talks to textboxes, paint acks titles. */
function runToDone(session, max = 300) {
  let titleFrames = 0;
  for (let frame = 0; frame < max; frame++) {
    const snap = session.snapshot();
    if (snap.status === 'done') return { titleFrames, frames: frame };
    if (snap.wait === 'title' && snap.skipping !== true
      && snap.titleCounter !== null && snap.titleCounter >= 0) titleFrames += 1;
    if (snap.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error('runToDone budget exceeded');
}

function tickToYield(session, opcode, arg, max = 300) {
  for (let frame = 0; frame < max; frame++) {
    const ins = pending(session);
    if (session.wait === 'yield' && ins?.opcode === opcode
      && (arg === undefined || ins.operands[0] === arg)) return frame;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error(`tickToYield: opcode ${opcode}(${String(arg)}) yield not reached`);
}

function tickToPopup(session, opcode, arg, max = 300) {
  for (let frame = 0; frame < max; frame++) {
    const ins = pending(session);
    if (session.wait === 'popup' && session.popup !== null
      && ins?.opcode === opcode && (arg === undefined || ins.operands[0] === arg)) return frame;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  throw new Error(`tickToPopup: opcode ${opcode}(${String(arg)}) acquisition not reached`);
}

// '#' after each of 56(13,1) 56(14,1) 56(15,1) in the shipped map 3
// function 2 (47(0,5) 32(100) 55(159,1) 56(13,1) 56(14,1) 56(15,1) 28()):
// the skip must survive and cut the title. The same event without a key
// paints 23 title frames.
test('Approved ROP1-B227: shipped map 3 silent 56 yield keeps SKIP and cuts the title', () => {
  const control = shippedSession(3);
  tickToYield(control, 56, 13);
  const plain = runToDone(control);
  assert.equal(plain.titleFrames, 23, 'un-keyed control paints the full title');

  for (const [value, label] of [[13, '56(13,1)'], [14, '56(14,1)'], [15, '56(15,1)']]) {
    const session = shippedSession(3);
    tickToYield(session, 56, value);
    assert.equal(pending(session).operands[1], 1);
    assert.equal(skipEntryAllows(session.snapshot()), true, `# is admitted after ${label}`);
    session.setSkipEvent(true);
    session.tick();
    assert.equal(session.skipping, true, `SKIP survives the ${label} yield`);
    assert.equal(session.wait, 'title', `${label}: the drain reaches the title in the skip tick`);
    const tail = runToDone(session);
    assert.equal(tail.titleFrames, 0, `${label}: the title is cut, not painted`);
  }
});

// Silent 53(value != 1): 53(11,2) 56(13,1) 28(). setSwitch returns before
// EventMgr_setEvtPopup (0x3817c cmp r5,#1 / beq 0x381e0), so the frame is a
// plain yield; '#' in it must start the skip.
test('Approved ROP1-B227: silent 53(11,2) yield keeps SKIP and cuts the title', () => {
  const control = syntheticSession('350b02380d011c');
  assert.equal(tickToYield(control, 53, 11), 0);
  const plain = runToDone(control);
  assert.equal(plain.titleFrames, 23, 'un-keyed control paints the full title');

  const session = syntheticSession('350b02380d011c');
  tickToYield(session, 53, 11);
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true, 'SKIP survives the silent 53 yield');
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// Acquisition popup: '#' with the popup open never sets the flag
// (EventMgr_isNtPopup 0x35508 at 0x379b4); OK closes the descriptor at key
// time (EventMgr_closeEvtPopup 0x354dc from 0x379e4..0x379c8), so '#' later
// in the same frame is admitted and must start the skip. 53(5,1) 56(13,1)
// 28(): after the acknowledgement the skip consumes the silent 56 and cuts
// the title.
test('Approved ROP1-B227: OK + # in one frame on an acquisition popup starts SKIP', () => {
  const control = syntheticSession('350501380d011c');
  assert.equal(tickToPopup(control, 53, 5), 0);
  assert.equal(control.popup.type, 1);
  assert.equal(skipEntryAllows(control.snapshot()), false, 'visible acquisition owns input');
  control.requestPopupDismiss(() => true);
  control.tick();
  assert.equal(control.skipping, false, 'OK alone never starts a skip');
  const plain = runToDone(control);
  assert.ok(plain.titleFrames > 10, 'OK-only control paints the full title');

  const session = syntheticSession('350501380d011c');
  tickToPopup(session, 53, 5);
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(session.popup, null);
  assert.equal(session.hasPendingNativeWaitAck(), true);
  assert.equal(skipEntryAllows(session.snapshot()), true, 'closed descriptor admits #');
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true, 'SKIP survives the popup-ack frame');
  assert.equal(session.hasPendingNativeWaitAck(), false, 'the acknowledgement is consumed');
  assert.equal(session.popup, null, 'skip must not restore the closed popup');
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// The shipped map 1 function 4 tail: 55(6,1) 56(9,1) 56(10,1) 56(11,1)
// 56(12,1) 56(8,2) 28(). A '#' in the silent 56(9,1) yield carries the skip
// to the 56(8,2) acquisition; the acquisition calls EvetMgr_stopSkip 0x35570
// so it is shown interactively (skipped stretches never suppress popups).
// OK + '#' in that popup frame must then cut the title.
test('Approved ROP1-B227: shipped map 1 function 4 skip reaches the shown acquisition and OK + # cuts the title', () => {
  const mid = shippedSession(1);
  tickToYield(mid, 56, 9);
  assert.equal(skipEntryAllows(mid.snapshot()), true);
  mid.setSkipEvent(true);
  mid.tick();
  assert.equal(mid.wait, 'popup', 'the skipped stretch shows its acquisition');
  assert.equal(mid.skipping, false, 'the acquisition stops the skip');
  assert.equal(pending(mid).opcode, 56);
  assert.deepEqual([...pending(mid).operands], [8, 2]);
  assert.equal(mid.popup.type, 2);

  const control = shippedSession(1);
  tickToPopup(control, 56, 8);
  assert.equal(control.popup.type, 2);
  control.requestPopupDismiss(() => true);
  control.tick();
  assert.ok(runToDone(control).titleFrames > 10, 'OK-only control paints the full title');

  const session = shippedSession(1);
  tickToPopup(session, 56, 8);
  assert.equal(session.popup.type, 2);
  assert.equal(skipEntryAllows(session.snapshot()), false, 'visible keyword popup owns input');
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.skipping, true);
  assert.equal(session.hasPendingNativeWaitAck(), false);
  assert.equal(session.wait, 'title');
  assert.equal(runToDone(session).titleFrames, 0);
});

// Controls: the ordinary text skip is untouched, and the shared base keeps
// packs 2-6 on the old feed (only the pack-1 arm changes).
test('Approved ROP1-B227: # during ordinary text still discards it (unchanged)', () => {
  const session = syntheticSession('2701');
  assert.equal(session.wait, 'dialogue');
  assert.equal(skipEntryAllows(session.snapshot()), true);
  session.setSkipEvent(true);
  session.tick();
  assert.equal(session.wait, null);
  assert.equal(session.snapshot().status, 'done');
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B227: pack ${pack} silent 56 yield keeps its prior drain`, () => {
    const session = syntheticSession('3800000e0a', pack);
    assert.equal(session.wait, 'yield');
    session.setSkipEvent(true);
    session.tick();
    assert.equal(session.wait, null);
    assert.equal(session.delayTicks, 0);
  });
}
