/** Pack-4 native parity (host level, `[rop4-parity-saves]`): the in-game FLOWS the save/lifecycle audit rewrote.
 *
 *  1. The DEATH ROLL (op26): `LoadGameOver @0x80f6c` .. `DrawGameOver @0x81864` .. `FreeGameOver @0x809a0`
 *     is a NON-INTERACTIVE 68-pump cutscene (a tap is swallowed; the hold releases itself when the column
 *     counter passes 3, `@0x8196c`), then the chunk continues into op111 -> QuickSave mode 2.
 *  2. op23 / op111 -> QuickSave mode 2 (`FS_SaveDataType(3) @0xc5f1c`): the Common + K records are written.
 *  3. Lifecycle: `pauseClet @0x3caa0` -> the CURRENT frame's Pause (`GameFrame::Pause @0x976dc`): idle map
 *     (state 3) opens the system menu, a running script (state 2) only pauses the clips, the system menu
 *     (state 4) does nothing; the in-game sub-frames stop the BGM and restart it on resume.
 *  4. The option write keeps the stored Common (only the option row changes).
 *
 *  One app instance per file (module state); the scenarios run in order on the same live game.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { ROP4_PROFILE_FORMAT } from '../src/game/rop4/save4.js';
import { encodeCommon4, decodeCommon4 } from '../src/game/rop4/common4.js';
import { ROP4_GAMEOVER_PUMPS } from '../src/render/rop4/gameover.js';

const env = await bootHost({});
const { canvas, store } = env;
const boot = () => env.boot();
const host = () => env.host();

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: special.get(id) ?? '11' });
  return chunks;
}
function craftMap(id, chunks, strings = { count: 0, entries: [] }) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: { count: chunks.length, chunks: chunks.map((_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings,
  };
}
function park(map) {
  const s = boot().session;
  s.funcQueue.length = 0;
  s.wait = null;
  s.pendingRequest = null;
  s.pendingMapId = null;
  s.game.menuByte4 = 2;
  s.mapsById.set(map.id, map);
  s.loadMap(map.id);
}

// The QuickSave frame answers the dismiss tap with its own close animation (QuickSave::Process, one step per frame): the pump runs the
// frames and the chunk resumes (op36 tail) once the machine quits.
async function dismissQuickSave(s) {
  for (let i = 0; i < 400 && s.game.menuByte4 !== 1; i += 1) {
    host().surfaceTick(1);
    await settle(2);
  }
}

test('boot into a live game', async () => {
  await env.enterGame({ mode: 'new', slot: 1 });
  assert.equal(canvas.dataset.rop4Phase, 'game');
});

test('the death roll is a 68-pump non-interactive cutscene that frees itself, then op111 runs QuickSave mode 2', async () => {
  const s = boot().session;
  // op26 (1a) -> op111 ending 1 (6f01) -> op36(1) tail (2401)
  park(craftMap(160, inertFuncChunks(4, new Map([[0, '1a6f012401']]))));
  assert.equal(s.wait, 'gameover', 'loadMap parks on the op26 hold');
  // Record every distinct roll counter the pump publishes (column:frame:pumps).
  // The final counter and completion marker change in the same pump. The
  // completion waiter can stop polling before it samples the terminal counter,
  // aborting this shared game's later save/lifecycle scenarios.
  // Observe real dataset writes synchronously without changing the host pump.
  const seen = [];
  const dataset = canvas.dataset;
  canvas.dataset = new Proxy(dataset, {
    set(target, key, value) {
      if (key === 'rop4GameoverRoll' && seen.at(-1) !== value) seen.push(value);
      return Reflect.set(target, key, value);
    },
  });
  let swallowed = false;
  try {
    host().syncSurfaces({});
    await waitFor(() => canvas.dataset.rop4Gameover !== undefined, 'the roll mounted');
    // A tap mid-roll is swallowed (key releases swallow, MovieSkip refuses op26, no touch arm).
    await waitFor(() => canvas.dataset.rop4GameoverRoll !== undefined, 'the first pump');
    canvas.firePointer('pointerdown', 200, 120);
    canvas.firePointer('pointerup', 200, 120);
    await settle(5);
    swallowed = s.wait === 'gameover' && canvas.dataset.rop4Gameover !== undefined;
    assert.equal(swallowed, true, 'the tap did not release the death roll');
    await waitFor(() => s.wait === 'quicksave' || canvas.dataset.rop4Gameover === undefined, 'the roll freed itself', 30000);
  } finally { canvas.dataset = dataset; }
  const pumps = seen.map((v) => Number(v.split(':')[2]));
  assert.equal(pumps[pumps.length - 1], ROP4_GAMEOVER_PUMPS, 'exactly 68 pumps (7+16+40+5 sequences)');
  assert.equal(pumps.every((p, i) => i === 0 || p === pumps[i - 1] + 1), true, 'one pump per host frame, no skips or repeats');
  const columns = new Set(seen.map((v) => Number(v.split(':')[0])));
  assert.deepEqual([...columns].sort(), [0, 1, 2, 3, 4].filter((c) => columns.has(c)), 'columns roll in order');
  // FreeGameOver released the op26 hold: the chunk resumed into op111 (QuickSave mode 2)
  await waitFor(() => s.wait === 'quicksave', 'op111 handed the frame to QuickSave');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
  assert.equal(host().quickSaveOpen().mode, 2);
  await host().quickSavePump(2);
  const profile = JSON.parse(store.get('roomofprey4.profile'));
  assert.equal(profile.common.length, 106);
  // ending 1 = byte 0, shift 2*(3-(1&3)) = 4 (the 2-bit MSB field); op111 stores 1 (newly unlocked)
  assert.equal((decodeCommon4(profile.common).endings[0] >> 4) & 3, 1, 'ending 1 latched in the Common record');
  // dismiss: release continues the chunk (op36 tail)
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await settle(30);
  await dismissQuickSave(s);
  assert.equal(s.game.menuByte4, 1, 'the op36 tail ran after QuickSave quit');
});

test('the staff roll (op43) runs on the pump, a tap is only KeyStaff (never a release), and it frees itself at the threshold', async () => {
  const s = boot().session;
  // op43 (2b) -> op111 ending 35 (6f23) -> op36(1) tail (2401): the shipped bank-455 shape
  park(craftMap(162, inertFuncChunks(4, new Map([[0, '2b6f232401']]))));
  assert.equal(s.wait, 'credits', 'loadMap parks on the op43 roll');
  assert.equal(s.game.staffBusy4, 1, 'LoadStaff armed the staff-busy hold');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Credits !== undefined, 'the roll mounted');
  const meta = JSON.parse(canvas.dataset.rop4Credits);
  assert.equal(meta.lineCount, 192, 'the real EFont::GetLineCount of string 235');
  assert.equal(meta.threshold, 1102, 'sdiv(16*192 + 240 - 5, 3) on the 360x240 camera frame');
  const rollAt = () => canvas.dataset.rop4CreditsRoll?.split(':').map(Number) ?? null;
  await waitFor(() => rollAt() !== null, 'the first DrawStaff frame');
  // a tap: KeyReleased -> KeyStaff, the NEXT frame is a 15 px / +5 counter step; the wait never releases
  const before = rollAt();
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await settle(5);
  assert.equal(canvas.dataset.rop4TapDispatch, 'keystaff:43');
  assert.equal(s.wait, 'credits', 'a tap does not release the roll (the instant skip was non-native)');
  await waitFor(() => rollAt()[0] > before[0] + 1, 'frames after the tap');
  assert.equal(s.wait, 'credits');
  // run the rest of the roll synchronously through the pump seam: it frees itself at counter >= threshold
  host().surfaceTick(1300);
  await waitFor(() => s.wait === 'quicksave', 'FreeStaff resumed the chunk into op111 (QuickSave mode 2)');
  assert.equal(s.game.staffBusy4, 0, 'FreeStaff cleared the hold');
  assert.ok(s.effects.some((e) => e?.type === 'creditsFree'));
  assert.equal(canvas.dataset.rop4Credits, undefined, 'the roll unmounted');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
  await host().quickSavePump(2);
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await dismissQuickSave(s);
  assert.equal(s.game.menuByte4, 1, 'the op36 tail ran after QuickSave quit');
});

test('lifecycle: a running script (GameFrame state 2) pauses the clips only; the system menu is not opened', async () => {
  const s = boot().session;
  // op61 dialogue (3d 07 00) parks the script
  park(craftMap(161, inertFuncChunks(2, new Map([[0, '3d0700']])), { count: 1, entries: [{ id: 7, text: 'HELLO', hex: null }] }));
  assert.equal(s.wait, 'dialogue');
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, undefined, 'state 2 does not open the system menu (@0x976dc)');
  assert.equal(canvas.dataset.rop4Hidden, '1');
  host().onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
});

test('lifecycle: an idle map (state 3) opens the system menu on pause (SelectMenu(6,0) @0x97718); state 4 then does nothing', async () => {
  const s = boot().session;
  s.wait = null;
  s.funcQueue.length = 0;
  s.pendingRequest = null;
  s.pendingMapId = null;
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, 'open', 'the pause opened the system menu');
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'SelectMenu(6,..) StopSound');
  host().onShow();
  // paused idle room is state 4 by then: no resume, the BGM stays stopped until the menu back button
  assert.equal(canvas.dataset.rop4SystemMenu, 'open', 'resume does not close it');
  // a second pause with the menu up changes nothing
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, 'open');
  host().onShow();
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'state 4 resume has no SM_Resume / PlayGameBgMusic');
});

test('lifecycle: Inventory stops the BGM on pause and restarts the last request on resume (Inventory::Pause @0xa1ed0 / Resume @0xa1e9c)', async () => {
  // close the system menu the previous test left up
  delete canvas.dataset.rop4SystemMenu;
  const phaseBefore = canvas.dataset.rop4Phase;
  // the last op108 request the PlayGameBgMusic replay reads (`[EventMgr+7]`)
  boot().audioHost.consumeEffects([{ type: 'bgm', bgmId: 2 }]);
  canvas.dataset.rop4Phase = 'inventory'; // the phase the mounted native Inventory frame (frames/inventory.js, the top frame) publishes
  canvas.dataset.rop4AudioBgm = 'play:2';
  host().onHide();
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'Inventory::Pause = StopSound @0xa1ee8');
  host().onShow();
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'Resume = PlayGameBgMusic @0xa1eb4 (@0x945ec): the last requested track restarts');
  canvas.dataset.rop4Phase = phaseBefore;
});

test('lifecycle: the char menu pause is GameFrame::PlayTimePause only — the BGM keeps playing (CharMenu::Pause @0x50a6c / Resume @0x50a3c)', async () => {
  canvas.dataset.rop4Menu = 'open'; // the latch the char menu's open writes (CharMenu is a sub-frame)
  canvas.dataset.rop4AudioBgm = 'play:2';
  host().onHide();
  assert.equal(canvas.dataset.rop4Hidden, '1');
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'no StopSound / SM_Pause call in CharMenu::Pause (only PlayTimePause(1) @0x50a90)');
  host().onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'no PlayGameBgMusic / SM_Resume in CharMenu::Resume (only PlayTimePause(0) @0x50a60)');
  delete canvas.dataset.rop4Menu;
});

test('an option write keeps the stored Common (only the option row changes)', async () => {
  const before = JSON.parse(store.get('roomofprey4.profile'));
  assert.equal(before.common.length, 106);
  const row = boot().getOptions();
  const next = [...row];
  next[0] = next[0] === 0 ? 2 : 0;
  boot().setOptions(next);
  boot().saveOptionsProfile();
  const after = JSON.parse(store.get('roomofprey4.profile'));
  assert.deepEqual(after.common, before.common, 'FS_SaveOptionData writes only the option file (o_c)');
  assert.equal(after.options[0], next[0]);
  assert.equal(after.format, ROP4_PROFILE_FORMAT);
  void encodeCommon4;
});
