/** GAME-PACK 4 (RoP4) audio-host proofs (node only — no browser, no images).
 *
 * Proves the host that turns the VM's recorded effects into staged-track
 * playback: op108 100-restore replays the previous BGM (never track 100),
 * any negative stops, BGM/SFX resolve through their own disjoint bases, and
 * unstaged/out-of-range ids fail closed (skip descriptors, never throws into
 * the game loop). The native bases are cross-checked read-only against the
 * sibling-owned `src/resources/rop4/audio.js` so a drift fails loudly.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP4_AUDIO_BGM_BASE,
  ROP4_AUDIO_SFX_BASE,
  ROP4_AUDIO_BGM_MAX,
  ROP4_AUDIO_SFX_MAX,
  ROP4_AUDIO_BGM_RESTORE,
  ROP4_OPTION_BGM_FS_OFFSET,
  ROP4_OPTION_SFX_FS_OFFSET,
  ROP4_OPTION_BGM_REC_OFFSET,
  ROP4_OPTION_SFX_REC_OFFSET,
  ROP4_OPTION_SOUND_DEFAULT,
  resolveRoP4BgmId,
  resolveRoP4SfxId,
  createRoP4AudioHost,
  createRoP4AudioPlayer,
  isRoP4AutoplayBlock,
} from '../src/render/rop4/audio-host.js';
import {
  ROP4_BGM_ASSET_BASE,
  ROP4_BGM_ID_MAX,
  ROP4_SFX_ASSET_BASE,
  ROP4_SFX_ID_MAX,
  ROP4_BGM_RESTORE_ID,
} from '../src/resources/rop4/audio.js';

/** Staged-track stand-in: bgm 6 -> df1602_0, sfx 32 -> df1650_0. */
function fakeTracks() {
  return [
    { assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'e757cc27' } },
    { assetId: 1613, record: 'df1613_0', kind: 'bgm', index: 17, vfs: { hash: 'e7585cc9' } },
    { assetId: 1600, record: 'df1600_0', kind: 'bgm', index: 4, vfs: { hash: 'fake04' } },
    { assetId: 1650, record: 'df1650_0', kind: 'sfx', index: 32, vfs: { hash: 'fake32' } },
  ];
}

const fakeSrcFor = (track) => `/assets4/audio/${track.vfs.hash}.ogg`;

function fakeAudioElement() {
  return {
    src: '',
    currentTime: 0,
    paused: true,
    volume: 1,
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; delete this[k]; },
    remove() { this.removed = true; },
    pause() { this.paused = true; },
    load() {},
    play() { this.paused = false; return Promise.resolve(); },
  };
}

test('rop4 audio host: native bases match the sibling decoder (read-only)', () => {
  assert.equal(ROP4_AUDIO_BGM_BASE, ROP4_BGM_ASSET_BASE);
  assert.equal(ROP4_AUDIO_BGM_MAX, ROP4_BGM_ID_MAX);
  assert.equal(ROP4_AUDIO_SFX_BASE, ROP4_SFX_ASSET_BASE);
  assert.equal(ROP4_AUDIO_SFX_MAX, ROP4_SFX_ID_MAX);
  assert.equal(ROP4_AUDIO_BGM_RESTORE, ROP4_BGM_RESTORE_ID);
  assert.equal(ROP4_AUDIO_BGM_BASE, 0x63c);
  assert.equal(ROP4_AUDIO_SFX_BASE, 0x652);
});

