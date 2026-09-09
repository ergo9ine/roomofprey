/** RoP3 select close fade must not eat the resumed script's deferred stage.
 *
 * Native: EventMgr_drawSelect @0x491e0 runs in EventMgr_Render AFTER the
 * frame's tickEvent; at close phase 8 it only frees the box
 * (bl EventMgr_closeEvtPopup @0x49450), clears the battle-select latch and
 * returns (@0x4946c-0x49470). The resumed script's first wait is serviced by
 * a LATER frame's tickEvent. An op24 (deferred event) answer tail latches its
 * id and yields; the next tickEvent runs initNewTemp + checkAndDoEvent.
 *
 * Port defect (found by the rop3-routes harness driving the select the way
 * the live host does — moveSelectCursor + beginSelectConfirm + select frames):
 * `_tickRoP3` resumed the script inside advanceGameTime (finishSelectResume)
 * and then ran `super.tick()` in the SAME frame, whose base 'yield' arm
 * cleared the op24 yield without running `_runDeferredStage` — the deferred
 * dispatch was silently dropped (the new-game opening select "본다/보지 않는다"
 * stalled idle in scene 0 instead of reaching scene 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'maps.json'));

test('guest words: drawSelect close phase 8 only frees the box and returns', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49424, 0xe3530008, 'cmp r3,#8 (close phase)'],
    [0x49428, 0x0a000014, 'beq @0x49480 (finished fade)'],
    [0x49450, 0xebffe160, 'bl EventMgr_closeEvtPopup'],
    [0x4946c, 0xe28dd034, 'add sp,sp,#52'],
    [0x49470, 0xe8bd8ff0, 'pop {...,pc} (return to EventMgr_Render; no tickEvent here)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('a select closed by its fade frames keeps the op24 deferred dispatch (opening select -> scene 1)', async (t) => {
  if (!HAVE_PACK) return t.skip('pack 3 not staged (public/assets3)');
  const { loadWorld, newSession, stepPlayerWait } = await import('./fixtures/rop3-routes/lib.mjs');
  const s = newSession(loadWorld());
  s.loadMap(0);
  for (let i = 0; i < 5000 && stepPlayerWait(s); i += 1);
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  const sel = s.select;
  s.moveSelectCursor(0 - sel.selected);
  s.beginSelectConfirm(0, sel.id);
  let n = 0;
  while (s.wait === 'select' && n < 100) { s.tick(); n += 1; }
  assert.ok(s.effects.some((e) => e.type === 'deferredEvent' && e.eventId === 1), 'answer tail latched op24 event 1');
  // the frame that closed the box did not service the resumed script's yield
  assert.equal(s.wait, 'yield');
  for (let i = 0; i < 5000 && stepPlayerWait(s); i += 1);
  assert.equal(s.mapId, 1, 'the deferred dispatch ran and the opening reached scene 1');
});
