/**
 * S06-01 (round 25, follow-up): the grown Approved ROP1-B259 SKIP zone must
 * follow the painter in the one-frame opcode-20 yieldTo frame too.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_checkTouchPoint 0x35788 -> MainFrame_checkPointSoftKey
 *   0x4dc1c -> MainFrame_checkPointSoftKey2 0x4db78 is
 *   isPointInZone(x, y, W-0x2a, H-0x11, 0x28, 0xf) with inclusive bounds at
 *   MainFrame_isPointInZone 0x4db3c (x198..238, y383..398); a miss sends
 *   ordinary OK (-5, mvn r0, #4 at 0x357e4). The zone test never looks at
 *   the text state.
 * - GameFrame_drawGameSkip 0x3c9b4 is drawn only from
 *   EventMgr_drawTextFrame 0x36f7c with the talkPosition <= 1 flag
 *   (EventMgr_drawText 0x371f4..0x37200) and isSelectPopup == 0
 *   (0x36f14); initTextBox retirement (drawText returns at 0x37114 unless
 *   EventMgr_isTalkState 0x353c0) takes the frame away. The port plans
 *   textRight 'skip' for the opcode-20 yield frame only when the kept
 *   choice textbox is NOT retired (renderGame: retiredChoiceTextbox plans
 *   dialogue null -> no frame); every shipped pack-1 choice (opcode 50/51)
 *   is directly followed by opcode 20, so every confirmed choice passes
 *   through this frame.
 *
 * Round-25 behaviour before this follow-up: eventZoneTapDecision counted
 * 'yieldTo' as drawn whenever the dialogue was framed, so in the retired
 * yield frame (no SKIP on screen) taps at x183..197 (also x238..239,
 * y398..399) still armed SKIP through the grown x183..239/y383..399 zone
 * while the APK sends OK for x190. The fix gates the yieldTo arm on the
 * same painter condition: retired (or non-opcode-20) yield frames keep the
 * pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions, pointer } from './helpers/host-input-source.js';
import { planHudForSnapshot } from '../src/render/native-hud.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';
import { decodeFunctionChunk } from '../src/game/script.js';

const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;

/**
 * A pack-1 host on the shipped map-0 two-way choice (opcode 51) with its
 * opcode-20 suffix, confirmed and closed to phase 0, then stepped once so
 * gameStep performs finishSelectResume and lands in the opcode-20 yield
 * frame (wait 'yieldTo', yieldTo.op 20, dialogue restored). The tap is then
 * driven through the real routeCanvasPointer -> nativeEventPoint ->
 * gameStep -> eventZoneTapDecision path.
 */