test('rop4 audio host: op108 arms — 100 restores, negative stops, else id+0x63c', () => {
  assert.deepEqual(resolveRoP4BgmId(100), { mode: 'restore', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(-1), { mode: 'stop', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(-128), { mode: 'stop', assetId: null, reason: null });
  assert.deepEqual(resolveRoP4BgmId(0), { mode: 'play', assetId: 1596, reason: null });
  assert.deepEqual(resolveRoP4BgmId(6), { mode: 'play', assetId: 1602, reason: null });
  assert.deepEqual(resolveRoP4BgmId(21), { mode: 'play', assetId: 1617, reason: null });
  assert.equal(resolveRoP4BgmId(22).mode, 'skip');
  assert.equal(resolveRoP4BgmId(127).mode, 'skip');
});

test('rop4 audio host: op109 resolves only inside the SFX namespace', () => {
  assert.deepEqual(resolveRoP4SfxId(1618), { assetId: 1618, reason: null });
  assert.deepEqual(resolveRoP4SfxId(1650), { assetId: 1650, reason: null });
  assert.deepEqual(resolveRoP4SfxId(1682), { assetId: 1682, reason: null });
  // BGM assets are NOT valid SFX (namespace split, shared numerals aside).
  assert.equal(resolveRoP4SfxId(1596).assetId, null);
  assert.equal(resolveRoP4SfxId(1617).assetId, null);
  assert.equal(resolveRoP4SfxId(1683).assetId, null);
});

test('rop4 audio host: numerals resolve per-namespace, never bare', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [bgm, sfx] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(bgm.action, 'play');
  assert.equal(bgm.assetId, 1602);
  assert.equal(bgm.record, 'df1602_0');
  assert.equal(bgm.src, '/assets4/audio/e757cc27.ogg');
  // Reversed loop policy: the BGM arm always passes loop = 1 to mdaPlay
  // (`mov r2,#1 @0xc9688` -> `@0xc94fc`); SFX passes 0 (`@0xc9644`).
  assert.equal(bgm.loop, true);
  assert.equal(sfx.action, 'play');
  assert.equal(sfx.byte, 32);
  assert.equal(sfx.assetId, 1650);
  assert.equal(sfx.record, 'df1650_0');
  assert.equal(sfx.loop, false);
});

test('rop4 audio host: 100 restores the scene default, not the last played track', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  // Scene default is 4 (mirrors the `Map::LoadSceneInfo @0xab47c` write);
  // the script plays 6. Restore must play 4, never 6 and never track 100.
  host.setSceneDefaultBgm(4);
  const [played] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(played.action, 'play');
  assert.equal(played.bgmId, 6);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 4);
  assert.equal(restored.assetId, 1600);
  assert.equal(restored.via, 'restore');
  assert.equal(restored.loop, true);
});

test('rop4 audio host: 100 on a 0xFF scene default stops (native read-back as -1)', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setSceneDefaultBgm(0xff);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'stop');
  assert.equal(restored.via, 'restore-default-none');
});

test('rop4 audio host: restore with no scene entered is a silent no-op', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'none');
  assert.equal(restored.reason, 'restore-unknown-default');
});

test('rop4 audio host: a stop does not clear the restore target', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  // Native: the `@0x83570` strb writes the stop to `[EventMgr+#7]`, but the
  // restore source `[[#0x9c]+2]` is written only at `@0xab47c` on scene
  // load — so 100 after a stop still plays the scene default (4), which
  // the last-played guess (6) would have gotten wrong.
  host.setSceneDefaultBgm(4);
  host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  const [stop, soundStop] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
    { type: 'soundStop', mapId: 163, opcode: 39, operands: [], via: 'StopSound' },
  ]);
  assert.equal(stop.action, 'stop');
  assert.equal(soundStop.action, 'stop');
  assert.equal(soundStop.via, 'soundStop');
  assert.equal(host.currentBgm, null);
  assert.equal(host.sceneDefaultBgm, 4);
  const [restored] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 4);
  assert.equal(restored.via, 'restore');
});

