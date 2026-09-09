/** U-B06-1 (B-S08 design): a dialogue line answers the OK key on its RELEASE only (startRoP4 on the DOM stub).
 *
 *  EventMgr::KeyPressed @0x847c8 has no text-box arm (the skip flag `ldrb [+0x7c5]` @0x847c8, then the QTE @0x847d4-@0x847e4); the text
 *  box is answered from EventMgr::KeyReleased @0x861f0: GameFrame::IsOkKey @0x86304, IsTalkState @0x863dc, `b KeyPressedInTextBox`
 *  @0x86408. Under unicorn (the shipped opening, the op77 plate up) appKeyPressed(0x10) reaches EventMgr::KeyPressed only and
 *  appKeyReleased(0x10) reaches EventMgr::KeyReleased and KeyPressedInTextBox. A mounted event frame already takes the release
 *  (presenter.key); this file pins the legacy lane a line takes while its frame is not up, the lane a touch release takes.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();

const STRINGS = { count: 2, entries: [{ id: 0, text: 'A', hex: '4100' }, { id: 1, text: 'B', hex: '4200' }] };
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once, from the frame a fresh room entry has. No publish edge: no event frame. */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
/** A key event through the document listeners in registration order (the pack-4 capture lane first); stopPropagation ends the walk. */
function key(type, k, { repeat = false } = {}) {
  const ev = {
    type, key: k, code: k, repeat, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
});

test('the OK press never turns a line whose frame is not up, nor does an auto-repeat; the release turns it (EventMgr::KeyReleased @0x86304 -> @0x86408)', async () => {
  park(150, '49ff00'); // op73 (255, 0): SetTextBox(0) parks the line 'A'
  const s = boot().session;
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 0);
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  delete canvas.dataset.rop4TapDispatch;
  const down = key('keydown', 'Enter');
  await settle(30);
  assert.equal(down.defaultPrevented, true, 'the page keeps the key');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:dialogue:press-ignored');
  assert.equal(s.wait, 'dialogue', 'the press turns nothing (EventMgr::KeyPressed @0x847c8)');
  key('keydown', 'Enter', { repeat: true });
  await settle(30);
  assert.equal(s.wait, 'dialogue', 'nor does an auto-repeat');
  assert.equal(canvas.dataset.rop4TapDispatch, undefined);
  const up = key('keyup', 'Enter');
  assert.equal(up.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:dialogue:ok');
  await waitFor(() => canvas.dataset.rop4TapDispatch === 'dialogue:advance', 'the release turned the line', 5000);
  await waitFor(() => boot().session.wait === null, 'the one-line chunk ran out', 5000);
});
