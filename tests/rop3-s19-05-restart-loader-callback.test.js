/** S19-05 — the restart-saved result card only reserves LoadFrame 3.
 *
 *  Native RestartSaved_KeyPressed @0x8e34c accepts -16 / 0x35 / -5 (@0x8e360-@0x8e370)
 *  and then only `mov r0,#3; b LoadFrame_setLoadWhat` (@0x8e378-@0x8e380 -> @0x6d750).
 *  setLoadWhat stores loadWhat (@0x6d764), Initialize (@0x6d768) and SetElementFunc
 *  (@0x6d770). LoadFrame_Process @0x6d8cc case 3 (@0x6d964-@0x6d970, then Finalize ->
 *  EventMgr_onMsgMapLoaded @0x6d894) is the FOLLOWING timer callback.
 *  GameData_loadDataType(2) already ran at RestartQ's 예, before this card opened.
 *
 *  Drive: the real src/app.js on the fake-DOM host, with a stored run so row 0
 *  opens RestartMenu. Answer 예 twice (RestartQ), then OK the result card with
 *  no timer callback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host } from './helpers/rop3-host-boot.js';
import {
  defaultProfileSave, encodeProfileSave, encodeItemSave, RUN_SAVE_BYTES,
} from '../src/game/rop3/saves3.js';

const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, key, tap, store } = ctx;
const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
store.set('roomofprey3.save.run', JSON.stringify({
  format: 'roomofprey3-native-save-v1',
  savedAtMs: 1,
  kg_h: hex(encodeProfileSave(defaultProfileSave())),
  dg_u: '00'.repeat(RUN_SAVE_BYTES),
  it_e: hex(encodeItemSave({ itemSlots: [] })),
}));

async function reachStartMenu() {
  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    tap(120, 200);
    await flushFrames(14);
  }
  const row0 = ROP3_MAINMENU_ROWS[0].rect;
  tap(Math.round(row0.x + row0.w / 2), Math.round(row0.y + row0.h / 2));
  for (let i = 0; i < 40 && ds().rop3StartReady !== '1'; i += 1) {
    await flushFrames(1);
    await settle(20);
  }
}

test('S19-05: RestartSaved OK reserves loader 3 only; scene 0 waits for the next timer callback', async () => {
  await reachStartMenu();
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled, so keys reach StartMenu_KeyPressed');
  assert.equal(ds().rop3TitlePhase, 'start');
  assert.equal(ds().rop3State, 'title');
  assert.equal(ds().rop3SaveError, undefined, 'the seeded trio decoded for the start menu');

  // A stored run opens the cursor on row 1 (continue). Up selects row 0 (restart confirm).
  key('ArrowUp');
  assert.equal(ds().rop3TitleSel, '0', 'row 0 is the restart confirm, not a direct new game');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', 'RestartMenu opens on 아니오');

  // Restart 예 opens RestartQ (still a yes/no, cursor back on 아니오). RestartQ 예 writes loadDataType(2).
  key('ArrowLeft');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', `RestartQ: ${ds().rop3TitleEvent ?? ''} ${ds().rop3TitleError ?? ''}`);
  const before = store.get('roomofprey3.save.run');
  key('ArrowLeft');
  key('Enter');
  const where = {
    phase: ds().rop3TitlePhase, event: ds().rop3TitleEvent,
    state: ds().rop3State, host: ds().rop3HostError, save: ds().rop3SaveError,
    titleErr: ds().rop3TitleError,
  };
  assert.equal(ds().rop3TitlePhase, 'message', `RestartSaved result card: ${JSON.stringify(where)}`);
  assert.notEqual(store.get('roomofprey3.save.run'), before, 'GameData_loadDataType(2) rewrote the trio inside the yes answer');
  assert.equal(ds().rop3State, 'title', 'the result card is still the title frame');
  assert.equal(ds().rop3HostError, undefined);

  // RestartSaved_KeyPressed @0x8e380: LoadFrame_setLoadWhat(3) only. No scene until the next timer callback.
  key('Enter');
  const until = Date.now() + 1500;
  while (Date.now() < until) await settle(25);
  assert.equal(ds().rop3State, 'title', 'the result OK does not enter scene 0; LoadFrame_Process has not run');
  assert.equal(ds().rop3VmState, 'title');
  assert.equal(ds().rop3DialogueText, undefined, 'the opening has painted nothing');
  assert.equal(ds().rop3HostError, undefined);

  let frames = 0;
  while (ds().rop3State === 'title' && frames < 6) {
    await flushFrames(1);
    frames += 1;
    const until2 = Date.now() + 1500;
    while (ds().rop3State === 'title' && Date.now() < until2) await settle(10);
  }
  assert.equal(ds().rop3State, 'wait:delay', 'the first timer callback runs the opening entry script up to its first yield');
  assert.equal(frames, 1, 'the opening starts on the very next timer callback (no extra initial frame)');
  assert.equal(ds().rop3HostError, undefined);
});
