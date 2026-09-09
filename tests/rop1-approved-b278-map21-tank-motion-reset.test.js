/**
 * Approved ROP1-B278 (S02-03): the gas-timer retry resets map 21's
 * sprite-motion bank.
 *
 * Native evidence: GameOver_initGame (0x3e2c4..0x3e2f0) clears the
 * sprite-motion bank only for maps 17..20 (mov r5,#0x11 .. cmp r5,#0x15), so
 * slot 21*8+1 stays 2 after the dryer scene (map 21 F11/F12: o30(1,1)
 * o30(1,2) o23(38) o12(32) o55(96,1)) while bits 93..97 and the key are
 * rolled back. The port's retry routine (applyGameOverRetryReset, the model
 * of GameOver_initGame 0x3e274) extends the reset to maps 17..21 so the tank
 * returns to motion 0 with the rest of the rolled-back room.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { readNpcSwitch } from '../src/game/state.js';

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

function drain(session, limit = 600) {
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

// Real opcode 30 dispatch (EventMgr_setObjScript 0x384ac -> AniObject_SetMotion
// 0x385d4 and setSwitchNpc 0x3baf8) on the current map.
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

test('Approved ROP1-B278 (S02-03): after the dryer scene and a retry, map 21 sprite 1 is motion 0', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(20);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 20, 1), 2, 'map 20 bank set before the retry');

  session.enterMap(21);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 21, 1), 2, 'the dryer scene sets the tank motion');
  assert.equal(session.game.spriteMotions[1], 2, 'the tank shows the after-the-dryer picture');

  session.applyGameOverRetryReset();
  assert.equal(readNpcSwitch(session.game, 20, 1), 0, 'maps 17..20 keep the shipped reset');
  assert.equal(readNpcSwitch(session.game, 21, 1), 0, 'map 21 is reset with the room');

  session.enterMap(21);
  drain(session);
  assert.equal(session.game.spriteMotions[1], 0, 'the tank returns to motion 0 on the next entry');
});

test('Approved ROP1-B278 (S02-03): the reset still applies in a second cycle', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.enterMap(21);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 21, 1), 2, 'the dryer scene sets the tank motion');
  session.applyGameOverRetryReset();
  assert.equal(readNpcSwitch(session.game, 21, 1), 0, 'map 21 is reset in the second cycle');
});
