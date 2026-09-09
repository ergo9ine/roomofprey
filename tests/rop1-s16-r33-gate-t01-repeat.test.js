// GATE-T01 repeat-visit: reopening notebook Options while host-muted
// must not re-label an Options-freed room clip as kept
// (OptionMenu_OnMsgOpen 0x5a930 frees via res_freeBGMSound 0x5c62c
// StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568; _iBgIdx survives).
// The fallback in openSecondary must exclude nativeRoomOptionsFreed
// or it skips the free boundary (bgmKey stays null) and the
// ShowNotifySM 0x4e228 -> SM_PlayBg(1) 0x5c76c restarts BG02
// while the notebook is still open (Approved ROP1-B146 violation).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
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
    screen: 'game',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: { wait: null },
    lastSnap: { bgm: { id: 2, enabled: 1 } },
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

test('GATE-T01 muted repeat-visit after an Options free does not relabel as kept', async () => {
  const f = fixture();
  const { c } = f;
  // Audible map 0 entry: nativeRoomKey bgm:2, live clip.
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'audible entry starts BG02');

  // First Options visit: kept clip (live BG02, Approved ROP1-B96).
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'first visit keeps the live clip');
  // BGM OFF -> actual free (res_freeBGMSound 0x5c62c).
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true, 'OFF->ON frees the clip but keeps _iBgIdx');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2', 'selected room index survives the free');
  // Close only Options back to the still-open notebook.
  const playsAfterFree = [...f.plays];
  c.closeSecondary();

  // Host-mute, then reopen Options while muted (the repeat-visit).
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  // Crucial: the freed clip must NOT be re-labelled kept.
  // At the base this fallback set kept=true while nativeRoomOptionsFreed=true,
  // skipping the free boundary and leaving bgmKey null.
  assert.equal(c.secondary.optionsKeptClip, false,
    'muted repeat-visit must not keep an Options-freed clip');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true);
  // The free boundary runs: bgmKey is 'stop' (not null), so the
  // Show guard at ShowNotifySM keeps the clip silent while the notebook owns Show.
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop',
    'second muted open must still perform the free boundary');
  // Unmute inside the second Options: stays silent (freed clip).
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, playsAfterFree,
    'unmute inside the freed repeat-visit stays silent until the notebook closes');
  // Close only Options back to notebook; Hide/Show must stay silent
  // because bgmKey is 'stop' with nativeRoomOptionsFreed while notebook is open.
  c.closeSecondary();
  assert.deepEqual(f.plays, playsAfterFree,
    'notebook Hide/Show keeps the Options-freed clip silent');
  // Sanity: closing the notebook itself must still replay BG02
  // via GameFrame_Process 0x3ddb0 reload of the surviving _iBgIdx.
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true,
    'the freed marker survives until room return');
});

test('GATE-T01 control: muted fresh room entry without a prior free still keeps BG02', async () => {
  const f = fixture();
  const { c } = f;
  // Title BG08 then fresh muted room entry (EventMgr_onMsgMapEvent selects BG02 while host-muted).
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, undefined,
    'no Options free has happened yet');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true,
    'fresh muted selection is kept (host mute is output-only)');
  // But once an actual Options free happens, the repeat visit must flip to false.
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true);
  c.closeSecondary();
  // Still muted from the fresh entry; reopen while muted.
  assert.equal(c.audioOwner.snapshot().muted, true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, false,
    'after the free the same muted reopen is no longer kept');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  // Unmute inside the freed repeat-visit stays silent.
  const playsBeforeUnmute = [...f.plays];
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, playsBeforeUnmute,
    'freed clip stays silent on unmute inside the repeat visit');
});

