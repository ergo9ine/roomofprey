// WEB-08: native Pack-1 same-track map entry + reload lifecycle.
//
// Native evidence (recorded in .analysis/pre/saga sound traces): an entry
// whose track index equals the retained one releases the clip via
// releaseMap, SM_CheckReloadBg then reloads nothing, and extra
// CheckAndPlayBGM tails during the event-owned fade/cutscene keep the clip
// pointer null and never play. On a playable room the clip reloads only
// once a genuine idle room Process reserves it, a later owner call loads
// it, and the following tail plays it; an immediate investigation at the
// controllable moment postpones that reserve until after the dialogue.
// Approved ROP1-B245 keeps the live element instead (patched continuity),
// and a different index still reloads at entry in both modes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  createRop1HostContext,
  disposeRop1HostContext,
  settle as flush,
} from '../../helpers/rop1-host-test-harness.js';

/** Mock media elements: records creation/play/release; play() outcome is
 *  controlled per element via `playImpl`. */
function mockMedia(playImpl = null) {
  const created = [];
  const plays = [];
  const playedSrcs = [];
  const notices = [];
  const createPlayer = (src) => {
    const el = {
      src,
      currentTime: 0,
      volume: 1,
      loop: false,
      paused: true,
      removed: false,
      loads: 0,
      onended: null,
      onerror: null,
      play() {
        el.paused = false;
        plays.push(el);
        playedSrcs.push(src);
        return playImpl ? playImpl(el) : Promise.resolve();
      },
      pause() { el.paused = true; },
      load() { el.loads += 1; },
      removeAttribute() { el.removed = true; el.src = ''; },
    };
    created.push(el);
    return el;
  };
  return { created, plays, playedSrcs, notices, createPlayer };
}

function ownerFixture(policy, media = mockMedia()) {
  const owner = createAudioOwner({
    createPlayer: media.createPlayer,
    notify: (message) => { media.notices.push(String(message)); },
    noticeSeqOf: () => 0,
    policy,
  });
  return { owner, media };
}

/** Enter a room exactly as room-paint does: transition, then the
 *  LoadFrame_Finalize entry dispatch (nativeMapLoad). */
async function playRoomEntry(owner, key, src) {
  const reload = owner.markRoomTransition({ nativePack1: true, key, preserveLive: true });
  const outcome = owner.startBgm(key, src, { nativeRoom: true, nativeMapLoad: true });
  await flush();
  return { reload, outcome };
}

test('strict opening chain: same-track cutscene entry releases without replay, next different track plays at entry', async () => {
  const { owner, media } = ownerFixture(STRICT_ORIGINAL_POLICY);
  const first = await playRoomEntry(owner, 'bgm:7', 'bg07.ogg');
  assert.equal(first.reload, true);
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(media.playedSrcs, ['bg07.ogg']);

  // Same index through a cutscene that never reaches room control.
  const same = owner.markRoomTransition({ nativePack1: true, key: 'bgm:7', preserveLive: true });
  assert.equal(same, true, 'a deferred reload is still pending');
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(owner.snapshot().bgmKey, 'stop');
  assert.equal(media.created[0].removed, true, 'releaseMap freed the live clip');
  // The entry dispatch itself must be held, and timer tails during the
  // cutscene must neither reserve nor load nor play.
  assert.equal(
    owner.startBgm('bgm:7', 'bg07.ogg', { nativeRoom: true, nativeMapLoad: true }),
    'held-native-map',
  );
  for (let i = 0; i < 3; i += 1) owner.serviceNativeBgm({ roomProcess: false });
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(media.created.length, 1, 'no reload during the cutscene');
  assert.equal(media.plays.length, 1, 'BG07 does not replay on the same-track cutscene map');

  // The following map selects a different index: entry reload + play.
  const next = owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  assert.equal(next, true);
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected');
  owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(media.playedSrcs, ['bg07.ogg', 'bg02.ogg']);
  assert.equal(media.created.length, 2);
});

