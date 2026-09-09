import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlan } from '../src/render/native-gameover.js';
import { loadSprites } from '../src/resources/sprites.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const declarations = parse(app, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = declarations.find(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id.name === name));
  assert.ok(node, `production declaration ${name}`);
  return app.slice(node.start, node.end);
}
const settle = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
function audioHost(pack = 1, { withGain = false } = {}) {
  const players = [], gains = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1,
    session: { gamePack: { id: pack }, wait: 'dialogue' }, mg: null,
    gate: { isCurrent: token => token === 1 }, muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: true, manifest: {},
    isOptionsAudioHeld: () => false,
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    notify: message => assert.fail(message), installFirstGestureHooks() {},
  });
  vm.runInContext(['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
    'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'ensureTrack', 'serviceNativeMapBgm', 'setBgmEnabled', 'stopBgmPlayback'].map(actual).join('\n'), c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: pack === 1,
    createAudioContext: withGain ? () => ({
      destination: {}, createMediaElementSource: () => ({ connect() {} }),
      createGain() { const gain = { gain: { value: 1 }, connect() {} }; gains.push(gain); return gain; },
    }) : undefined,
    createPlayer(src) {
    const player = { src, originalSrc: src, readyState: 4, paused: true, currentTime: 0,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {},
    };
    players.push(player);
    return player;
  } });
  return { c, players, gains };
}

