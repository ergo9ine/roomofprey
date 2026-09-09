/** Pack-4 QuickSave mode 0 on the live app host (startRoP4 on the DOM stub; P4-C03, P4-C02).
 *
 *  The page opens the native QuickSave frame (2,13) in mode 0, the NOW-PLAY slot save, from the side-bar quick-save ring
 *  (GameFrame comp 16): held in GameFrame state 3, its fill animation ends in UI_OnSpriteEndFrame(16, 2) @0x97088-@0x970b8
 *  ([_cVar+0x10] := 0, ChangeFrame(2, 0xd)), with no save-lock test of its own. QuickSave::Init @0xc6058 counts the save
 *  (gd+0x192c: `bls @0xc6190` @0xc6078, back to @0xc6080) and THEN, in mode 0, refuses while op36's save lock gd+0x187b is set
 *  (@0xc60c4-@0xc60f4: [+0x80] stays 0, getString(0x15) @0xc61e8); Process @0xc5fc0-@0xc5fe4 never reaches ProcessSave, so
 *  nothing is written.
 *
 *  The shell 저장 control is the page's stand-in for that ring (the original has no such widget): in GameFrame state 3 only
 *  (Touch_Proc @0x94cc8-@0x94cd0) it opens the same mode 0. Unlocked, ProcessSave @0xc5ed8 -> FS_SaveDataType(0) @0x8f0ac writes
 *  the first-save marker when missing, then FS_SaveGameData(nowPlay, 0) @0x8efc0: DGame + Item, K, Common, Costume, and no
 *  checkpoint copy (flag 0, @0x8effc); the done string is 0x12 / 0x13 / 0x14 by FS_GetNowPlaySlot (@0xc5f7c-@0xc5f90).
 *
 *  The ring's touch lifecycle (U-B05-1): GameFrame::Touch_Proc @0x94ca8 closes the GameImpl latches at every lift (a full hold,
 *  [+0x96] == 0x19, is cancelled with no room release, @0x94dac); the QuickSave frame takes every lift while it is up
 *  (QuickSave::Touch_Proc @0xc5aa8: the ring's own finger, [GF+0x95] == 2, only steps it to 3) and NormalSave_Free @0xc5964
 *  switches the ring off when it quits.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';
import { ROP4_COMMON_LAYOUT, ROP4_COUNTER_SAVE } from '../src/game/rop4/common4.js';
import { saveRoP4Profile } from '../src/game/rop4/save4.js';

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas, store } = env;
const boot = () => env.boot();
const host = () => env.host();
const hud = () => globalThis.document.getElementById('rop4-shell')._rop4Front.hud.frame;
const saveCount = () => boot().session.game.counterBytes4[ROP4_COUNTER_SAVE.index];
const changedKeys = (before) => [...new Set([...before.keys(), ...store.keys()])].filter((k) => before.get(k) !== store.get(k)).sort();

// Every value the page publishes on canvas.dataset.rop4QuickSave: `${mode}:open`, then `${mode}:state…:msg…` once per frame.
const trail = [];
{
  const dataset = canvas.dataset;
  canvas.dataset = new Proxy(dataset, {
    set(target, key, value) {
      if (key === 'rop4QuickSave' && trail.at(-1) !== value) trail.push(value);
      return Reflect.set(target, key, value);
    },
  });
}

test('Continue lands at room idle with the side bar up (GameFrame state 3) on play slot 0', async () => {
  await env.enterGame({ mode: 'load', slot: 1 }); // the stored run is at room idle (tests/helpers/rop4-idle-seed.js)
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  await waitFor(() => hud()?.state === 3, 'HUD state 3', 5000);
  assert.equal(boot().session.game.menuByte4, 0, 'the first room holds no op36 save lock');
  assert.equal(host().quickSaveOpen(), null);
});

const stored = (key) => (store.has(key) ? JSON.parse(store.get(key)) : null);
const popupGone = () => waitFor(() => host().quickSaveOpen() === null && hud()?.state === 3, 'the popup closed, room idle again', 10000);
const tapAt = async (x, y) => {
  canvas.firePointer('pointerdown', x, y);
  await settle(60);
  canvas.firePointer('pointerup', x, y);
  await settle(60);
};

test('shell 저장 at room idle: QuickSave mode 0 writes the FS_SaveDataType(0) cascade into the play slot, counts the save, 0x16 then 0x12', async () => {
  const s = boot().session;
  // B-S01 invariant: FS_SaveCommonDGameData copies gd+0x100 (11 bytes) verbatim (`mov r2,#0xb` @0x8e2ac, `add r1,r1,#0x100`
  // @0x8e2b8, memcpy @0x8e2c4): a stored field value 2 (0x80) never survives under a live value 1 (0x40), the save is no OR merge.
  const prior = new Array(0x6a).fill(0);
  prior[ROP4_COMMON_LAYOUT.endings.off] = 0x80;
  assert.equal(saveRoP4Profile(globalThis.localStorage, { endings: [0x80, ...new Array(10).fill(0)], options: [], common: prior }), true);
  s.profile.endings[0] = 0x40;
  const count0 = saveCount();
  const before = new Map(store);
  assert.equal(store.has('roomofprey4.save.first'), false, 'the seed holds no first-save marker');
  trail.length = 0;
  await env.click('저장');
  await waitFor(() => store.has('roomofprey4.save.kgame0'), 'the K record', 5000);
  assert.deepEqual(changedKeys(before), [
    'roomofprey4.profile', 'roomofprey4.save.costume', 'roomofprey4.save.first', 'roomofprey4.save.kgame0', 'roomofprey4.save.slot0',
  ], 'marker + DGame/Item + K + Common + Costume; no checkpoint copy (flag 0, @0x8effc), no Cash');
  assert.equal(saveCount(), count0 + 1, 'QuickSave::Init @0xc6198: gd+0x192c + 1');
  assert.equal(store.get('roomofprey4.save.first'), '0', 'FS_SaveFirstSave @0x8f0bc');
  assert.equal(stored('roomofprey4.save.slot0').checkpoint.mapId, s.mapId, 'the play slot (FS_GetNowPlaySlot = 0) holds the live room');
  assert.equal(stored('roomofprey4.save.kgame0').record.allClear192E, s.kgame4Record().allClear192E);
  const profile = stored('roomofprey4.profile');
  assert.equal(profile.common[ROP4_COMMON_LAYOUT.endings.off], 0x40, 'the ending lane verbatim (not 0xc0)');
  assert.equal(profile.endings[0], 0x40);
  assert.equal(profile.common[ROP4_COMMON_LAYOUT.counters.off + ROP4_COUNTER_SAVE.index], count0 + 1, 'Common +0x68 <- gd+0x192c');
  assert.equal(canvas.dataset.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0');
  assert.equal(canvas.dataset.rop4SaveHasRun, '1');
  assert.equal(canvas.dataset.rop4SaveError, undefined);
  assert.equal(trail[0], '0:open');
  assert.match(trail[1] ?? '', /^0:state2:mot\d:f\d+:t\d+:msg22$/, 'ProcessSave state 1 -> 2 under the 0x16 string (@0xc610c)');
  assert.ok(trail.some((v) => /^0:state3:.*:msg18$/.test(v)), `the write lands with 0x12 for slot 0 (@0xc5f70): ${JSON.stringify(trail.slice(0, 4))}`);
  await popupGone();
});

test('a second shell 저장 while the popup is up is ignored (the QuickSave frame owns the screen): one count, no error', async () => {
  const count0 = saveCount();
  await env.click('저장');
  await waitFor(() => host().quickSaveOpen() !== null, 'QuickSave open', 5000);
  await env.click('저장');
  await env.click('저장');
  assert.equal(saveCount(), count0 + 1);
  assert.equal(canvas.dataset.rop4SaveError, undefined);
  await popupGone();
});

test('shell 저장 outside GameFrame state 3 (the system menu, state 4) is refused: no popup, no count, no write', async () => {
  // SelectMenu(6, 1) refuses while [+0x94] > 0 (@0x972c4-@0x972cc); the page's holdState() set it to 8 while the popup covered the
  // room, and GameFrame::Process counts it down in state 3 (@0x96854)
  await waitFor(() => hud()?.state === 3 && hud().hold === 0, 'the non-key frames ran out', 5000);
  const m = hud().ui.collisionRect(12, 0); // SelectMenu(6, 1): the system menu
  await tapAt(m.x + (m.w >> 1), m.y + (m.h >> 1));
  await waitFor(() => hud().state === 4, 'state 4', 3000);
  const count0 = saveCount();
  const before = new Map(store);
  await env.click('저장');
  assert.equal(host().quickSaveOpen(), null, 'the ring is unreachable in state 4 (GameFrame::Touch_Proc @0x94cc8-@0x94cd0)');
  assert.equal(saveCount(), count0);
  assert.deepEqual(changedKeys(before), []);
  assert.match(canvas.dataset.rop4SaveError ?? '', /not in state 3/);
  await settle(500); // the panel's slide-in ends before its back button answers
  const b = hud().ui.collisionRect(17, 0);
  await tapAt(b.x + (b.w >> 1), b.y + (b.h >> 1));
  await waitFor(() => hud().state === 3, 'back to state 3', 5000);
});

const fe = () => globalThis.document.getElementById('rop4-shell')._rop4Front.fe;
const ringCentre = () => {
  const r = hud().ui.collisionRect(0x10, 0); // comp 16, the quick-save ring
  return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
};
const opens = () => trail.filter((v) => v.endsWith(':open')).length;

test('a 40 ms tap at the ring centre closes the latches at its lift: the ring never charges by itself afterwards', async () => {
  const s = boot().session;
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null, 'room idle', 5000);
  const count0 = saveCount();
  trail.length = 0;
  const { x, y } = ringCentre();
  canvas.firePointer('pointerdown', x, y);
  await settle(40);
  canvas.firePointer('pointerup', x, y);
  await settle(60);
  assert.deepEqual([fe().host.cVar.press.x, fe().host.cVar.release.x], [-1, -1], 'the lift ran Touch_InitTouchAll (the room arm @0x94d84)');
  assert.ok(hud().qhold < 0x19, 'a short press stays under the full count: an ordinary room tap');
  // the room tap dispatched what lies under the ring area (room 163: a dialogue); answer it back to room idle
  for (let i = 0; i < 60 && s.wait !== null; i += 1) {
    canvas.firePointer('pointerdown', 200, 200);
    await settle(60);
    canvas.firePointer('pointerup', 200, 200);
    await settle(250);
  }
  await waitFor(() => s.wait === null && hud()?.state === 3, 'room idle again', 10000);
  const count1 = hud().qhold;
  await settle(2500); // ~75 HUD frames with no finger: Touch_IsPressState @0x94d14 is false
  assert.equal(opens(), 0, 'no QuickSave opened');
  assert.equal(saveCount(), count0);
  assert.equal(hud().qhold, count1, 'no charge (and no reset: the room release arm runs no InitSaveFrame)');
});

test('a real ring hold saves once: QuickSave takes its lift ([GF+0x95] 2 -> 3, no room dispatch), NormalSave_Free switches it off, nothing re-fires', async () => {
  const s = boot().session;
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null && hud().quit === 0, 'room idle', 5000);
  const count0 = saveCount();
  const dispatch0 = canvas.dataset.rop4TapDispatch;
  trail.length = 0;
  const { x, y } = ringCentre();
  canvas.firePointer('pointerdown', x, y);
  await waitFor(() => host().quickSaveOpen()?.state === 3, 'the ring opened QuickSave mode 0 and wrote', 10000);
  assert.equal(hud().quit, 2, 'UI_OnSpriteEndFrame(16, 2) @0x97094');
  canvas.firePointer('pointerup', x, y);
  await settle(60);
  assert.equal(canvas.dataset.rop4Tap, `${x},${y}:quicksave-swallow`);
  assert.equal(hud().quit, 3, 'QuickSave::Touch_Proc @0xc5b0c-@0xc5b10');
  assert.notEqual(host().quickSaveOpen(), null, 'the swallowed lift does not quit');
  assert.equal(s.wait, null, 'no room dispatch');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatch0);
  assert.deepEqual([fe().host.cVar.press.x, fe().host.cVar.release.x], [-1, -1], 'Touch_InitTouchAll @0xc5b18');
  await waitFor(() => host().quickSaveOpen() === null, 'the popup runs out', 10000);
  assert.equal(hud().quit, 0, 'NormalSave_Free @0xc5980');
  assert.equal(hud().UI_GetComponentActivated(0x10), 0, 'comp 16 off (@0xc5998-@0xc599c)');
  await settle(2500);
  assert.equal(opens(), 1, 'exactly one QuickSave');
  assert.equal(saveCount(), count0 + 1);
});

test('shell 저장 under the op36 save lock: mode 0 counts the save, shows 0x15 and writes nothing; one touch closes it', async () => {
  const s = boot().session;
  s.game.menuByte4 = 1; // op36(1): `movne r1,#1` @0x8b7e4, `strb` gd+0x187b @0x8b7f4 (e.g. scene 156 F0)
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null, 'room idle', 5000);
  const count0 = saveCount();
  const before = new Map(store);
  trail.length = 0;
  await env.click('저장');
  await waitFor(() => host().quickSaveOpen() !== null, 'QuickSave open', 5000);
  const open = host().quickSaveOpen();
  assert.deepEqual([open.mode, open.state, open.msgId], [0, 0, 21], 'Init @0xc60f4 -> @0xc61e8');
  assert.equal(saveCount(), count0 + 1, 'the counter arm runs before the lock gate');
  await settle(300);
  assert.equal(host().quickSaveOpen()?.wrote ?? false, false);
  assert.deepEqual(changedKeys(before), [], 'no record written');
  assert.ok(trail.length > 1 && trail.slice(1).every((v) => /^0:state0:.*:msg21$/.test(v)), JSON.stringify(trail.slice(0, 4)));
  // QuickQuit's cannot-save arm (@0xc59cc-@0xc5a34) has no state gate: one touch release closes the popup
  await tapAt(200, 120);
  assert.equal(host().quickSaveOpen(), null);
  await waitFor(() => hud()?.state === 3, 'room idle again', 5000);
});

test('a locked room: every real ring hold opens exactly one refused QuickSave (0x15, counted, nothing written); its lift is swallowed', async () => {
  const s = boot().session;
  s.game.menuByte4 = 1; // op36(1): `movne r1,#1` @0x8b7e4, `strb` gd+0x187b @0x8b7f4 (e.g. scene 156 F0)
  for (let hold = 1; hold <= 2; hold += 1) {
    await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null && hud().quit === 0, `room idle (hold ${hold})`, 5000);
    const count0 = saveCount();
    const before = new Map(store);
    trail.length = 0;
    const { x, y } = ringCentre();
    canvas.firePointer('pointerdown', x, y); // GameFrame::Touch_Proc @0x94dcc: the held finger charges [+0x96] past 0x18, the ring fills
    await waitFor(() => host().quickSaveOpen() !== null, 'the ring opens the QuickSave frame', 10000);
    const open = host().quickSaveOpen();
    assert.deepEqual([open.mode, open.state, open.msgId], [0, 0, 21], 'Init: [+0x80] stays 0, getString(0x15) (@0xc60f4 -> @0xc61e8)');
    assert.equal(saveCount(), count0 + 1, 'the counter arm (@0xc6190-@0xc61d0) runs before the lock gate');
    canvas.firePointer('pointerup', x, y);
    await settle(60);
    assert.equal(canvas.dataset.rop4Tap, `${x},${y}:quicksave-swallow`, 'swallowed before the cannot-save arm could quit');
    assert.equal(host().quickSaveOpen()?.state, 0);
    assert.equal(s.wait, null, 'no room dispatch');
    await waitFor(() => host().quickSaveOpen() === null, 'the refused popup runs out', 10000);
    await settle(2500);
    assert.equal(opens(), 1, `exactly one refused popup for hold ${hold}`);
    assert.equal(saveCount(), count0 + 1);
    assert.deepEqual(changedKeys(before), [], 'no record written');
    assert.ok(trail.slice(1).every((v) => /^0:state0:.*:msg21$/.test(v)), JSON.stringify(trail.slice(0, 4)));
  }
});