test('strict playable same-track room: reserve on idle processing, load on the next owner call, play on the later tail', async () => {
  const { owner, media } = ownerFixture(STRICT_ORIGINAL_POLICY);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');

  owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(media.created[0].removed, true);

  // Fade/dialogue frames are not room processing: nothing is reserved.
  owner.serviceNativeBgm({ roomProcess: false });
  owner.serviceNativeBgm({ roomProcess: false });
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(media.created.length, 1);

  // First genuine idle room Process reserves only (no element yet).
  assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'requested');
  assert.equal(media.created.length, 1, 'reserve creates no player');
  assert.equal(media.plays.length, 1);

  // A later owner call loads the retained index without playing.
  assert.equal(owner.serviceNativeBgm({ roomProcess: false }), 'loaded');
  assert.equal(media.created.length, 2);
  assert.equal(media.created[1].src, 'bg02.ogg');
  assert.equal(media.plays.length, 1, 'load-only tail does not play');

  // The following tail plays the reloaded clip from 0.
  assert.equal(owner.serviceNativeBgm({ roomProcess: false }), 'playing');
  assert.equal(media.plays.length, 2);
  assert.equal(media.plays[1], media.created[1]);
  assert.equal(media.created[1].currentTime, 0);
  await flush();
  assert.equal(owner.snapshot().ok, true);
});

test('strict same-index entry before any clip source loaded recovers instead of staying silent', async () => {
  // (a) Chained entries before the first clip ever loaded: no loaded key
  // or source is retained, only the destination record itself.
  {
    const { owner, media } = ownerFixture(STRICT_ORIGINAL_POLICY);
    owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
    const reload = owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
    assert.equal(reload, true);
    assert.equal(owner.snapshot().nativeRoomPhase, 'released');
    assert.equal(media.created.length, 0);
    // An idle room Process cannot reserve without a key/source, but the
    // mark is retained so a later Process retries.
    assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'released');
    assert.equal(owner.serviceNativeBgm({}), 'released');
    assert.equal(media.plays.length, 0);
    // A later ensureTrack supplies the source while the play stays held.
    assert.equal(
      owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, nativeMapLoad: true }),
      'held-native-map',
    );
    assert.equal(media.created.length, 0, 'supplying the source alone creates no player');
    assert.equal(media.plays.length, 0, 'and never plays through the entry hold');
    assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'requested');
    assert.equal(owner.serviceNativeBgm({}), 'loaded');
    assert.equal(owner.serviceNativeBgm({}), 'playing');
    await flush();
    assert.deepEqual(media.playedSrcs, ['bg02.ogg']);
  }
  // (b) The loaded key is retained but its source was never recorded:
  // the source-less request returns to `released` for a later retry.
  {
    const { owner, media } = ownerFixture(STRICT_ORIGINAL_POLICY);
    owner.rememberNativeBgm('bgm:2', null);
    owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
    assert.equal(owner.snapshot().nativeRoomPhase, 'released');
    assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'requested');
    assert.equal(owner.serviceNativeBgm({}), 'released', 'source-less request retries instead of stranding');
    assert.equal(media.created.length, 0);
    assert.equal(
      owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, nativeMapLoad: true }),
      'held-native-map',
    );
    assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'requested');
    assert.equal(owner.serviceNativeBgm({}), 'loaded');
    assert.equal(owner.serviceNativeBgm({}), 'playing');
    await flush();
    assert.deepEqual(media.playedSrcs, ['bg02.ogg']);
    assert.equal(media.created.length, 1);
  }
});

test('patched same-track entry keeps the live element and playhead (ROP1-B58/B75/B245)', async () => {
  const { owner, media } = ownerFixture(DEFAULT_PATCH_POLICY);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');
  const live = media.created[0];
  live.currentTime = 7.5;

  const reload = owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  assert.equal(reload, false, 'preserved same-index clip needs no reload');
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(live.removed, false, 'kept element is never released');
  assert.equal(
    owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, nativeMapLoad: true }),
    'coalesced-playing',
  );
  assert.equal(media.created.length, 1, 'no replacement element');
  assert.equal(media.plays.length, 1, 'patched continuity does not restart the track');
  assert.equal(live.currentTime, 7.5, 'playhead survives the door');
});

