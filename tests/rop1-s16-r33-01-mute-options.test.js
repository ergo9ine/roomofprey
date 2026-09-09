// S16-01 round 33: host mute is output-only (OptionMenu_OnMsgOpen 0x5a930
// frees the clip but keeps _iBgIdx; GameFrame_Process 0x3dd94/0x3ddb0
// replays _iBgIdx). Muting across a room entry and an Options visit must
// keep the room selection so unmute plays the room track.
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

function fixture() {
  const plays = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: 'title',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: null,
    lastSnap: null,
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
  // Inject real secondary builders as functions openSecondary expects.
  vm.runInContext(`this.createMenuOwner = undefined;`, c);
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

test('S16-01 mute on title then map0 Options keeps room BG02 for unmute', async () => {
  const f = fixture();
  const { c } = f;
  // Title BG08 playing (_iBgIdx 8 via MenuFrame 0x51f24-0x51f30).
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  // M on title (host mute, no native counterpart).
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  // Start new game, enter map 0 while muted (EventMgr_onMsgMapEvent 0x3980c).
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  // Notebook -> Options (openSecondary is the production owner).
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.isOptionsAudioHeld(), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted room selection is a kept clip (host mute output-only)');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2', 'room selection survives the muted Options visit');
  // Close Options back to notebook overview (production close).
  c.closeSecondary();
  assert.equal(c.secondary, null);
  assert.equal(c.isOptionsAudioHeld(), false);
  // Unmute must sound map0 BG02, not stale title BG08 or silence.
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.desiredTrackKey(), 'bgm:2');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-01 BGM OFF/ON inside Options after a muted room entry returns BG02', async () => {
  const f = fixture();
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  // Muted map-entry selection (EventMgr_onMsgMapEvent 0x3980c/0x39814).
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // BGM OFF inside Options is the actual free (res_freeBGMSound 0x5c62c):
  // silence holds through OFF->ON until the return, and the selected room
  // key/source survive the free (OptionMenu_SetValue 0x5afa4-0x5afac only
  // writes _bOnOffBg at 0x5c2d0).
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'OFF->ON stays silent inside Options');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  c.closeSecondary();
  c.audioOwner.markNativeRoomReturn();
  c.serviceNativeMapBgm(c.request, true);
  c.serviceNativeMapBgm(c.request, false);
  c.serviceNativeMapBgm(c.request, false);
  await flush();
  // GameFrame_Process 0x3ddb0 replays _iBgIdx (BG02) on return.
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-01 BGM OFF/ON inside Options after an audible room entry returns BG02', async () => {
  const f = fixture();
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg'], 'OFF->ON stays silent inside Options');
  c.closeSecondary();
  c.audioOwner.markNativeRoomReturn();
  c.serviceNativeMapBgm(c.request, true);
  c.serviceNativeMapBgm(c.request, false);
  c.serviceNativeMapBgm(c.request, false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg', 'bg-2.ogg']);
});