function yieldHost({ retired }) {
  const h = makeS05TouchHost({ choice: true, pack: 1 });
  const c = h.c;
  const source = maps.find(map => map.id === 0);
  const chunk = source.functions.chunks.find(chunk =>
    decodeFunctionChunk(Buffer.from(chunk.hex, 'hex')).some(instruction => instruction.opcode === 51));
  const choice = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
    .find(instruction => instruction.opcode === 51);
  const map = h.session.mapsById.get(900);
  map.functions.chunks.find(entry => entry.id === 1).hex = chunk.hex.slice(choice.byteOffset * 2);
  map.strings = source.strings;
  h.session.enterMap(900);
  c.choiceOwner = { session: h.session, id: h.session.select.id,
    controller: createNativeChoice(choiceRequestFor(h.session.snapshot())), pendingPoint: null };
  c.lastSnap = h.session.snapshot();
  h.session.drainEffects();
  loadFunctions(c, ['routeCanvasPointer', 'eventZoneTapDecision']);
  const skipCalls = [];
  const advances = [];
  const origSetSkip = h.session.setSkipEvent.bind(h.session);
  h.session.setSkipEvent = (flag) => { skipCalls.push(flag); return origSetSkip(flag); };
  const origAdvance = c.advanceInput;
  c.advanceInput = (...args) => { advances.push(true); return origAdvance?.(...args); };
  // Confirm and close to phase 0, then one game step resumes into op20.
  c.choiceConfirmRow(0, c.choiceOwner.id);
  while (c.choiceOwner.controller.snapshot().phase > 0) c.choiceOwner.controller.onPaintSuccess();
  assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
  h.step();
  assert.equal(h.session.wait, 'yieldTo', 'the resumed choice lands in the one-frame opcode-20 yield');
  assert.equal(h.session.yieldTo?.op, 20);
  assert.notEqual(h.session.dialogue, null, 'gameStep restores the kept choice textbox for the yield frame');
  assert.equal(h.session.dialogue.mode, 0, 'the kept body is the framed mode-0 textbox');
  c.pagesCache = { textbox: h.session.dialogue, nativeTextboxRetired: retired };
  let finger = 100;
  return {
    ...h,
    skipCalls,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      c.routeCanvasPointer({ x, y }, event);
      c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('S06-01 follow-up pure: the yieldTo arm follows the painter (retired/non-op20 yields keep the B145 zone)', () => {
  const probe = makeS05TouchHost({ choice: true, pack: 1 });
  loadFunctions(probe.c, ['eventZoneTapDecision']);
  const decide = probe.c.eventZoneTapDecision;
  assert.equal(typeof decide, 'function', 'the production decision is loaded');
  const yieldSnap = { error: null, wait: 'yieldTo', dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  // Kept (non-retired) opcode-20 textbox: the painter draws 'skip'.
  for (const [x, y] of [[183, 399], [239, 390], [190, 390]]) {
    assert.equal(decide({ x, y }, yieldSnap, 1, { yieldSkipDrawn: true }), 'start-skip',
      `kept yield (${x},${y}) starts SKIP through the grown zone`);
  }
  // Retired (or non-opcode-20) yield: no button is painted.
  assert.equal(planHudForSnapshot({ ...yieldSnap, dialogue: null }).textRight, null, 'retired yield plans no SKIP button');
  for (const [x, y] of [[190, 390], [183, 399], [239, 390], [238, 398]]) {
    assert.equal(decide({ x, y }, yieldSnap, 1, { yieldSkipDrawn: false }), null,
      `retired yield (${x},${y}) is ordinary OK`);
  }
  assert.equal(decide({ x: 200, y: 390 }, yieldSnap, 1, { yieldSkipDrawn: false }), 'start-skip',
    'retired yield (200,390) is inside the B145 core and still skips');
});

test('S06-01 follow-up production path: retired opcode-20 yield frame (no SKIP painted) keeps the B145 zone', () => {
  for (const [x, y] of [[190, 390], [183, 399], [239, 390], [238, 398]]) {
    const h = yieldHost({ retired: true });
    assert.equal(planHudForSnapshot({ ...h.session.snapshot(), dialogue: null }).textRight, null,
      'the retired yield frame paints no SKIP button');
    h.tap(x, y);
    h.step();
    assert.deepEqual(h.skipCalls, [], `retired yield tap at (${x},${y}) never arms SKIP`);
    assert.equal(h.advances.length, 1, `retired yield tap at (${x},${y}) falls through to ordinary OK`);
    assert.equal(h.session.skipping, false);
  }
  const inside = yieldHost({ retired: true });
  inside.tap(200, 390);
  inside.step();
  assert.deepEqual(inside.skipCalls, [true], 'retired yield (200,390) is inside B145 and still starts SKIP');
  assert.equal(inside.advances.length, 0, '(200,390) does not advance the dialogue');
});

test('S06-01 follow-up production path: kept opcode-20 yield textbox keeps the grown B259 zone', () => {
  const h = yieldHost({ retired: false });
  h.tap(183, 399);
  h.step();
  assert.deepEqual(h.skipCalls, [true], 'kept yield (183,399) arms SKIP through the drawn-button zone');
  assert.equal(h.advances.length, 0, 'kept yield (183,399) does not fall through to OK');
});

test('S06-01 follow-up phase-0 frame: the retired textbox keeps the B145 zone, the kept one the B259 zone', () => {
  function phase0Host(retired) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0);
    h.c.pagesCache = { textbox: h.session.dialogue, nativeTextboxRetired: retired };
    return h;
  }
  // Retired at phase 0: the grown-only strip (190,390) is ordinary choice
  // input (no skip), the B145 core (200,390) still skips.
  const retiredOut = phase0Host(true);
  retiredOut.c.choiceOwner.pendingPoint = { x: 190, y: 390 };
  retiredOut.c.consumeNativeChoicePoint();
  assert.equal(retiredOut.session.skipping, false, 'retired phase-0 (190,390) does not skip');
  const retiredIn = phase0Host(true);
  retiredIn.c.choiceOwner.pendingPoint = { x: 200, y: 390 };
  retiredIn.c.consumeNativeChoicePoint();
  assert.equal(retiredIn.session.skipping, true, 'retired phase-0 (200,390) is inside B145 and skips');
  // Kept at phase 0: the grown strip (183,385) skips.
  const kept = phase0Host(false);
  kept.c.choiceOwner.pendingPoint = { x: 183, y: 385 };
  kept.c.consumeNativeChoicePoint();
  assert.equal(kept.session.skipping, true, 'kept phase-0 (183,385) skips through the grown zone');
});