test('patched same-track entry with a freed clip still reloads at entry', async () => {
  let fail = true;
  const media = mockMedia(() => {
    if (!fail) return Promise.resolve();
    const error = new Error('play() blocked: user gesture required');
    error.name = 'NotAllowedError';
    return Promise.reject(error);
  });
  const { owner } = ownerFixture(DEFAULT_PATCH_POLICY, media);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');
  assert.equal(owner.snapshot().blocked, true, 'first attempt settled as autoplay-blocked');
  assert.equal(media.plays.length, 1);

  const reload = owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  assert.equal(reload, true);
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected', 'patched freed clip reloads at entry, not deferred');
  fail = false;
  owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(media.created.length, 2);
  assert.equal(media.plays.length, 2);
});

test('strict stale play settlements from the released clip never flip the deferred room', async () => {
  for (const settle of ['resolve', 'reject']) {
    let settleFirst;
    const firstPlay = new Promise((resolve, reject) => { settleFirst = { resolve, reject }; });
    let first = true;
    const media = mockMedia(() => {
      if (!first) return Promise.resolve();
      first = false;
      return firstPlay;
    });
    const { owner } = ownerFixture(STRICT_ORIGINAL_POLICY, media);
    owner.markRoomTransition({ nativePack1: true, key: 'bgm:7', preserveLive: true });
    owner.startBgm('bgm:7', 'bg07.ogg', { nativeRoom: true, nativeMapLoad: true });
    assert.equal(media.plays.length, 1);

    owner.markRoomTransition({ nativePack1: true, key: 'bgm:7', preserveLive: true });
    assert.equal(owner.snapshot().nativeRoomPhase, 'released');
    assert.equal(media.created[0].removed, true);

    if (settle === 'resolve') settleFirst.resolve();
    else settleFirst.reject(new Error('late decode failure'));
    await flush();
    assert.equal(owner.snapshot().bgmKey, 'stop', `${settle}: stale settlement must not revive the old clip`);
    assert.equal(owner.snapshot().nativeRoomPhase, 'released');
    assert.deepEqual(media.notices, [], `${settle}: stale settlement stays silent`);

    owner.serviceNativeBgm({ roomProcess: true });
    owner.serviceNativeBgm({});
    owner.serviceNativeBgm({});
    await flush();
    assert.equal(owner.snapshot().nativeRoomPhase, 'playing', `${settle}: fresh reload still plays`);
    assert.equal(media.created.length, 2);
    assert.notEqual(media.created[1], media.created[0]);
  }
});

test('strict gesture rules: a blocked deferred reload coalesces background ticks and retries only on gesture', async () => {
  let blocked = false;
  const media = mockMedia(() => {
    if (!blocked) return Promise.resolve();
    const error = new Error('play() blocked: user gesture required');
    error.name = 'NotAllowedError';
    return Promise.reject(error);
  });
  const { owner } = ownerFixture(STRICT_ORIGINAL_POLICY, media);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');

  owner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  owner.serviceNativeBgm({ roomProcess: true });
  owner.serviceNativeBgm({});
  blocked = true;
  owner.serviceNativeBgm({}); // play attempt is autoplay-blocked
  await flush();
  assert.equal(owner.snapshot().blocked, true);
  assert.equal(media.notices.length, 1, 'blocked hint shown once');
  const createdAfterBlock = media.created.length;

  // Background ticks coalesce onto the settled-blocked track.
  assert.equal(owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true }), 'coalesced-blocked');
  assert.equal(media.created.length, createdAfterBlock, 'no replacement without a gesture');

  blocked = false;
  assert.equal(owner.startBgm('bgm:2', 'bg02.ogg', { nativeRoom: true, retry: true }), 'retried');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(media.created.length, createdAfterBlock + 1, 'gesture retry recreates the player');
});

