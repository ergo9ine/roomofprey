/** RoP3 audio adapter tests (WAVE-4D) — pure, headless, fail-closed.
 *
 * Pins the decision layer of src/ui/rop3/audio.js against guest3.arm32
 * (EventMgr_setPlayBg @0x45168 with the cmp #0x64 scene-default at 0x45170,
 * the <0 release tail 0x451d8->SM_ReleaseBgSnd @0x8a410, SM_CheckReloadBg
 * @0x8a068, SM_PlayBg(loop=1) @0x8a564, SM_loadBgSoundClip @0x8a7c8, the map
 * re-assert @0x4c448-0x4c44c, op-91/92 operand reads @0x45c14/@0x45c38) and
 * re-derives the served audio table from public/assets3/manifest.json on
 * every run. Intents are asserted as DATA; a fake player factory records
 * what the executor would have played — no DOM, no Web Audio.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  RoP3AudioError,
  advanceRoP3Audio,
  initialRoP3AudioState,
  validateRoP3AudioState,
  withBgmEnabled,
  resolveSceneMusic,
  signed8,
  bgmSrc,
  sfxSrc,
  BGM_RECORD_NAMES,
  SFX_RECORD_NAMES,
  BGM_TRACK_COUNT,
  SFX_TRACK_COUNT,
  BGM_ID_MAX,
  BGM_SCENE_DEFAULT,
  BGM_OP,
  SFX_OP,
  BGM_RELEASE_OP,
  HOST_CUES,
  createRoP3AudioAdapter,
} from '../src/ui/rop3/audio.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { ROP3_PACK } from '../src/game/registry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestFile = path.join(here, '..', 'public', 'assets3', 'manifest.json');
const audioDir = path.join(here, '..', 'public', 'assets3', 'audio');

/* ---------------------------------------------------------- served table -- */

test('rop3 served audio table matches public/assets3/manifest.json exactly, file-for-file', (t) => {
  if (!fs.existsSync(manifestFile)) { t.skip('assets3 not staged'); return; }
  const man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const bgm = man.audio.filter((a) => a.name.startsWith('snd/S_BG_')).sort((x, y) => x.name.localeCompare(y.name));
  const sfx = man.audio.filter((a) => a.name.startsWith('snd/S_EFF_')).sort((x, y) => x.name.localeCompare(y.name));
  assert.equal(bgm.length, BGM_TRACK_COUNT);
  assert.equal(sfx.length, SFX_TRACK_COUNT);
  bgm.forEach((a, i) => {
    assert.equal(a.name, `snd/S_BG_${String(i).padStart(2, '0')}.ogg`);
    assert.equal(BGM_RECORD_NAMES[i], a.name);
    assert.equal(bgmSrc(i), a.src);
    assert.ok(fs.existsSync(path.join(audioDir, path.basename(a.src))), `missing ${a.src}`);
  });
  sfx.forEach((a, i) => {
    assert.equal(a.name, `snd/S_EFF_${String(i).padStart(2, '0')}.ogg`);
    assert.equal(SFX_RECORD_NAMES[i], a.name);
    assert.equal(sfxSrc(i), a.src);
    assert.ok(fs.existsSync(path.join(audioDir, path.basename(a.src))), `missing ${a.src}`);
  });
  // registry grammar (src/game/registry.js — imported, never edited here)
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  assert.equal(ROP3_PACK.audio.pad, 2);
  assert.equal(ROP3_PACK.audio.extension, '.ogg');
  // out of range fails loud
  assert.throws(() => bgmSrc(16), RoP3AudioError);
  assert.throws(() => sfxSrc(SFX_TRACK_COUNT), RoP3AudioError);
});

/* -------------------------------------------------- opcode geometry pin -- */

test('rop3 audio opcodes are the renumbered RoP2 trio (91 set, 92 sfx, 28 release)', () => {
  assert.equal(BGM_OP, 91);
  assert.equal(SFX_OP, 92);
  assert.equal(BGM_RELEASE_OP, 28);
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0);
});

/* ------------------------------------------------- scene-music decisions -- */

