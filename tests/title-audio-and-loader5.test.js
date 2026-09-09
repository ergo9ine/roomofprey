/** Title music clip + loader-5 credits return (R21/R22`.
 *
 * Native evidence: TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip
 * 8 (`mov r0,#8; bl SM_loadBgSoundClip`, sounding snd/_S_BG_08.ogg via
 * LoadBGMSound 0x5c8f4 over the GOT literal 0x6e918
 * 'snd/_S_BG_%02d.ogg'); TitleFrame_Render 0x5e124-0x5e130 plays it
 * with loop=1. TitleFrame_KeyPressed 0x5e208 stops sound, then
 * MenuFrame_SetElementFunc 0x51f24-0x51f30 reloads/restarts clip 8 on
 * the title->main handoff. Credits release (GameOver_StepRelease
 * 0x3def4 -> LoadFrame_setLoadWhat(5); LoadFrame_Initialize
 * 0x4d440-0x4d44c; LoadFrame_Finalize 0x4d674-0x4d688 ->
 * MenuFrame_SetElementFunc) enters the five-row main menu directly.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bgmName } from '../src/resources/assets.js';
import {
  TITLE_INPUT_GATE_MS,
  createNativeTitleMenu,
  keyForEvent,
} from '../src/ui/native-title-menu.js';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});

const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  return import('../src/app.js');
}

test('R21: splash and main both request BGM clip 8 (TitleFrame 0x5dd90 plays 8)', async () => {
  const { titleTrackKeyForView } = await importApp();
  assert.equal(titleTrackKeyForView('title'), 'bgm:8');
  assert.equal(titleTrackKeyForView('main'), 'bgm:8');
  // S16-01: MenuFrame_SetElementFunc 0x51f24-0x51f30 owns BG08 for every
  // pack-1 title view; NewGame_SetElementFunc 0x59ed4 and
  // NewGameSub_SetElementFunc 0x59554 install MainFrame_Null (no sound call).
  assert.equal(titleTrackKeyForView('new'), 'bgm:8');
  assert.equal(titleTrackKeyForView('confirm'), 'bgm:8');
  // Asset seam: clip 8 is snd/_S_BG_08.ogg (LoadBGMSound 0x5c8f4 over
  // the GOT literal 0x6e918 'snd/_S_BG_%02d.ogg').
  assert.equal(bgmName(8), 'snd/_S_BG_08.ogg');
});

test('R22: loader-5 destination is the main menu with clip 8, no extra tap', async () => {
  const { titleTrackKeyForView } = await importApp();
  // Post-credits state per LoadFrame_Finalize 0x4d674-0x4d688
  // (MenuFrame_SetElementFunc): the controller sits on the five-row
  // main menu directly. Dismissing the splash reaches it with one input,
  // and the requested track for that destination is clip 8.
  const dismissed = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  const result = dismissed.pressKey('ok');
  assert.equal(result.next.view, 'main');
  assert.deepEqual({ ...result.intent }, { type: 'title-dismissed' });
  assert.equal(titleTrackKeyForView(result.next.view), 'bgm:8');
  // The host's synthetic loader-5 entry (backToTitle({ mainMenu: true }))
  // bypasses the input gate: native installs MenuFrame directly via
  // LoadFrame_Finalize 0x4d674-0x4d688, never through the gated
  // TitleFrame_KeyPressed 0x5e1e8. A fresh controller is still gated
  // for real input, then enters main through the synthetic path.
  const fresh = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  assert.equal(fresh.pressKey('ok').next.view, 'title', 'real input inside the gate is inert');
  assert.equal(fresh.touch(120, 200).next.view, 'title', 'real touch inside the gate is inert');
  fresh.skipTitleGate();
  const entered = fresh.pressKey('ok');
  assert.equal(entered.next.view, 'main');
  assert.equal(titleTrackKeyForView(entered.next.view), 'bgm:8');
  // The handoff gate is the only wait: 10 x 50ms menu ticks
  // (TitleFrame_KeyPressed 0x5e1f0-0x5e204 over the HandsOnFrame_Finalize
  // 0x490a0-zeroed counter).
  assert.equal(TITLE_INPUT_GATE_MS, 500);
});

test('R48: title input inert inside the handoff gate, live after (key + touch)', () => {
  // HandsOnFrame_Finalize 0x490a0-0x490ac zeroes the counter after
  // installing TitleFrame; TitleFrame_KeyPressed 0x5e1f0-0x5e204 drops
  // everything while it is <= 9 (~10 x 50ms ticks). Touch shares the
  // gate via MainFrame_PressAnyPointOK 0x4daf0.
  let now = 1000;
  const gated = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 1000, now: () => now,
  });
  now = 1000 + TITLE_INPUT_GATE_MS - 1;
  assert.equal(gated.pressKey('ok').changed, false);
  assert.equal(gated.state.view, 'title');
  assert.equal(gated.touch(120, 200).changed, false);
  assert.equal(gated.state.view, 'title');
  now = 1000 + TITLE_INPUT_GATE_MS;
  assert.equal(gated.pressKey('ok').next.view, 'main');
  const touchGated = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 5000, now: () => 5000 + TITLE_INPUT_GATE_MS,
  });
  const touched = touchGated.touch(200, 350);
  assert.equal(touched.next.view, 'main');
  assert.deepEqual({ ...touched.intent }, { type: 'title-dismissed' });
});

test('R49: any non-chrome key dismisses the title; other views keep mappings', () => {
  // TitleFrame_KeyPressed 0x5e1e8 never compares the key code: after the
  // gate every key advances (0x5e208-0x5e230).
  assert.equal(keyForEvent({ key: '1' }), 'any');
  assert.equal(keyForEvent({ key: 'a' }), 'any');
  assert.equal(keyForEvent({ key: '*' }), 'any');
  assert.equal(keyForEvent({ key: 'ArrowUp' }), 'up');
  const open = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  const dismissed = open.pressKey('any');
  assert.equal(dismissed.next.view, 'main');
  assert.deepEqual({ ...dismissed.intent }, { type: 'title-dismissed' });
  // Elsewhere 'any' is inert (changed:false): exact mappings kept.
  const main = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  main.pressKey('ok');
  assert.equal(main.state.view, 'main');
  const dropped = main.pressKey('any');
  assert.equal(dropped.changed, false);
  assert.equal(dropped.intent, null);
  assert.equal(main.state.view, 'main');
});