test('minigame inherit and room return keep their released/reserve lifecycle under strict', async () => {
  const { owner, media } = ownerFixture(STRICT_ORIGINAL_POLICY);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');

  const reload = owner.markRoomTransition({ nativePack1: true, inherit: true, preserveLive: true });
  assert.equal(reload, false, 'inherit carries no new entry key to dispatch');
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  // Without the return mark even an idle room Process must not reserve the
  // inherited clip (the minigame still owns it).
  owner.serviceNativeBgm({ roomProcess: true });
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(media.created.length, 1);

  owner.markNativeRoomReturn();
  assert.equal(owner.serviceNativeBgm({ roomProcess: true }), 'requested');
  assert.equal(owner.serviceNativeBgm({}), 'loaded');
  assert.equal(owner.serviceNativeBgm({}), 'playing');
  await flush();
  assert.equal(media.plays.length, 2);
  assert.equal(media.created[1].src, 'bg02.ogg');
});

test('patched minigame inherit keeps the live room clip (ROP1-B110)', async () => {
  const { owner, media } = ownerFixture(DEFAULT_PATCH_POLICY);
  await playRoomEntry(owner, 'bgm:2', 'bg02.ogg');
  const reload = owner.markRoomTransition({ nativePack1: true, inherit: true, preserveLive: true });
  assert.equal(reload, false);
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(media.created[0].removed, false);
  assert.equal(media.created.length, 1);
});

/* ------------------------------------------------------------------ *
 * Actual host paths: real room-paint drain + frame-loop gameStep +
 * audio lane over mock media (stub VM session only).
 * ------------------------------------------------------------------ */

function hostFixture(policy) {
  const media = mockMedia();
  const state = { wait: null, mapId: 0, investigate: false, snapshotCalls: 0 };
  const session = {
    gamePack: { id: 1 },
    wait: null,
    pendingLoader: null,
    tick() {},
    drainEffects() { return []; },
    snapshot() {
      state.snapshotCalls += 1;
      return {
        wait: state.wait, error: null, queue: [], mapId: state.mapId,
        status: 'done', bgm: { id: 2, enabled: 1 }, cursorCameraTarget: null,
      };
    },
  };
  const setWait = (wait) => { state.wait = wait; session.wait = wait; };
  const c = createRop1HostContext({
    patchPolicy: policy,
    session,
    screen: 'game',
    request: 1,
    gate: { issue: () => 1, isCurrent: (token) => token === 1 },
    muted: false,
    bgmEnabled: true,
    ports: { createPlayer: media.createPlayer },
    manifest: {
      audioByName: new Map([
        ['snd/_S_BG_02.ogg', { src: 'bg02.ogg' }],
        ['snd/_S_BG_07.ogg', { src: 'bg07.ogg' }],
      ]),
      recordByName: new Map(),
      imageById: new Map(),
    },
  });
  c.state.assets.maps = new Map([
    [0, { musicId: 2, imageId: 0, spriteResources: [] }],
    [1, { musicId: 2, imageId: 0, spriteResources: [] }],
    [105, { musicId: 7, imageId: 0, spriteResources: [] }],
    [106, { musicId: 7, imageId: 0, spriteResources: [] }],
  ]);
  // The cursor-input lane is replaced by a deterministic delivery double
  // reporting the real lane's contract: true only when a queued key was
  // delivered to room processing in this call. When armed, that delivery
  // opens a dialogue in the same Process.
  c.processNativeCursorInput = () => {
    if (!state.investigate) return false;
    setWait('dialogue');
    return true;
  };
  c.renderGame = async () => {};
  c.tickDialogueReveal = () => false;
  c.dialogueKeyOf = () => null;
  c.syncPlacedBank = () => {};
  c.consumeNativeChoicePoint = () => {};
  const entry = (mapId) => {
    state.mapId = mapId;
    c.processEffects([{ type: 'mapEnter', mapId }], 1);
  };
  const frame = async () => {
    await c.api.gameStep(1);
    c.serviceNativeMapBgm(1, false); // timer tail, as settleFrameTail runs it
    await flush();
  };
  return { c, media, state, session, setWait, entry, frame };
}