test('resolveSceneMusic: SCR header byte 4, >=128 signs silent, 16..127 replays stale', () => {
  assert.deepEqual(resolveSceneMusic(255), { signedIdx: -1, trackId: null });
  assert.deepEqual(resolveSceneMusic(0), { signedIdx: 0, trackId: 0 });
  assert.deepEqual(resolveSceneMusic(15), { signedIdx: 15, trackId: 15 });
  assert.equal(resolveSceneMusic(128).signedIdx, -128);
  assert.equal(resolveSceneMusic(20).trackId, null);
  assert.throws(() => resolveSceneMusic(256), RoP3AudioError);
  assert.throws(() => resolveSceneMusic('2'), RoP3AudioError);
  assert.equal(signed8(0x82), -126);
});

/** The BGM decision table for REAL scenes (event stream -> intents). */
const run = (events) => {
  let s = initialRoP3AudioState();
  const all = [];
  for (const e of events) {
    const step = advanceRoP3Audio(s, e);
    s = step.state;
    all.push(...step.intents);
  }
  return { state: s, intents: all };
};

test('BGM decision table (scene entries, op 91/92/28, title/menu, reassert)', () => {
  // scene entry: header.music 5 -> play track 5, loop 1 (SM_PlayBg(1) @0x451a0)
  assert.deepEqual(run([{ type: 'map', music: 5 }]).intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  // silent scene (255 -> -1) with nothing playing -> release coalesces to nothing
  assert.deepEqual(run([{ type: 'map', music: 255 }]).intents, []);
  // playing then silent scene -> stop
  assert.deepEqual(run([{ type: 'map', music: 5 }, { type: 'map', music: 255 }]).intents,
    [{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }]);
  // same track twice -> CheckReloadBg @0x8a068 coalesce (no restart)
  assert.deepEqual(run([{ type: 'map', music: 5 }, { type: 'map', music: 5 }]).intents,
    [{ play: 'bgm', id: 5, loop: 1 }]);
  // bgmReassert after release (op28): the equal loaded latch makes
  // SM_CheckReloadBg @0x8a068 return 0, so EventMgr_setPlayBg @0x45168 (via the
  // map reassert @0x4c448) calls SM_PlayBg(1) WITHOUT reloading: PlayBgmSound
  // @0x8a4bc finds a null clip and only arms _bBgmPlaying/_currentBgmClipIdx.
  // The post-flush poll @0x7ea9c reloads; the next poll plays (S16-16).
  const reassertReleased = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
  ]);
  assert.deepEqual(reassertReleased.intents, [
    { play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' },
  ]);
  const reload = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
    { type: 'poll' },
  ]);
  assert.deepEqual(reload.intents, [{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }],
    'poll 1: res_loadBGMSound @0x8a7cc reloads, no play');
  const replayed = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
    { type: 'poll' },
    { type: 'poll' },
  ]);
  assert.deepEqual(replayed.intents, [
    { play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 5, loop: 1 },
  ], 'poll 2: PlayBgmSound on the reloaded clip starts it');
  // op91 with the 100 sentinel resolves to the SCENE default (cmp #0x64 @0x45170)
  const scene100 = run([{ type: 'map', music: 3 }, { type: 'opcode', opcode: 91, operand: 100 }]);
  assert.deepEqual(scene100.intents, [{ play: 'bgm', id: 3, loop: 1 }]);
  // op91 0xFF (=-1) releases (blt @0x4518c -> SM_ReleaseBgSnd @0x8a410)
  assert.deepEqual(run([{ type: 'map', music: 3 }, { type: 'opcode', opcode: 91, operand: 0xff }]).intents,
    [{ play: 'bgm', id: 3, loop: 1 }, { stop: 'bgm' }]);
  // op92 plays SFX, never loops; id 32 (S_EFF_32, the served top) is legal
  assert.deepEqual(run([{ type: 'opcode', opcode: 92, operand: 0 }]).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run([{ type: 'opcode', opcode: 92, operand: 32 }]).intents, [{ play: 'sfx', id: 32 }]);
  // op92 out of the served id space FAILS CLOSED (width/opcode regression guard)
  assert.throws(() => run([{ type: 'opcode', opcode: 92, operand: 33 }]), RoP3AudioError);
  assert.throws(() => run([{ type: 'opcode', opcode: 92, operand: 0x81 }]), RoP3AudioError); // -127
  // op28 with an operand is a shape error (FUNCTION_WIDTHS_ROP3[28] === 0)
  assert.throws(() => run([{ type: 'opcode', opcode: 28, operand: 1 }]), RoP3AudioError);
  // non-audio opcodes throw
  assert.throws(() => run([{ type: 'opcode', opcode: 37 }]), RoP3AudioError);
  // TITLE: enter plays track 0 (Title_SetElementFunc @0x3fb44 load clip 0), exit releases
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }]).intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }, { type: 'title', phase: 'exit' }]).intents,
    [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }]);
  // MAIN MENU open: nf3 @0x6d85c-@0x6d864 = load clip 0 + SM_PlayBg(1)
  assert.deepEqual(run([{ type: 'menu', menu: 'main', phase: 'open' }]).intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'menu', menu: 'main', phase: 'close' }]).intents, []);
  // GAMEOVER / CREDITS: no SoundMgr call at op18/@op96 sites — silence must NOT be forced
  const mood = run([{ type: 'map', music: 2 }, { type: 'gameover' }]);
  assert.deepEqual(mood.intents, [{ play: 'bgm', id: 2, loop: 1 }]);
  assert.deepEqual(run([{ type: 'map', music: 2 }, { type: 'staffRoll' }]).intents, [{ play: 'bgm', id: 2, loop: 1 }]);
  // MINIGAME enter/exit are audibly inert (room music keeps playing)
  assert.deepEqual(run([{ type: 'map', music: 2 }, { type: 'minigame', phase: 'enter' }, { type: 'minigame', phase: 'exit' }]).intents,
    [{ play: 'bgm', id: 2, loop: 1 }]);
  // host cues: ALL are SM_PlayEff(0,0) (opcodes.md step 10 popup family)
  assert.deepEqual({ ...HOST_CUES }, { eventPopup: 0, increaseItem: 0, itemAcquired: 0 });
  assert.deepEqual(run([{ type: 'cue', cue: 'itemAcquired' }]).intents, [{ play: 'sfx', id: 0 }]);
  assert.throws(() => run([{ type: 'cue', cue: 'menuPreview4' }]), RoP3AudioError); // never RoP1's id 4
  // unknown event type fails closed
  assert.throws(() => run([{ type: 'nonsense' }]), RoP3AudioError);
});

