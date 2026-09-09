/**
 * S01-01: an opcode-20 yield that does NOT follow a choice drops its '#'.
 *
 * Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
 * - EventMgr_onFunctions 0x38b2c..0x38b44 (opcode 20): Token_get 1 byte into
 *   _funcVar and return 0, so the script yields one frame with
 *   _lastFuncIndex = 20.
 * - EventMgr_KeyPressed 0x379ac..0x379c4: '#' (0x23) with no NtPopup open
 *   sets _bSkipEvent during that yield frame.
 * - EventMgr_tickEvent 0x3959c..0x395c4: the next Render copies
 *   _otherEvent = _funcVar[0], calls EventMgr_endEvent(0) 0x3800c ->
 *   EventMgr_initTemp 0x37fbc..0x37fd0 which zeroes _bSkipEvent, then
 *   EventMgr_checkAndDoEvent(-1, id) runs the replacement unskipped.
 * Approved ROP1-B252 keeps a skip only when it was armed in the choice
 * phase-0 frame or in an opcode-20 yield that follows a choice (50/51)
 * confirmed in the same function. Map 12 function 21 (opcode 20 @68 -> 14)
 * has no 50/51, so its yield frame '#' is cleared like the APK and event 14
 * plays in full. The production path here is GameSession.setSkipEvent +
 * tick (the host '#' / SKIP softkey route in src/app.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function newSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
}

function driveTo(session, stop, maxSteps = 40000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      case 'minigame':
      case 'gameover':
      case 'credits': throw new Error(`drive stopped at terminal wait ${snap.wait}`);
      case 'blocked': throw new Error('drive blocked');
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function drive(session, stop, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function map12Yield(treat) {
  const session = newSession();
  session.enterMap(12);
  driveTo(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(12), true);
  const at = driveTo(session, (snap) => (snap.wait === 'yieldTo' && session.yieldTo?.op === 20) || snap.wait === null);
  assert.equal(at.wait, 'yieldTo', 'map 12 F21 must reach its opcode-20 yield');
  assert.equal(session.yieldTo.eventId, 14);
  if (treat) session.setSkipEvent(true);
  session.tick(); // EventMgr_tickEvent 0x3959c replacement
  const shown = [];
  for (let guard = 0; guard < 40000; guard++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) break;
    switch (snap.wait) {
      case 'dialogue': {
        const id = snap.dialogue.textId;
        if (shown[shown.length - 1] !== id) shown.push(id);
        session.advanceDialogue();
        break;
      }
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      case 'minigame':
      case 'gameover':
      case 'credits': throw new Error(`stopped at ${snap.wait}`);
      default: session.tick(); break;
    }
  }
  return shown;
}

test('S01-01: map 12 F21 -> event 14 shows the full clue scene even with # in the non-choice yield frame', () => {
  const expected = [40, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48];
  const control = map12Yield(false);
  const treatment = map12Yield(true);
  assert.deepEqual(control, expected, 'control without # plays event 14 in full');
  assert.deepEqual(treatment, expected, 'APK drops the yield-frame # in endEvent/initTemp, so event 14 must still play texts 40..43');
});

test('S01-01: a # in a post-choice opcode-20 yield still drains the continuation (B252 scope kept)', () => {
  const session = newSession();
  session.enterMap(31);
  drive(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(3), true);
  drive(session, (snap) => snap.wait === 'select');
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.yieldTo?.op, 20);
  session.setSkipEvent(true);
  session.tick();
  const end = session.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(session.wait, null);
});
