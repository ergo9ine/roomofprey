// S16-02 round 33: unmuting inside Options with a B96-kept live clip
// restarts it (host mute is output-only; Approved ROP1-B96 keeps the clip
// across Options, OptionMenu_OnMsgOpen 0x5a930 raw-free is replaced).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createMenuOwner, advanceOwner, restampState, createOptionsMenu } from '../src/ui/native-secondary-menu.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return appSource.slice(node.start, node.end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard', 'isAutoplayBlockError',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'unlockAudio', 'toggleSoundMuted', 'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback',
  'openSecondary', 'closeSecondary',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture(phase) {
  const plays = [];
  const players = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: phase === 'ingame' ? { wait: null } : null,
    lastSnap: phase === 'ingame' ? { bgm: { id: 2, enabled: 1 } } : null,
    mg: null,
    titleMenu: null,
    rankingOverlay: null,
    exitOverlay: null,
    manifest: {},
    bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    secondary: null,
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1, tab: 0, noticeKind: null }) },
    catalogs: {},
    pendingOverviewMenuPoint: null,
    lastPanelSig: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    installFirstGestureHooks: noop,
    frameLoop: null,
    appHidden: false,
    pack1FrameDelivery: undefined,
    queueNativeBgmPrepare: () => null,
    syncChrome: noop,
    notify: noop,
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    ensureSecondaryLayer: () => ({ hidden: true, replaceChildren: noop }),
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: v => v,
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
  });
  c.createMenuOwner = createMenuOwner;
  c.advanceOwner = advanceOwner;
  c.restampState = restampState;
  c.createOptionsMenu = createOptionsMenu;
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const el = {
        src, currentTime: 0, loop: false, paused: true,
        play() { el.paused = false; plays.push(src); return Promise.resolve(); },
        pause() { el.paused = true; },
        removeAttribute() { el.src = ''; },
        load: noop,
      };
      players.push(el);
      return el;
    },
  });
  return { c, plays, players };
}

test('S16-02 in-game unmute inside kept Options restarts BG02 and stays on the notebook', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'unmute inside Options restarts the kept clip');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
  c.closeSecondary();
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'notebook after Options keeps the clip');
});

test('S16-02 title unmute inside kept Options restarts BG08', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-8.ogg']);
});

test('S16-02 ordinary gesture inside Options never restarts a failed kept clip', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // The kept title player fails; an ordinary Options gesture (no mute
  // toggle) is no fresh music request (OptionMenu_OnMsgOpen 0x5a930 free
  // vs Approved ROP1-B96 keep), so it must not create a replacement.
  f.players[0].error = { code: 2, message: 'controlled media network error' };
  f.players[0].onerror();
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  c.unlockAudio();
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'ordinary gesture stays silent');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('GATE-T01 a clip freed at the Options boundary stays silent on unmute', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // The actual free (res_freeBGMSound 0x5c62c) clears the kept signal;
  // unmute inside Options then stays silent until close.
  c.stopBgmPlayback({ nativeFree: true });
  assert.equal(c.secondary.optionsKeptClip, false);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'freed clip stays silent on unmute');
});