test('[SB-19] front menu pair: release = SM_ReleaseBgSnd, restore = the loaded-latch replay', () => {
  // Track 0 is loaded by the title entry (Title_SetElementFunc @0x3fb44);
  // a FRESH _iBgIdx == 0 with no clip would instead arm and defer to the
  // polls (SM_CheckReloadBg @0x8a068 == 0, PLAYBG on a null clip).
  const loaded = run([{ type: 'title', phase: 'enter' }, { type: 'menu', menu: 'front', phase: 'release' }]);
  assert.deepEqual(loaded.intents, [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }]);
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }, { type: 'menu', menu: 'front', phase: 'release' },
    { type: 'menu', menu: 'front', phase: 'restore' }]).intents,
  [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'menu', menu: 'front', phase: 'release' }, { type: 'menu', menu: 'front', phase: 'release' }]).intents, []);
  assert.throws(() => run([{ type: 'menu', menu: 'front', phase: 'close' }]), RoP3AudioError);
});

test('BGM option gate: turning it off never retroactively stops a live track, later requests are silent', () => {
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 4 }).state;
  assert.equal(s.playingBgmIdx, 4);
  s = withBgmEnabled(s, false);
  assert.equal(s.playingBgmIdx, 4); // the flag gates LOAD/PLAY; the stop paths are separate
  const step = advanceRoP3Audio(s, { type: 'map', music: 7 });
  assert.deepEqual(step.intents, []); // LoadBGMSound-style early return, latch NOT updated
  assert.equal(step.state.loadedBgmIdx, 4);
  assert.equal(step.state.requestedBgmIdx, 7);
  assert.throws(() => validateRoP3AudioState({ ...s, loadedBgmIdx: 99 }), RoP3AudioError);
  assert.throws(() => withBgmEnabled(s, 'yes'), RoP3AudioError);
});