test('host strict playable same-track door: silent through fade, early investigation postpones the reload', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg']);
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');

  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released', 'same-index entry releases instead of replaying');
  assert.equal(f.media.created[0].removed, true);
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  // Fade/dialogue owns the frame: no reserve, load, or play.
  f.setWait('dialogue');
  await f.frame();
  f.state.snapshotCalls = 0;
  await f.frame();
  const baselineSnapshots = f.state.snapshotCalls;
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  // The player investigates the instant the room becomes controllable:
  // the input opens dialogue inside that Process, so the reserve must
  // not be consumed behind it. Only this actually-delivered input pays
  // for one fresh post-delivery snapshot.
  f.setWait(null);
  f.state.investigate = true;
  f.state.snapshotCalls = 0;
  await f.frame();
  assert.equal(f.state.snapshotCalls, baselineSnapshots + 1,
    'a delivered investigation takes exactly one extra snapshot');
  assert.equal(f.state.wait, 'dialogue');
  assert.equal(owner.snapshot().nativeRoomPhase, 'released', 'early investigation postpones the reload');
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  // Dialogue ends; the next genuinely idle frame is the first eligible
  // room Process. With no input delivered it works from the pre-tick
  // snapshot alone — no extra snapshot on the idle hot path.
  f.state.investigate = false;
  f.setWait(null);
  f.state.snapshotCalls = 0;
  await f.frame();
  assert.equal(f.state.snapshotCalls, baselineSnapshots,
    'idle no-input ticks take no redundant snapshot');
  assert.equal(owner.snapshot().nativeRoomPhase, 'loaded', 'reserve then tail load, still silent');
  assert.equal(f.media.created.length, 2);
  assert.equal(f.media.plays.length, 1);
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg', 'bg02.ogg']);
  assert.equal(f.media.plays[1], f.media.created[1]);
});

test('host strict opening: same-track cutscene map stays silent, different-track map plays at entry', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(105);
  await flush();
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg']);

  f.setWait('dialogue'); // cutscene owner; the room never becomes controllable
  f.entry(106);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created[0].removed, true, 'the 105 clip was freed on the 106 entry');
  for (let i = 0; i < 3; i += 1) await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.plays.length, 1, 'no BG07 replay during the whole cutscene map');

  f.entry(0);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg', 'bg02.ogg'],
    'the different index reloads and plays at its entry');
  assert.equal(f.media.created.length, 2);
});

test('host patched same-track door keeps one element across the real drain path', async (t) => {
  const f = hostFixture(DEFAULT_PATCH_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  const live = f.media.created[0];
  live.currentTime = 7.5;
  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.media.created.length, 1);
  assert.equal(live.removed, false);
  assert.equal(live.currentTime, 7.5, 'playhead survives the patched door');
  assert.equal(f.media.plays.length, 1);
});

test('host strict mute/unmute of a deferred room: no reserve while muted, no immediate play on unmute', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, true);
  await f.frame();
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released', 'muted tails never reserve');
  assert.equal(f.media.created.length, 1);

  f.c.toggleSoundMuted();
  await flush();
  assert.equal(owner.snapshot().muted, false);
  assert.equal(f.media.plays.length, 1, 'unmute gesture does not force play through the deferred lifecycle');

  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'loaded');
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg', 'bg02.ogg']);
});

