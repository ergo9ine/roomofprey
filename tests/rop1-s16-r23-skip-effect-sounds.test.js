// Approved ROP1-B244 (S16-01): EventMgr_setParam1 0x38824 -> 0x38880 calls
// SM_PlayEff 0x5c6c0 for opcode 52 without testing _bSkipEvent, while
// Map_SetEffShake 0x4f574 and EventMgr_setScreenEffect 0x3827c suppress the
// shake/vibration and flash/fade of the same skipped script. The port drops
// the opcode-52 effect sound while skipping instead of starting every sound
// left in the script in one tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const readAsset = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJson = readAsset('maps');
const spritesJson = readAsset('sprites');

function openingSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: {}, clearCount: 0 });
  session.loadMap(0);
  driveIdle(session);
  session.drainEffects();
  return session;
}

function driveIdle(session, onEffects = () => {}, maxSteps = 30000) {
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    onEffects(session.drainEffects());
    if (isRoomIdle(snap)) return snap;
    assert.ok(maxSteps-- > 0, `drive: step budget exceeded wait=${snap.wait}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

// processEffects plays an opcode-52 sound only when soundId is an integer; the
// a/b acquisition popup requests are a different opcode and keep playing.
const soundsOf = (effects) => effects
  .filter((effect) => effect?.type === 'sound' && Number.isInteger(effect.soundId))
  .map((effect) => effect.soundId);

// Shipped opening event: map 0 trigger 1 event 2 -> function 10, whose script
// carries 52(8) 49(3) ... 52(8) 49(5). EventMgr_KeyPressed 0x379ac sets
// _bSkipEvent on '#' and EventMgr_tick 0x39380 fast-forwards the remaining
// functions; the two 52(8) calls still reach SM_PlayEff in the APK.
test('ROP1-B244: SKIP starts no effect sound of the skipped opening script', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  session.setSkipEvent(true);
  session.tick();
  assert.deepEqual(soundsOf(session.drainEffects()), [], 'no opcode-52 sound while skipping');
});

// The same script without SKIP still starts its effect sounds, one per
// opcode-52 site, so the skip gate does not swallow ordinary playback.
test('ROP1-B244: the same opening script without SKIP still starts both effect sounds', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  const played = [];
  driveIdle(session, (effects) => played.push(...soundsOf(effects)));
  assert.deepEqual(played, [8, 8], 'both 52(8) sites play when not skipping');
});

// A sound requested before the SKIP press is already a live stream in the
// host; the gate only stops new opcode-52 requests, it never stops one.
test('ROP1-B244: an effect started before SKIP stays queued and is not retracted', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  // Advance to the first 52(8) normally.
  let guard = 400;
  let firstSound = null;
  while (guard-- > 0) {
    session.tick();
    const sounds = soundsOf(session.drainEffects());
    if (sounds.length > 0) { firstSound = sounds[0]; break; }
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') session.didRender();
  }
  assert.equal(firstSound, 8, 'the first 52(8) played normally before the skip');
  session.setSkipEvent(true);
  session.tick();
  assert.deepEqual(soundsOf(session.drainEffects()), [], 'the skip adds no new 52 sound');
});
