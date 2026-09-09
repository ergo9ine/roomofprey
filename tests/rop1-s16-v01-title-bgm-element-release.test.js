// S16-V01 / ROP1-B159: original clip-object leak in LoadBGMSound.
//
// Native (libroomofprey1.arm32): LoadBGMSound 0x5c8f4 creates a new
// MEDIAPLAYER clip (0x5c950 bl MC_mdaClipCreate) and stores it over the
// global _pBgmClip (0x5c95c-0x5c960) without freeing the previous clip.
// MenuFrame_SetElementFunc 0x51f24-0x51f30 reloads and plays BG08 on every
// install (title -> 게임시작 -> 취소, 도움말 -> close), so every return with a
// live clip leaks the old 32-byte struct, its handle block and the host
// Segment. MC_mdaClipFree 0x6424c is only reached from FreeBGMSound.
//
// The port's audio owner releases every replaced element (startBgm). This is
// the owner-approved improvement, recorded as ROP1-B159; the port must keep
// a single live title BGM element across those cycles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { titleHost, secondaryHost, flush } from './helpers/s07-title-bgm-hold.js';

test('ROP1-B159 (S16-V01): repeated 게임시작/취소 cycles keep one live BG08 element', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 1, 'one live title clip');
  assert.equal(h.state.plays.length, 1);

  for (let cycle = 0; cycle < 3; cycle++) {
    h.c.dispatchTitleKey('ok');
    assert.equal(h.menu.state.view, 'new', 'main row 0 enters the 게임시작 sub-menu');
    h.c.dispatchTitleKey('back');
    assert.equal(h.menu.state.view, 'main', 'CLR returns to the main menu');
    await flush();
  }

  assert.equal(h.state.players.length, 1,
    'MenuFrame_SetElementFunc 0x51f28 never replaced the live clip (Approved ROP1-B94); no second element exists');
  assert.equal(h.state.plays.length, 1, 'the live clip was never restarted');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('ROP1-B159 (S16-V01): 도움말 close keeps the live BG08 element', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 1);

  h.setNow(100060);
  h.c.secondaryKey('cancel'); // HelpMenu_KeyPressed 0x4a1b0 -> MenuFrame_SetElementFunc 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null, 'Help closed back to the main menu');
  assert.equal(h.state.players.length, 1,
    'the clip reload reuses the live BG08 element instead of leaking it');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('ROP1-B159 (S16-V01): a replaced clip element is released, never leaked', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  const first = h.state.players[0];
  assert.equal(first.src === '', false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');

  // The native overwrite path: a new LoadBGMSound clip replaces the old
  // _pBgmClip. The approved improvement releases the old element first.
  h.c.audioOwner.stopBgm();
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 2, 'a replacement element was prepared');
  assert.equal(first.src, '', 'the replaced element was released before the new clip started');
  assert.equal(h.state.players[1].src === '', false);
});