test('host strict muted same-track opening entry: muted at 105, unmute on event-owned 106 stays silent', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(105);
  await flush();
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg']);
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, true);
  assert.equal(f.media.created[0].removed, true, 'muting released the 105 clip');

  f.setWait('delay'); // map 106 never returns to room control
  f.entry(106);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released',
    'muted same-index entry retains the strict deferred release, not selected');
  assert.equal(owner.snapshot().bgmKey, 'stop');
  assert.equal(f.media.created.length, 1);
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg']);

  await f.frame();
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released', 'muted tails never reserve');
  assert.equal(f.media.created.length, 1);

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, false);
  assert.equal(owner.snapshot().nativeRoomPhase, 'released',
    'unmute does not play through the deferred entry');
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  for (let i = 0; i < 3; i += 1) await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 1);
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg'],
    'no BG07 during the whole event-owned 106 map after unmute');

  f.setWait(null);
  f.entry(0);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg07.ogg', 'bg02.ogg'],
    'BG02 starts on map 0 after the deferred same-track cutscene entry');
  assert.equal(f.media.created.length, 2);
});

test('host strict initially muted same-track opening entry: 105 selected muted, 106 deferred, unmute stays silent', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, true);

  f.entry(105);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected',
    'first destination while muted keeps the selected entry selection');
  assert.equal(f.media.created.length, 0, 'muted entry creates no player');

  f.setWait('delay');
  f.entry(106);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released',
    'equal index on 106 is deferred even when 105 never loaded a player');
  assert.equal(f.media.created.length, 0);
  assert.deepEqual(f.media.playedSrcs, []);

  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0);

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, false);
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0, 'unmute creates no player through the deferred entry');

  for (let i = 0; i < 3; i += 1) await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0);
  assert.deepEqual(f.media.playedSrcs, []);

  f.setWait(null);
  f.entry(0);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg']);
  assert.equal(f.media.created.length, 1);
});

test('host strict playable same-track door entered muted after playing waits for an eligible Process', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg']);

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, true);
  assert.equal(f.media.created[0].removed, true);

  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released',
    'same-track 0->1 while muted defers instead of selecting at entry');
  assert.equal(f.media.created.length, 1);
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg']);

  await f.frame();
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 1);

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, false);
  assert.equal(owner.snapshot().nativeRoomPhase, 'released',
    'unmute gesture does not force play');
  assert.equal(f.media.plays.length, 1);
  assert.equal(f.media.created.length, 1);

  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'loaded',
    'first eligible Process reserves and the tail loads, still silent');
  assert.equal(f.media.created.length, 2);
  assert.equal(f.media.plays.length, 1);
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg', 'bg02.ogg']);
  assert.equal(f.media.plays[1], f.media.created[1]);
});

test('host strict playable same-track door initially muted waits for an eligible Process after unmute', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.c.toggleSoundMuted();
  f.entry(0);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected');
  assert.equal(f.media.created.length, 0);

  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0);

  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0);

  f.c.toggleSoundMuted();
  assert.equal(owner.snapshot().muted, false);
  assert.equal(owner.snapshot().nativeRoomPhase, 'released');
  assert.equal(f.media.created.length, 0, 'unmute does not start a muted-entry deferred clip');

  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'loaded');
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 0);
  await f.frame();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg']);
});

test('host patched muted same-track door keeps selected and unmute restarts it', async (t) => {
  const f = hostFixture(DEFAULT_PATCH_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  f.c.toggleSoundMuted();
  f.entry(1);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected',
    'patched muted entry keeps the selected record');
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  f.c.toggleSoundMuted();
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg', 'bg02.ogg']);
  assert.equal(f.media.created.length, 2);
});

test('host strict muted different-track entry keeps selected and unmute restarts it', async (t) => {
  const f = hostFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));
  const owner = f.c.audioOwner;

  f.entry(0);
  await flush();
  f.c.toggleSoundMuted();
  f.entry(105);
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected',
    'different track is not deferred by the muted equal-index rule');
  assert.equal(f.media.created.length, 1);

  f.c.toggleSoundMuted();
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.deepEqual(f.media.playedSrcs, ['bg02.ogg', 'bg07.ogg']);
  assert.equal(f.media.created.length, 2);
});