// Full production lifecycle mirror of the review replay (OptionMenu_OnMsgOpen
// 0x5a908 frees at 0x5a930 via res_freeBGMSound 0x5c62c; MainFrame_ShowNotifySM
// 0x4e228 -> SM_PlayBg 0x5c76c would otherwise restart BG02 behind the
// notebook; Approved ROP1-B146 requires silence until notebook close, then
// GameFrame_Process 0x3ddb0 / CheckPlayBGM 0x5cabc reload). Host-mute happens
// before the first Options close, then reopen+unmute, second close, real
// Hide/Show, notebook frames, and notebook-close restart at 0.
const requireGate = createRequire(import.meta.url);
async function loadLifecycleFixture() {
  const fixtureUrl = new URL('./rop1-s16-01-options-bgm-off-on-hold.test.js', import.meta.url);
  const fixtureSource = fs.readFileSync(fixtureUrl, 'utf8').split("\ntest('S16-01:")[0];
  const library = fixtureSource
    .replace(/from '(\.[^']+)'/g, (_, specifier) => `from '${new URL(specifier, fixtureUrl).href}'`)
    .replace("from 'acorn'", `from '${pathToFileURL(requireGate.resolve('acorn')).href}'`)
    .replace(/new URL\('(\.[^']+)', import\.meta\.url\)/g, (_, path) => `new URL('${new URL(path, fixtureUrl).href}')`)
    .replace("'trackKeyFor', 'ensureTrack'", "'toggleSoundMuted', 'trackKeyFor', 'ensureTrack'")
    .replace('    mapId: 17,', '    mapId: 0,');
  const url = `data:text/javascript;base64,${Buffer.from(library + '\nexport { createHostFixture, settle };').toString('base64')}`;
  return import(url);
}

test('GATE-T01 repeat-visit lifecycle: muted reopen stays silent through Hide/Show and restarts on notebook close', async () => {
  const { createHostFixture, settle } = await loadLifecycleFixture();
  const h = createHostFixture({ phase: 'ingame' });
  const { c } = h;
  const bg02 = c.bgmAudio(c.manifest, 2).src;
  const plays = () => h.events.filter(e => e[0] === 'bgm-play').map(e => [e[1] === bg02 ? 2 : e[1], e[2]]);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(plays().length, 1, 'audible room entry plays BG02 once');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'first visit keeps the live clip');
  c.secondaryKey('down');
  c.secondaryKey('right');
  await settle();
  assert.equal(c.bgmEnabled, false, 'BGM OFF frees the kept clip');
  c.secondaryKey('right');
  await settle();
  assert.equal(c.bgmEnabled, true, 'BGM ON stays silent inside Options');
  assert.equal(c.toggleSoundMuted(), true, 'host-mute before the first Options close');
  c.secondaryKey('confirm');
  await settle();
  assert.equal(c.secondary, null, 'first Options close returns to the notebook');
  assert.equal(c.nativeMenu.isOpen(), true, 'notebook still owns Show after first close');
  assert.deepEqual(plays(), [[2, 0]], 'only the entry play so far');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true, 'reopen Options while muted');
  assert.equal(c.secondary.optionsKeptClip, false, 'freed clip is not relabelled kept on muted reopen');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true, 'free marker survives');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop', 'free boundary still runs on repeat visit');
  assert.equal(c.toggleSoundMuted(), false, 'unmute inside the second Options visit');
  await settle();
  assert.deepEqual(plays(), [[2, 0]], 'unmute inside the freed visit stays silent');
  c.secondaryKey('confirm');
  await settle();
  assert.equal(c.secondary, null, 'second Options close returns to the notebook');
  assert.equal(c.nativeMenu.isOpen(), true, 'notebook still owns Show after second close');
  assert.deepEqual(plays(), [[2, 0]], 'second close adds no BG02 play');
  h.hide(2000);
  assert.equal(c.document.hidden, true, 'Hide delivered');
  h.show(2020);
  assert.equal(c.document.hidden, false, 'Show delivered');
  await settle();
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.deepEqual(plays(), [[2, 0]], 'Hide/Show plus notebook frames keep the freed clip silent');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop', 'freed clip still reserved as stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'released', 'freed phase survives Show');
  assert.equal(c.closeNativeMenu(), true, 'notebook close');
  assert.deepEqual(plays(), [[2, 0]], 'close callback itself starts no audio');
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.deepEqual(plays(), [[2, 0], [2, 0]], 'one BG02 restart from zero on room return');
});