/* ------------------------------------------------------------- executor -- */

function fakePlayers() {
  const made = [];
  const createPlayer = (src) => {
    const p = {
      src, loop: false, playing: false, released: false,
      play() { this.playing = true; made.push({ src, op: 'play' }); return Promise.resolve(); },
      pause() { this.playing = false; },
    };
    made.push({ src, op: 'create', player: p });
    return p;
  };
  return { made, createPlayer };
}

test('adapter executor: sole-player-owner mechanics (loop, release, overlap, gestures, dataset)', async () => {
  const flush = () => new Promise((r) => { setTimeout(r, 0); });
  const { createPlayer } = fakePlayers();
  const published = {};
  const adapter = createRoP3AudioAdapter({
    createPlayer,
    publish: (k, v) => { published[k] = v; },
  });
  adapter.mount();
  assert.equal(published.rop3AudioBgm, 'silent');

  const intents = adapter.handle({ type: 'map', music: 5 });
  assert.deepEqual(intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.equal(published.rop3AudioBgm, 'bgm:5');
  const bgmPlays = intents.length;
  assert.ok(bgmPlays === 1);
  // re-entering the SAME scene: reducer coalesces, zero new players
  assert.deepEqual(adapter.handle({ type: 'map', music: 5 }), []);

  // SFX overlaps and self-releases on ended
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  assert.equal(published.rop3AudioSfx, '1');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 2 });
  assert.equal(published.rop3AudioSfx, '2');

  // BGM switch releases the old player
  adapter.handle({ type: 'map', music: 8 });
  assert.equal(published.rop3AudioBgm, 'bgm:8');

  // status mirror
  const st = adapter.status();
  assert.equal(st.policy.playingBgmIdx, 8);
  assert.equal(st.sfxLive, 2);

  adapter.unmount();
  assert.equal(published.rop3AudioBgm, 'silent');
  assert.equal(published.rop3AudioSfx, '0');

  // autoplay-blocked retry through noteGesture
  const blocked = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src, loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  blocked.handle({ type: 'map', music: 1 });
  await flush(); // the rejection settles as a microtask before the latch is set
  assert.equal(blocked.status().blocked, 1);
  assert.equal(blocked.noteGesture(), true);
  assert.equal(blocked.status().bgmId, 1);

  // uniform lifecycle legs exist and are inert (host pump contract)
  const plain = createRoP3AudioAdapter({});
  for (const leg of ['tick', 'paint', 'handlePointer', 'handleClientPointer', 'handleKey', 'dismiss']) {
    assert.ok(leg in plain);
  }
  assert.equal(plain.tick(16), 0);
  assert.equal(plain.paint(), null);
  assert.equal(plain.dismiss(), false);
});

test('hand-built intents validate the same vocabulary (loop=1 bgm only, sfx 0..32)', () => {
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => null });
  assert.equal(adapter.playIntent({ play: 'sfx', id: 0 }), true); // null player -> published error, no throw
  assert.throws(() => adapter.playIntent({ play: 'bgm', id: 3, loop: 0 }), RoP3AudioError);
  assert.throws(() => adapter.playIntent({ stop: 'sfx' }), RoP3AudioError);
});

