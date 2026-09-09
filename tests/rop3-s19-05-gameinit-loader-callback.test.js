/** S19-05 — the data-initialization result card only reserves LoadFrame 3.
 *
 *  Native InitComp_KeyPressed @0x8e314 accepts -16 / 0x35 / -5 (@0x8e328-@0x8e338)
 *  and then only `mov r0,#3; b LoadFrame_setLoadWhat` (@0x8e340-@0x8e348 -> @0x6d750).
 *  setLoadWhat stores loadWhat (@0x6d764), Initialize (@0x6d768) and SetElementFunc
 *  (@0x6d770: null keys + LoadFrame_Process). LoadFrame_Process @0x6d8cc case 3
 *  (@0x6d964 MainMenu_freeRes, @0x6d968 PlaytimeStart, @0x6d96c GameFrame_loadRes,
 *  then Finalize -> EventMgr_onMsgMapLoaded) is the FOLLOWING timer callback.
 *  GameData_loadDataType(3) already ran at the 예 answer, before this card opened.
 *
 *  Drive: the real src/app.js on the fake-DOM host. Reach the start menu, open
 *  row 4 (game init), answer 예, then OK the result card with no timer callback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host } from './helpers/rop3-host-boot.js';

const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, key, tap, store } = ctx;
const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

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

test('S19-05: InitComp OK reserves loader 3 only; scene 0 waits for the next timer callback', async () => {
  await reachStartMenu();
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled, so keys reach StartMenu_KeyPressed');
  assert.equal(ds().rop3TitlePhase, 'start');
  assert.equal(ds().rop3State, 'title');
  assert.equal(store.get('roomofprey3.save.run'), undefined, 'a fresh boot has no run envelope yet');

  // Cursor opens on row 0. Four downs land on row 4 (game init) without wrapping.
  for (let i = 0; i < 4; i += 1) key('ArrowDown');
  assert.equal(ds().rop3TitleSel, '4', 'the game-init row is the cursor');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', 'GameInit opens on 아니오');

  // Left toggles _isYesNoLSel onto 예; OK is choice 0 and runs loadDataType(3) before the card.
  const before = store.get('roomofprey3.save.run') ?? null;
  key('ArrowLeft');
  key('Enter');
  const where = {
    phase: ds().rop3TitlePhase, sel: ds().rop3TitleSel, event: ds().rop3TitleEvent,
    state: ds().rop3State, host: ds().rop3HostError, save: ds().rop3SaveError,
  };
  assert.equal(ds().rop3TitlePhase, 'message', `InitComp result card: ${JSON.stringify(where)}`);
  assert.ok(store.get('roomofprey3.save.run'), 'GameData_loadDataType(3) wrote the fresh trio inside the yes answer');
  assert.notEqual(store.get('roomofprey3.save.run'), before);
  assert.equal(ds().rop3State, 'title', 'the result card is still the title frame');
  assert.equal(ds().rop3HostError, undefined);

  // InitComp_KeyPressed @0x8e348: LoadFrame_setLoadWhat(3) only. No scene until the next timer callback.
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