test('rop4 audio host: scene-default feed validates u8 and bgm 17 loops like any BGM', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.throws(() => host.setSceneDefaultBgm(256), /u8/);
  assert.throws(() => host.setSceneDefaultBgm(-1), /u8/);
  // df1613_0 is bgm 17: inside `IsBGSound` (17 <= 0x15 @0xc90e0), so it
  // plays and loops through the BGM arm with no exception.
  const [sting] = host.consumeEffects([
    { type: 'bgm', mapId: 475, opcode: 108, operands: [17], bgmId: 17, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(sting.action, 'play');
  assert.equal(sting.assetId, 1613);
  assert.equal(sting.record, 'df1613_0');
  assert.equal(sting.loop, true);
});

test('rop4 audio host: unstaged tracks fail closed, never throw', () => {
  const host = createRoP4AudioHost({ tracks: [], srcFor: fakeSrcFor });
  const [bgm, sfx] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(bgm.action, 'skip');
  assert.equal(bgm.reason, 'unstaged');
  assert.equal(sfx.action, 'skip');
  assert.equal(sfx.reason, 'unstaged');
});

test('rop4 audio host: scene-163 entry order (stop, play 6, sfx 32)', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const out = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.deepEqual(out.map((d) => d.action), ['stop', 'play', 'play']);
  assert.equal(host.currentBgm, 6);
});

test('rop4 audio player: BGM replace + SFX one-shot + autoplay retry', async () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  assert.equal(player.snapshot().liveBgm, true);
  // Reversed loop policy (mdaPlay r1 = 1 on the BGM arm @0xc94fc): the
  // element itself loops.
  assert.equal(made[0].loop, true);
  // Same-src replay restarts (native rebuilds the clip): a new element.
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(made.length, 2);
  assert.equal(made[0].removed, true);
  assert.equal(made[1].loop, true);
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(made[2].loop, false);
  assert.equal(player.snapshot().playedSfx, 1);
  assert.equal(player.snapshot().lastSfx.byte, 32);
  assert.equal(player.snapshot().liveSfx, true);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'stop' }), 'stopped');
  assert.equal(player.snapshot().liveBgm, false);

  // Autoplay block settles flagged and retries from the gesture.
  const blockedEl = fakeAudioElement();
  const err = new Error('play() failed because the user didn\'t interact');
  err.name = 'NotAllowedError';
  blockedEl.play = () => Promise.reject(err);
  const player2 = createRoP4AudioPlayer({ createAudio: (src) => { blockedEl.src = src; return blockedEl; } });
  assert.equal(player2.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg' }), 'pending');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(player2.snapshot().blocked, true);
  blockedEl.play = function play() { this.paused = false; return Promise.resolve(); };
  assert.equal(player2.retryBlocked(), 'pending');
  assert.equal(isRoP4AutoplayBlock(err), true);
  assert.equal(isRoP4AutoplayBlock(new Error('decode failed')), false);
});

test('rop4 audio player: one effect voice — a new SFX cuts the previous, never overlaps', () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  // Reversed overlap policy: the native effect arm stops the effect slot
  // (`SM_StopEffectSound @0xc9514`) before every effect play
  // (`SM_PlayEffSound @0xc9444`) — last-wins, never overlapping.
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 0, src: '/assets4/audio/fake00.ogg', loop: false }), 'pending');
  assert.equal(made.length, 2);
  assert.equal(made[0].removed, true, 'the previous one-shot is released before the new play');
  assert.equal(made[0].paused, true, 'the cut voice is paused, never left playing underneath');
  assert.equal(made[1].removed, undefined, 'the new voice owns the slot');
  assert.equal(made[1].loop, false, 'the SFX arm always passes loop = 0 (mov r2,#0 @0xc9644)');
  assert.equal(player.snapshot().playedSfx, 2);
  assert.equal(player.snapshot().lastSfx.byte, 0);
  assert.equal(player.snapshot().liveSfx, true);
});

test('rop4 audio player: SFX never touch the BGM element (no stop on the effect arm)', () => {
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  const bgmEl = made[0];
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 0, src: '/assets4/audio/fake00.ogg', loop: false }), 'pending');
  assert.equal(bgmEl.removed, undefined, 'effect plays never release the BGM element (no SM_StopBgmSound on the effect arm)');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  assert.equal(player.snapshot().liveBgm, true);
  assert.equal(player.snapshot().liveSfx, true, 'both voices hold their own slot independently');
});

test('rop4 audio host: option bytes default on (native FS_OptSetFirstValue)', () => {
  // Reversed defaults: `[FS+#0x13] := 1 @0x8e470` (BGM), `[FS+#0x14] := 1
  // @0x8e474` (SFX); boot mirror `@0x98ce4/@0x98ce8`.
  assert.equal(ROP4_OPTION_BGM_FS_OFFSET, 0x13);
  assert.equal(ROP4_OPTION_SFX_FS_OFFSET, 0x14);
  assert.equal(ROP4_OPTION_BGM_REC_OFFSET, 0x01);
  assert.equal(ROP4_OPTION_SFX_REC_OFFSET, 0x02);
  assert.equal(ROP4_OPTION_SOUND_DEFAULT, 1);
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.equal(host.bgmOption, 1);
  assert.equal(host.sfxOption, 1);
  assert.deepEqual(host.setOptionBytes({ bgm: 0, sfx: 0 }), { bgm: 0, sfx: 0 });
  assert.equal(host.bgmOption, 0);
  assert.equal(host.sfxOption, 0);
  assert.deepEqual(host.setOptionBytes({}), { bgm: 1, sfx: 1 });
  assert.throws(() => host.setOptionBytes({ bgm: 256 }), /u8/);
  assert.throws(() => host.setOptionBytes({ sfx: -1 }), /u8/);
});

