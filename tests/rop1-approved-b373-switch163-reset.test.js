/**
 * Approved ROP1-B373 (S02-01): the second-cycle GameOver retry reset also
 * clears event switch 163, so map 18's one-shot entry F3 replays on
 * re-entry and re-registers keywords 68 and 69 as '?'.
 *
 * Native evidence: GameOver_initGame (0x3e274) clears switches 124..127
 * (0x3e35c..0x3e374) and keyword 69 (0x3e378) in its clearCount>0 arm but
 * has no setSwitchEvent(0xa3, 0), so switch 163, set by map 18 F3 on the
 * first entry (47(0,5) 56(68,1) 56(69,1) 55(163,1); F2 is 47(0,5) only),
 * survives the retry: re-entering map 18 runs F2 instead of F3 and
 * keyword 69 keeps no '?' entry. The port clears switch 163 too, so the
 * second-cycle re-entry runs F3 exactly like the first entry. Opcode 56
 * (EventMgr_setSwitch 0x381b0, bgt at 0x381c4) stores only when the old
 * keyword state is <= 1, so 56(68,1) still cannot lower an acquired
 * keyword, and the first cycle never clears switch 163.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, getSwitchKeyword, setSwitchEvent, setSwitchKeyword } from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 2000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function secondCycleSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
}

test('Approved ROP1-B373 (S02-01): second-cycle retry clears switch 163 so map 18 replays F3', () => {
  const session = secondCycleSession();
  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 163), 1, 'first map 18 entry sets switch 163 (F3)');
  assert.equal(getSwitchKeyword(session.game, 68), 1, "first entry registers keyword 68 as '?'");
  assert.equal(getSwitchKeyword(session.game, 69), 1, "first entry registers keyword 69 as '?'");
  session.drainEffects();

  session.applyGameOverRetryReset();
  assert.equal(getSwitchEvent(session.game, 163), 0, 'the second-cycle retry clears switch 163');
  assert.equal(getSwitchKeyword(session.game, 69), 0, 'keyword 69 rolls back');
  assert.equal(getSwitchKeyword(session.game, 68), 0, 'keyword 68 rolls back (Approved ROP1-B281)');

  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchKeyword(session.game, 68), 1, "re-entry replays F3: keyword 68 is '?' again");
  assert.equal(getSwitchKeyword(session.game, 69), 1, "re-entry replays F3: keyword 69 is '?' again");
  assert.equal(getSwitchEvent(session.game, 163), 1, 're-entry sets switch 163 again');
  const effects = session.drainEffects();
  assert.ok(effects.some((effect) => effect.type === 'keyword' && effect.id === 69 && effect.updated === true),
    're-entry emits the keyword-69 registration');
});

test('Approved ROP1-B373 (S02-01): an already-acquired keyword 68 keeps state 2 on re-entry', () => {
  const session = secondCycleSession();
  session.enterMap(18);
  drain(session);
  session.applyGameOverRetryReset();
  // Map 115 F1 re-acquires keyword 68 on the way back to arm the timer again.
  setSwitchKeyword(session.game, 68, 2);

  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchKeyword(session.game, 68), 2, '56(68,1) cannot lower a state-2 keyword');
  assert.equal(getSwitchKeyword(session.game, 69), 1, "keyword 69 is '?' again");
});

test('Approved ROP1-B373 (S02-01): the first-cycle retry leaves switch 163 untouched', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  setSwitchEvent(session.game, 163, 1);
  session.applyGameOverRetryReset();
  assert.equal(getSwitchEvent(session.game, 163), 1, 'first cycle never clears switch 163');
});