// EventMgr_onMsgMapEvent 0x397f4 calls SM_CheckReloadBg 0x5c2e0, which
// compares only _iBgIdx after releaseMap 0x50bdc freed its clip. Opcode18
// 0x39600 -> GameOver_OnMsgOpen 0x3ded0 has no intervening room Process.
test('ROP1-B58 destination map reloads its released equal-index clip before GameOver', async () => {
  const { c, players } = audioHost();
  c.ensureTrack('bgm:2', 1);
  await settle();
  const original = players[0];
  assert.equal(c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  await settle();
  assert.equal(players.length, 2, 'equal-index map entry must recreate the freed clip');
  assert.equal(original.src, '');
  assert.equal(players[1].paused, false);
  assert.equal(players[1].currentTime, 0);
  players[1].currentTime = 12;
  c.session.wait = 'loader'; c.ensureTrack('bgm:2', 1);
  c.session.wait = 'gameover'; c.ensureTrack('bgm:2', 1);
  c.serviceNativeMapBgm(1);
  assert.equal(players.length, 2);
  assert.equal(players[1].paused, false);
  assert.equal(players[1].currentTime, 12, 'GameOver retains the destination clip');
});

// SoundMgr_extern_init 0x5c23c/0x5c24c stores index0. LoadBGMSound
// 0x5c924..0x5c938 returns while disabled, before index stores0x5c9a4/ac.
// CheckAndPlayBGM 0x5ca8c..0x5ca9c therefore restores an obsolete index.
for (const warm of [false, true]) {
  test(`ROP1-B59 options enable restores the latest disabled request (warm=${warm})`, async () => {
    const { c, players } = audioHost();
    if (warm) { c.ensureTrack('bgm:2', 1); await settle(); }
    c.setBgmEnabled(false);
    c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
    c.ensureTrack('bgm:3', 1, { nativeMapLoad: true });
    c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:6' });
    c.ensureTrack('bgm:6', 1, { nativeMapLoad: true });
    assert.equal(players.length, Number(warm), 'disabled requests allocate no player');
    c.stopBgmPlayback({ nativeFree: true });
    c.isOptionsAudioHeld = () => true;
    c.setBgmEnabled(true);
    assert.equal(players.length, Number(warm), 'options still owns playback');
    c.isOptionsAudioHeld = () => false;
    c.audioOwner.markNativeRoomReturn();
    for (let n = 0; n < 3; n++) {
      c.serviceNativeMapBgm(1, true);
      c.ensureTrack('bgm:6', 1);
    }
    await settle();
    assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:6', 'latest request wins over default/previous clip');
    assert.equal(players.at(-1).originalSrc, 'bg-6.ogg');
    assert.equal(players.at(-1).paused, false);
    assert.equal(players.length, Number(warm) + 1);
  });
}

// OptionMenu_keyLR 0x5b008 toggles volume0/5. AudioBridge.playSound
// (classes.dex code_item0x3c480, unit0x18) overwrites SoundClip.streamId;
// applySoundVolume0x3c1d4 units0x21..0x29 updates only that newest stream.
for (const withGain of [false, true]) {
  test(`ROP1-B60 global volume reaches all overlapping same-sample effects (gain=${withGain})`, async () => {
    const { c, players, gains } = audioHost(1, { withGain });
    for (let n = 0; n < 3; n++) { c.audioOwner.playSfx('eff-4.ogg'); await settle(); }
    assert.equal(c.audioOwner.snapshot().liveSfx, 3);
    c.audioOwner.setVolume(0);
    const levels = () => withGain ? gains.map(gain => gain.gain.value)
      : players.filter(player => !player.paused).map(player => player.volume);
    assert.deepEqual(levels(), [0, 0, 0], 'no older same-sample stream remains audible');
    c.audioOwner.setVolume(5);
    assert.deepEqual(levels(), [1, 1, 1], 'all overlapping streams follow later volume changes too');
  });
}

// GameOver_tick 0x3e864..0x3e87c tests sign before subtracting 8 and still
// draws alpha -6. Render 0x3ebd0/0x3ebe4 paints full REC0 under white 250.
// Approved ROP1-B61 (S17-02) keeps the 17 frames and drops both draws.
test('ROP1-B61 the production death animation finishes its fade without a white rebound', () => {
  const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')));
  const owner = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  const overlays = [];
  const spritePaints = [];
  const renderer = { width: 240, height: 400, clear() {}, drawAnchored() {},
    drawSpriteParts() { spritePaints.push(1); },
    ctx: { globalAlpha: 1, fillStyle: '', fillRect() { overlays.push(this.globalAlpha); } },
  };
  const plans = [];
  let done = false;
  for (let frame = 0; frame < 200; frame++) {
    const result = owner.step(frame);
    if (result.completed) { done = true; break; }
    if (result.display?.nativeState !== 9) continue;
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0') });
    plans.push(plan);
    paintGameOverPlan(renderer, { rem0: Array(8).fill({}), rec0: Array(8).fill({}) }, plan);
  }
  assert.equal(done, true);
  assert.equal(plans.length, 17, 'preserve every native animation frame');
  assert.equal(plans.at(-1).ops.some(op => op.op === 'sprite'), false, 'held last frame must not show the caption');
  assert.deepEqual(plans.at(-1).ops.map(op => op.op), ['reset-alpha', 'fill']);
  assert.equal(spritePaints.length, 16);
  assert.equal(overlays.length, 16, 'the terminal frame adds no white overlay');
  assert.ok(overlays.every((alpha, i) => i === 0 || alpha <= overlays[i - 1]), 'fade never brightens again');
  assert.ok(overlays.at(-1) > 0 && overlays.at(-1) < 1, 'the last white sample is the dim frame before black');
});

// EndMenu_checkTouchPoint 0x4c0bc..0x4c0d4 supplies22x20 pitch;
// Menu_ProcessTouchTable0x51e68..0x51e74 stores row*5+column without an
// ending-count guard, while EndMenu_Render0x4c548 stops at the real count.
for (const deferred of [false, true]) {
  test(`ROP1-B62 ending gallery ignores both empty cells via its real touch controller (deferred=${deferred})`, () => {
    const menu = createNativeTitleMenu({ endings: { endings: [0, 0, 12] }, deferEndingMenuTouch: deferred });
    menu.skipTitleGate();
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) menu.pressKey(key);
    assert.equal(menu.state.view, 'endings');
    menu.touch(109, 180); menu.commitPaint(menu.paintState);
    assert.equal(menu.state.endingSelected, 17, 'last real ending remains selectable');
    for (const [x, y] of [[131, 180], [143, 194], [153, 180], [165, 194]]) {
      menu.touch(x, y);
      assert.equal(menu.paintState.endingSelected, 17, 'blank cells never become a painted selection');
      menu.commitPaint(menu.paintState);
      assert.equal(menu.state.endingSelected, 17);
      assert.equal(menu.state.view, 'endings', 'reserved unlock bits cannot open a blank detail');
    }
  });
}

// LoadFrame_Process0x4d788..0x4d78c sends automatic -3 directly to0x4d82c;
// 0x4d844 clears only _lPlayTime, skipping PlaytimeStart0x4d79c. A later
// GameFrame_PlaytimePause0x3d718..0x3d738 adds the old running segment again.
for (const paused of [false, true]) {
  test(`ROP1-B63 automatic next-cycle host clock resets elapsed and anchor (paused=${paused})`, () => {
    const c = vm.createContext({ session: { gamePack: { id: 1 } }, request: 3,
      Date: { now: () => 7000 }, playtimeMs: 12345, lastPlaytimeTick: 6500,
      retainedNativePlaytimeAnchor: 1000, retainedNativePlaytimePaused: paused,
      pendingCheckpointPlaytimeResume: null,
    });
    vm.runInContext(['isNewCycleGameoverResolve', 'handleGameoverResolveClock'].map(actual).join('\n'), c);
    assert.equal(c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null }), true);
    assert.equal(c.playtimeMs, 0, 'new cycle excludes every earlier running segment');
    assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'new cycle owns a fresh running anchor');
    assert.equal(c.lastPlaytimeTick, 7000);
    assert.equal(c.retainedNativePlaytimePaused, paused);
    if (paused) assert.equal(c.pendingCheckpointPlaytimeResume.session, c.session);
  });
}
