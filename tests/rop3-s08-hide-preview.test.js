/** S08-16: hiding the app does not cut off a playing option preview.
 *
 *  Native MainFrame_HideNotify @0x6e5f4 runs the owner hide callback and then
 *  stops only _pBgmClip (StopBgmSound @0x8a3c8 -> MC_mdaStop @0x8a3e8); it
 *  never pauses or stops an effect clip. MainFrame_ShowNotify @0x6e534 ->
 *  ResumeSound @0x8a1cc only re-applies the reserved loop effects 126/127, not
 *  the menu's effect 0. On Android the preview is a SoundPool one-shot
 *  (AudioBridge.playSound @0x3c480 -> SoundPool.play) that runs to its natural
 *  end regardless of the guest lifecycle.
 *
 *  The port suspended every SFX element and released it on resume, truncating
 *  the 488 ms menu preview. This drives the REAL audio adapter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';

function makeAdapter() {
  const players = [];
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = value; },
    createPlayer: (src) => {
      const el = {
        src, paused: false, volume: 1, onended: null, onerror: null,
        pause() { this.paused = true; },
        play() { return Promise.resolve(); },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  return { adapter, players, published };
}

test('a menu preview keeps playing through HideNotify/ShowNotify', () => {
  const { adapter, players, published } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 92, operand: 0 }); // SM_PlayMenu effect 0
  const sfx = players.at(-1);
  assert.ok(sfx, 'the preview player exists');
  const src = sfx.src;
  assert.equal(published.rop3AudioSfx, '1');

  adapter.suspend();
  assert.equal(sfx.paused, false, 'HideNotify never pauses an effect clip');

  adapter.resume();
  assert.equal(sfx.src, src, 'ShowNotify keeps the effect element');
  assert.equal(sfx.paused, false);
});
