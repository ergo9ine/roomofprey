// Approved ROP1-B246 (S16-04): MiniGame_LoadRes 0x561d0 calls releaseMap
// 0x561d8 (SM_ReleaseBgSnd 0x5c63c frees the room clip) and then loads BGM 3
// for ID1 at 0x56438/0x5643c (0x56344 branch) or BGM 2 for ID3 at
// 0x5649c/0x564a0 (0x56474 branch; IDs 4/5/6 at 0x56268/0x5626c via 0x5623c;
// IDs 0/2 load no clip) before the SM_PlayBg(1) tail at 0x56274/0x56278. The
// dispatch is the 0x56208..0x56218 addls-pc table at 0x56220 on
// _iCurMiniIdx. With the shipped data every origin room already plays that
// index, so the APK restarts the same track at 0:00 on a new clip. The port
// keeps the live element and playhead instead; a different or freed clip
// still releases and reloads from 0:00.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { MiniGameSession } from '../src/minigames/session.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return source.slice(node.start, node.end);
}
const definitions = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement',
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION',
  'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'serviceNativeMapBgm', 'mountMinigame',
  'unlockAudio', 'toggleSoundMuted',
  'processEffects', 'nativeMapBgmKey'].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture() {
  const events = [], players = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, muted: false, bgmEnabled: true,
    gate: { isCurrent: token => token === c.request }, playingBgmKey: null, bgmPlayOk: true,
    lastSnap: { bgm: { id: 3, enabled: 1 } },
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    soundBtn: { textContent: '', setAttribute: noop },
    session: { gamePack: { id: 1 }, wait: 'minigame' }, mg: null,
    manifest: {}, bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    notify: noop, installFirstGestureHooks: noop, MiniGameSession,
    panelMinigame: null, slateLimits: () => undefined, minigameAssets: () => ({}),
    destroyMinigame: noop, closeNativeMenuSilent: noop, pauseTimer: noop, syncChrome: noop,
    timerRun: { minutes: 0 }, lastPanelSig: null,
    pack1Gesture: {}, pauseWithBoundary: error => { throw error; },
    mountMiniGame: (_panel, deps) => ({ session: deps.session, controller: {} }),
  });
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    createPlayer(src) {
      const el = {
        src, currentTime: src.startsWith('eff-') ? 0 : 42, loop: false, paused: true, readyState: 4,
        play() { this.paused = false; events.push(['play', src, this.loop, this.currentTime]); return Promise.resolve(); },
        pause() { this.paused = true; events.push(['stop', src]); },
        removeAttribute() { this.src = ''; events.push(['free', src]); }, load() { events.push(['load', src]); },
      };
      players.push(el); return el;
    },
  });
  return { c, events, players };
}

function enterMinigame(f, { roomTrack, id, roomTime = 5.02 }) {
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm(`bgm:${roomTrack}`, `bg-${roomTrack}.ogg`);
  f.c.audioOwner.markNativeRoomReturn();
  return flush().then(() => {
    const live = f.players.at(-1);
    live.currentTime = roomTime;
    f.events.length = 0;
    f.c.session.wait = 'minigame';
    f.c.mountMinigame(id);
    return flush();
  });
}

for (const [id, track] of [[1, 3], [3, 2], [4, 2], [5, 2], [6, 2]]) {
  test(`ROP1-B246: minigame ${id} keeps the live BG0${track} element and playhead`, async () => {
    const f = fixture();
    await enterMinigame(f, { roomTrack: track, id });
    const live = f.players.at(-1);
    assert.deepEqual(f.events, [], `minigame ${id} starts no new clip`);
    assert.equal(f.players.length, 1);
    assert.equal(live.paused, false);
    assert.equal(live.currentTime, 5.02, 'same currentTime');
    assert.equal(f.c.desiredTrackKey(), `bgm:${track}`);
    assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  });
}

test('ROP1-B246: a different room index still releases and reloads the minigame clip from 0:00', async () => {
  const f = fixture();
  await enterMinigame(f, { roomTrack: 7, id: 1 });
  assert.deepEqual(f.events, [
    ['stop', 'bg-7.ogg'], ['free', 'bg-7.ogg'], ['load', 'bg-7.ogg'],
    ['play', 'bg-3.ogg', true, 0],
  ]);
  assert.equal(f.players.at(-1).src, 'bg-3.ogg');
  assert.equal(f.players.at(-1).currentTime, 0);
});

test('ROP1-B246: a released clip still loads the minigame clip at entry', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.audioOwner.stopBgm();
  f.events.length = 0;
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(1);
  await flush();
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 0]],
    'a released clip is reloaded at entry, never left silent');
});

test('ROP1-B246: BGM off does not keep the live element', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.bgmEnabled = false;
  f.events.length = 0;
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(1);
  await flush();
  assert.deepEqual(f.events, [['stop', 'bg-3.ogg'], ['free', 'bg-3.ogg'], ['load', 'bg-3.ogg']],
    'BGM off releases the live element and starts nothing');
  assert.equal(f.players.at(-1).paused, true);
});