test('[P3-C49/AUD-04] StartMenu: OnMsgOpen releases, CLR restores the LOADED latch from the top', () => {
  const guest = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const u32 = (va) => guest.readUInt32LE(va);
  const branchTarget = (va) => {
    const w = u32(va);
    assert.equal((w & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (w & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // StartMenu_OnMsgOpen @0x8efd4: SM_ReleaseBgSnd @0x8a410 on BOTH arms (r0==0 @0x8efec, r0!=0 @0x8f054).
  assert.equal(branchTarget(0x8efec), 0x8a410, 'StartMenu_OnMsgOpen(0) bl SM_ReleaseBgSnd @0x8efec');
  assert.equal(branchTarget(0x8f054), 0x8a410, 'StartMenu_OnMsgOpen(1) bl SM_ReleaseBgSnd @0x8f054');
  // StartMenu_KeyPressed -16 @0x8ee64: SM_getPlayBgIdx -> SM_loadBgSoundClip -> SM_PlayBg(1) -> MainMenu_OnMsgOpen(0).
  assert.equal(u32(0x8ee64), 0xe3750010, 'StartMenu_KeyPressed: cmn r5, #16 @0x8ee64');
  assert.equal(branchTarget(0x8ee9c), 0x8a0dc, 'bl SM_getPlayBgIdx @0x8ee9c');
  assert.equal(branchTarget(0x8eea8), 0x8a7c8, 'bl SM_loadBgSoundClip @0x8eea8');
  assert.equal(u32(0x8eeac), 0xe3a00001, 'mov r0, #1 @0x8eeac');
  assert.equal(branchTarget(0x8eeb0), 0x8a564, 'bl SM_PlayBg @0x8eeb0');
  assert.equal(branchTarget(0x8eebc), 0x712e0, 'bl MainMenu_OnMsgOpen(0) @0x8eebc');

  // Reducer: main open -> start open -> start open (idempotent) -> start cancel
  const mainOpen = advanceRoP3Audio(initialRoP3AudioState(), { type: 'menu', menu: 'main', phase: 'open' });
  assert.deepEqual(mainOpen.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  const startOpen = advanceRoP3Audio(mainOpen.state, { type: 'menu', menu: 'start', phase: 'open' });
  assert.deepEqual(startOpen.intents, [{ stop: 'bgm' }]);
  assert.equal(startOpen.state.playingBgmIdx, null);
  assert.equal(startOpen.state.loadedBgmIdx, 0);
  const startAgain = advanceRoP3Audio(startOpen.state, { type: 'menu', menu: 'start', phase: 'open' });
  assert.deepEqual(startAgain.intents, []);
  const startCancel = advanceRoP3Audio(startAgain.state, { type: 'menu', menu: 'start', phase: 'cancel' });
  assert.deepEqual(startCancel.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(startCancel.state.requestedBgmIdx, -1, 'requestedBgmIdx (_iBgmIdx) is unchanged');
  assert.deepEqual(advanceRoP3Audio(withBgmEnabled(startAgain.state, false), { type: 'menu', menu: 'start', phase: 'cancel' }).intents, []);
  assert.throws(() => advanceRoP3Audio(startAgain.state, { type: 'menu', menu: 'start', phase: 'close' }), RoP3AudioError);

  // Executor: start cancel creates a fresh player and plays from the top
  const { made, createPlayer } = fakePlayers();
  const adapter = createRoP3AudioAdapter({ createPlayer, publish: () => {} });
  adapter.mount();
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().bgmId, 0);
  adapter.handle({ type: 'menu', menu: 'start', phase: 'open' });
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
  assert.equal(adapter.status().bgmId, 0);
  assert.equal(made.filter((m) => m.op === 'play').length, 2, 'second play() from a fresh player');

  // App seam: extract titleOnPhase from rop3Session and verify start/start-cancel/menu sequence
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
  let method = null;
  function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      for (const p of node.init.properties) {
        if (p.key?.name === 'titleOnPhase') method = appSrc.slice(...p.range);
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }
  walk(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(method, 'titleOnPhase in rop3Session');
  const log = [];
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3TitleObserved: null,
    rop3Host: { audio: { handle: (e) => log.push({ ...e }) } },
  });
  vm.runInContext(`globalThis.s = {${method}};`, ctx);
  for (const ph of ['title', 'menu', 'start', 'start-cancel', 'menu', 'exit', 'menu']) {
    ctx.s.titleOnPhase(ph);
  }
  assert.deepEqual(log, [
    { type: 'menu', menu: 'main', phase: 'open' },
    { type: 'menu', menu: 'start', phase: 'open' },
    { type: 'menu', menu: 'start', phase: 'cancel' },
    { type: 'menu', menu: 'main', phase: 'open' },
  ]);
});