test('rop4 audio host: BGM option 0 drops plays/restores but never stops', () => {
  // Native: `PlaySound` gate `@0xc9594` + `SM_PlayBgmSound` 0-skip
  // `@0xc94c8`; the store-only `@0xc94d4` arm still records id/active.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setSceneDefaultBgm(4);
  host.setOptionBytes({ bgm: 0, sfx: 1 });
  const [muted] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(muted.action, 'none');
  assert.equal(muted.reason, 'muted-by-option');
  assert.equal(host.currentBgm, 6, 'the @0xc94d4 state store still records the id, silently');
  const [mutedRestore] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [100], bgmId: 100, mode: 'restore', via: 'SetPlayBg' },
  ]);
  assert.equal(mutedRestore.action, 'none');
  assert.equal(mutedRestore.reason, 'muted-by-option');
  assert.equal(host.currentBgm, 4);
  // Stops have no gate (`StopSound @0xc9570` is a bare branch): they work muted.
  const [stop] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
  ]);
  assert.equal(stop.action, 'stop');
  assert.equal(host.currentBgm, null);
  // Re-enable: the same effect plays again (no feed staleness).
  host.setOptionBytes({ bgm: 1, sfx: 1 });
  const [replay] = host.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(replay.action, 'play');
  assert.equal(replay.assetId, 1602);
});

test('rop4 audio host: SFX option 0 drops effects without cutting the voice', () => {
  // Native: `PlaySound` gate `@0xc95ac` beq `@0xc95fc` -> `IsEffSound` ->
  // return `@0xc95dc` runs BEFORE `SM_StopEffectSound` — a muted effect
  // neither plays nor cuts its predecessor.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.setOptionBytes({ bgm: 1, sfx: 0 });
  const [muted] = host.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(muted.action, 'skip');
  assert.equal(muted.reason, 'muted-by-option');
  host.setOptionBytes({ bgm: 1, sfx: 1 });
  const [replay] = host.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [32], soundId: 1650, via: 'PlaySound' },
  ]);
  assert.equal(replay.action, 'play');
  assert.equal(replay.assetId, 1650);
});

test('rop4 audio player: muted descriptors create no element; live ones stay full volume', () => {
  // The byte->gain curve is kernel-side (mdaClipSetVolume @0xd90f0 ->
  // CallStaticVoidMethod @0xdc9f8), so the port applies the mute gates and
  // keeps full volume instead of inventing a 20/100 element scale.
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  assert.equal(player.playBgm({ kind: 'bgm', action: 'none', bgmId: 6, reason: 'muted-by-option' }), 'none');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'skip', soundId: 1650, reason: 'muted-by-option' }), 'skip');
  assert.equal(made.length, 0, 'a non-default (muted) option value creates no element at all');
  assert.equal(player.snapshot().liveBgm, false);
  assert.equal(player.snapshot().liveSfx, false);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/e757cc27.ogg', loop: true }), 'pending');
  assert.equal(made[0].volume, 1, 'no invented curve: the on-state element keeps full volume');
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 32, src: '/assets4/audio/fake32.ogg', loop: false }), 'pending');
  assert.equal(made[1].volume, 1, 'SFX likewise keeps full volume when enabled');
  // The native mute gate returns before SM_StopEffectSound: a muted effect
  // must not cut the live voice either.
  assert.equal(player.playSfx({ kind: 'sfx', action: 'skip', soundId: 1650, reason: 'muted-by-option' }), 'skip');
  assert.equal(made.length, 2, 'the muted effect releases nothing');
  assert.equal(made[1].removed, undefined, 'the live voice survives the muted effect');
  assert.equal(player.snapshot().liveSfx, true);
});
