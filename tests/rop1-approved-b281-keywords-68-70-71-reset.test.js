/**
 * Approved ROP1-B281 (S02-06): the second-cycle retry resets keywords
 * 68, 70 and 71 together with 69.
 *
 * Native evidence: GameOver_initGame's second-cycle arm clears keywords
 * 37..44 and 69 only (0x3e2f4..0x3e380; 0x3e378 mov r0,#0x45; mov r1,#0;
 * bl setSwitchKeyword). Keywords 68, 70 and 71 stay, and opcode 56
 * (EventMgr_setSwitch 0x381b0..0x381c4) does nothing when the stored state
 * is above 1, so replaying their scenes shows no acquisition popup. The
 * port resets 68, 70 and 71 with 69 so the scenes grant them again with
 * the popup.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchKeyword, setSwitchKeyword } from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function grantedSession(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount });
  for (const id of [68, 69, 70, 71]) setSwitchKeyword(session.game, id, 2);
  return session;
}

test('Approved ROP1-B281 (S02-06): the second-cycle retry clears 68, 69, 70 and 71', () => {
  const session = grantedSession(1);
  session.applyGameOverRetryReset();
  for (const id of [68, 69, 70, 71]) assert.equal(getSwitchKeyword(session.game, id), 0, `keyword ${id}`);
});

test('Approved ROP1-B281 (S02-06): replaying grants them again with the popup; first cycle unchanged', () => {
  const session = grantedSession(1);
  session.applyGameOverRetryReset();
  const instruction = { opcode: 56, operands: [68, 2], offset: 0 };
  session.execute({ id: 0, pc: 0, instructions: [instruction] }, instruction);
  assert.equal(getSwitchKeyword(session.game, 68), 2, 'keyword 68 granted again');
  assert.ok(session.drainEffects().some((effect) => effect.type === 'popup' && effect.keywordId === 68),
    'the acquisition popup shows');

  const firstCycle = grantedSession(0);
  firstCycle.applyGameOverRetryReset();
  assert.equal(getSwitchKeyword(firstCycle.game, 68), 2, 'the first cycle keeps keyword 68');
  assert.equal(getSwitchKeyword(firstCycle.game, 70), 2, 'the first cycle keeps keyword 70');
  assert.equal(getSwitchKeyword(firstCycle.game, 71), 2, 'the first cycle keeps keyword 71');
  assert.equal(getSwitchKeyword(firstCycle.game, 69), 2, 'the first cycle keeps keyword 69');
});
