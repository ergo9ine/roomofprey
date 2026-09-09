// S16-V01 round 33: Options opened while the host mute is on is not the
// raw native free (OptionMenu_OnMsgOpen 0x5a930 frees, but Approved
// ROP1-B96 keeps the clip; host mute is output-only). Unmute restarts the
// kept BG02/BG08 inside Options and on the notebook afterwards.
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
      return el;
    },
  });
  return { c, plays };
}

test('S16-V01 muted-open then notebook unmute restarts BG02 at once', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-2.ogg']);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted open keeps the room clip');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  c.closeSecondary();
  // Notebook overview, still muted: no sound yet.
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
});

test('S16-V01 muted-open then inside-Options unmute restarts BG02', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.isOptionsAudioHeld(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
});

test('S16-V01 muted room entry then inside-Options unmute restarts BG02', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.screen = 'title';
  c.session = null;
  c.lastSnap = null;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  // Room entry under the same host mute (EventMgr_onMsgMapEvent 0x3980c):
  // the APK selects the room index, so the kept room key must restart on
  // unmute even though the entry release left owner bgmKey 'stop'.
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted room selection is kept, not an Options free');
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-V01 title muted-open then inside-Options unmute restarts BG08', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted title open keeps BG08');
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-8.ogg']);
});
