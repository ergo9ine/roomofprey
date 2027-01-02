// WEB-10: strict-original title dismissal must not create a BG08 between
// the native stop/reserve (TitleFrame_KeyPressed) and the single MenuFrame
// install load on the next Process (LoadFrame_Process case4 ->
// MenuFrame_SetElementFunc). The production sequence starts BG08 playing
// before any gesture; the pointerdown dispatch reserves loader4 and frees
// it, and the same physical gesture's later pointerup reaches the document
// first-gesture unlock. That unlock must not start BG08 again before the
// install tick. Default patched (ROP1-B94/B109) instead keeps the live
// element across the whole dismissal, so it must never stop or replace it.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  createRop1HostContext,
  disposeRop1HostContext,
  settle as flush,
} from '../../helpers/rop1-host-test-harness.js';

/** Mock media elements at the player seam only; the host audio owner, title
 *  lanes, gesture hooks and dismissal path under test are all real. */
function mockMedia(playBehavior = () => Promise.resolve()) {
  const created = [];
  const plays = [];
  const createPlayer = (src) => {
    const index = created.length;
    const el = {
      src,
      originalSrc: src,
      currentTime: 0,
      volume: 1,
      loop: false,
      paused: true,
      removed: false,
      loads: 0,
      pauseCalls: 0,
      playCalls: 0,
      onended: null,
      onerror: null,
      play() {
        el.paused = false;
        el.playCalls += 1;
        plays.push(el);
        return playBehavior(el, index);
      },
      pause() { el.paused = true; el.pauseCalls += 1; },
      load() { el.loads += 1; },
      removeAttribute(name) {
        if (name === 'src') { el.removed = true; el.src = ''; }
      },
    };
    created.push(el);
    return el;
  };
  return { created, plays, createPlayer };
}

/**
 * Real Pack-1 host on the title screen with a genuine title menu and a
 * fake document bound only so the production first-gesture registration
 * (`installFirstGestureHooks`) can attach its pointerup/click listeners.
 * The gesture is then delivered through those registered callbacks.
 */
function titleFixture(policy, { blockFirstPlay = false, blockedPlayIndexes = [], frame = 11 } = {}) {
  const blocked = new Set(blockedPlayIndexes);
  if (blockFirstPlay) blocked.add(0);
  const media = mockMedia((el, index) => (
    blocked.has(index)
      ? Promise.reject(Object.assign(new Error('play() blocked'), { name: 'NotAllowedError' }))
      : Promise.resolve()
  ));
  let generation = 1;
  const gate = {
    issue: () => { generation += 1; return generation; },
    current: () => generation,
    isCurrent: (token) => token === generation,
  };
  const listeners = {};
  const fakeDoc = {
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    removeEventListener: (type, fn) => {
      const list = listeners[type];
      if (!list) return;
      const at = list.indexOf(fn);
      if (at >= 0) list.splice(at, 1);
    },
  };
  const fakeWin = { matchMedia: () => ({ matches: false }) };
  const c = createRop1HostContext({
    patchPolicy: policy,
    screen: 'title',
    request: 1,
    token: 1,
    gate,
    ports: { createPlayer: media.createPlayer },
    catalogs: {},
    linkedText: [],
    manifest: {
      audioByName: new Map([['snd/_S_BG_08.ogg', { src: 'bg08.ogg' }]]),
      recordByName: new Map(),
      imageById: new Map(),
    },
  });
  c.doc = fakeDoc;
  c.win = fakeWin;
  c.runtime.document = fakeDoc;
  c.runtime.window = fakeWin;
  c.gameFrame = frame;
  assert.equal(c.buildTitleMenu(), true, 'real title menu builds');
  assert.equal(c.titleMenu.state.view, 'title');
  assert.equal(c.installFirstGestureHooks(c.audioOwner), true, 'gesture hooks register once');
  const fire = (type, event = {}) => {
    const fns = listeners[type] ?? [];
    for (const fn of [...fns]) fn({ type, isTrusted: true, ...event });
    return fns.length;
  };
  const startBgm8 = async () => {
    c.ensureTrack('bgm:8', c.request);
    await flush();
  };
  return {
    c,
    media,
    fire,
    startBgm8,
    setFrame: (value) => { c.gameFrame = value; },
    bumpRequest: () => { c.request = gate.issue(); },
  };
}

for (const pointerType of ['mouse', 'touch']) {
  test(`strict ${pointerType} pointerup after the reserve creates no BG08 before install`, async (t) => {
    const f = titleFixture(STRICT_ORIGINAL_POLICY);
    t.after(() => disposeRop1HostContext(f.c));
    const owner = f.c.audioOwner;

    // Boot clip is genuinely playing before the gesture (never blocked).
    await f.startBgm8();
    const boot = f.media.created[0];
    assert.equal(owner.snapshot().bgmKey, 'bgm:8');
    assert.equal(owner.snapshot().ok, true, 'BG08 is playing before dismissal');
    assert.equal(f.media.created.length, 1);
    assert.equal(f.media.plays.length, 1);
    assert.equal(boot.removed, false);

    // Pointerdown dispatch: reserve loader4, which frees the live clip.
    f.c.dispatchTitleTouch(120, 200);
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismissal reserved');
    assert.equal(f.c.titleMenu.state.view, 'title', 'main not installed yet');
    assert.equal(boot.removed, true, 'native stop frees the boot clip');
    assert.ok(boot.pauseCalls >= 1, 'boot clip was stopped');
    assert.equal(f.media.created.length, 1);
    assert.equal(f.media.plays.length, 1);

    // The same gesture's pointerup (and mouse click) reach the document
    // first-gesture unlock while the reserve still owns the dismissal.
    assert.ok(f.fire('pointerup', { pointerType, pointerId: 7 }) >= 1);
    await flush();
    assert.equal(f.media.created.length, 1, 'post-reserve pointerup must not create BG08');
    assert.equal(f.media.plays.length, 1, 'post-reserve pointerup must not play BG08');
    if (pointerType === 'mouse') {
      assert.ok(f.fire('click', { pointerType, pointerId: 7 }) >= 1);
      await flush();
      assert.equal(f.media.created.length, 1, 'post-reserve click must not create BG08');
      assert.equal(f.media.plays.length, 1);
    }

    // The install tick starts BG08 exactly once, from a fresh element.
    assert.equal(f.c.processNativeTitleDismiss(), true);
    await flush();
    assert.equal(f.c.titleMenu.state.view, 'main');
    assert.equal(f.media.created.length, 2, 'boot element plus exactly one install element');
    assert.equal(f.media.plays.length, 2);
    assert.equal(f.media.plays[1], f.media.created[1]);
    assert.equal(f.media.created[1].removed, false, 'install clip is live');
    assert.equal(owner.snapshot().bgmKey, 'bgm:8');
    assert.equal(owner.snapshot().ok, true);
  });
}

test('strict Enter: focused-button activation coalesces, dismissal restarts exactly once at install', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  const boot = f.media.created[0];
  assert.equal(f.c.audioOwner.snapshot().ok, true);

  // The handled native Enter reuses the trusted activation callback before
  // the owner dispatch; with BG08 already playing it must coalesce.
  f.c.activateFirstGesture({ key: 'Enter', isTrusted: true });
  await flush();
  assert.equal(f.media.created.length, 1, 'Enter activation coalesces onto the playing clip');
  assert.equal(f.media.plays.length, 1);

  f.c.dispatchTitleKey('ok');
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(boot.removed, true, 'reserve frees the boot clip');
  assert.equal(f.media.created.length, 1);

  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main');
  assert.equal(f.media.created.length, 2, 'exactly one install restart');
  assert.equal(f.media.plays.length, 2);
  assert.equal(f.media.plays[1], f.media.created[1]);
});

test('default patched: pointerup and dismissal keep the live BG08 element and playhead', async (t) => {
  const f = titleFixture(DEFAULT_PATCH_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  const boot = f.media.created[0];
  boot.currentTime = 12.5;
  assert.equal(f.c.audioOwner.snapshot().ok, true);

  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(boot.removed, false, 'B109 keeps the live clip across the reserve');

  assert.ok(f.fire('pointerup', { pointerType: 'mouse', pointerId: 7 }) >= 1);
  assert.ok(f.fire('click', { pointerType: 'mouse', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 1, 'patched unlock coalesces onto the kept clip');
  assert.equal(f.media.plays.length, 1);

  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main');
  assert.equal(f.media.created.length, 1, 'no install replacement in patched mode');
  assert.equal(f.media.plays.length, 1, 'no restart in patched mode');
  assert.equal(boot.removed, false);
  assert.equal(boot.currentTime, 12.5, 'playhead survives dismissal');
});

test('strict gated early gesture still resumes a blocked BG08; only the post-reserve unlock is held', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY, { blockFirstPlay: true, frame: 0 });
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  assert.equal(f.c.audioOwner.snapshot().blocked, true, 'boot play settled blocked');
  assert.equal(f.c.audioOwner.snapshot().ok, false);
  assert.equal(f.media.created.length, 1);
  assert.equal(f.media.plays.length, 1);

  // Gate still closed: the touch is inert (no reserve, no stop), and the
  // genuine gesture retry resumes BG08 on a fresh element.
  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), false, 'gated touch cannot reserve');
  assert.ok(f.fire('pointerup', { pointerType: 'touch', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 2, 'early unlock resumes the blocked clip');
  assert.equal(f.c.audioOwner.snapshot().ok, true);
  const resumed = f.media.created[1];
  assert.equal(resumed.removed, false);

  // Gate open: reserve frees the resumed clip; its pointerup creates
  // nothing, and the install tick is the single next start.
  f.setFrame(11);
  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(resumed.removed, true);
  assert.ok(f.fire('pointerup', { pointerType: 'touch', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 2, 'no BG08 between reserve and install');
  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main');
  assert.equal(f.media.created.length, 3, 'blocked boot + resume + one install element');
  assert.equal(f.media.plays.length, 3);
  assert.equal(f.media.plays[2], f.media.created[2]);
});

test('strict stale request after reserve: pending drops without install and a later unlock resumes on title', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  const boot = f.media.created[0];
  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(boot.removed, true);

  f.bumpRequest();
  assert.equal(f.c.nativeTitleDismissOwnsInput(), false, 'owner is stale once the request moves');

  // With no live dismissal owner, the gesture unlock is a genuine resume.
  assert.ok(f.fire('pointerup', { pointerType: 'mouse', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 2, 'stale-owner unlock resumes BG08 on title');
  assert.equal(f.media.created[1].removed, false);
  assert.equal(f.c.audioOwner.snapshot().ok, true);

  assert.equal(f.c.processNativeTitleDismiss(), false, 'stale pending cannot install');
  assert.equal(f.c.pendingNativeTitleDismiss, null);
  assert.equal(f.c.titleMenu.state.view, 'title');
  assert.equal(f.media.created.length, 2, 'stale process starts and stops nothing more');
  assert.equal(f.media.created[1].removed, false, 'resumed clip survives the stale drop');
});

test('strict already-installing: a pointerup after the install tick starts nothing further', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main');
  assert.equal(f.media.created.length, 2);
  const install = f.media.created[1];

  assert.ok(f.fire('pointerup', { pointerType: 'touch', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 2, 'post-install unlock coalesces onto the install clip');
  assert.equal(f.media.plays.length, 2);
  assert.equal(install.removed, false);

  assert.equal(f.c.processNativeTitleDismiss(), false, 'install consumes the reserve once');
  assert.equal(f.media.created.length, 2);
  assert.equal(f.media.plays.length, 2);
});

test('strict blocked install: a genuine pointerup while still installing recovers the install clip', async (t) => {
  // Negative control for the post-reserve hold: swallowing every retry
  // while a dismissal owner exists would strand a rejected install clip.
  // Once the install tick has begun (owner current, loading), a real
  // gesture retry must recover it — with no extra element before install.
  const f = titleFixture(STRICT_ORIGINAL_POLICY, { blockedPlayIndexes: [1] });
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  const boot = f.media.created[0];
  assert.equal(f.c.audioOwner.snapshot().ok, true);

  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(boot.removed, true, 'reserve frees the boot clip');
  assert.ok(f.fire('pointerup', { pointerType: 'touch', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 1, 'no extra BG08 before the install tick');
  assert.equal(f.media.plays.length, 1);

  // Install tick: the one restart attempt is autoplay-blocked and settles.
  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main');
  assert.equal(f.media.created.length, 2, 'boot plus the single install attempt');
  assert.equal(f.media.plays.length, 2);
  assert.equal(f.media.created[1].removed, true, 'blocked install element is released');
  assert.equal(f.c.audioOwner.snapshot().blocked, true);
  assert.equal(f.c.audioOwner.snapshot().ok, false);

  // The reserve is still the current owner and is still installing (its
  // release waits for the first main paint, which has not run here).
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismissal owner remains current');
  assert.equal(f.c.pendingNativeTitleDismiss?.loading, true, 'install is still in flight');

  // The genuine gesture path now recovers the install clip.
  assert.ok(f.fire('pointerup', { pointerType: 'touch', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 3, 'retry recreates the blocked install clip');
  assert.equal(f.media.plays.length, 3);
  assert.equal(f.media.plays[2], f.media.created[2]);
  assert.equal(f.media.created[2].removed, false);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.c.audioOwner.snapshot().ok, true, 'install clip recovered by the retry');
  assert.equal(f.c.processNativeTitleDismiss(), false, 'install still consumes the reserve once');
  assert.equal(f.media.created.length, 3);
});

test('strict title BGM off: reserve and install create nothing, re-enable on MAIN starts BG08', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  f.c.setBgmEnabled(false);
  assert.equal(f.c.bgmEnabled, false);
  await f.startBgm8();
  assert.equal(f.media.created.length, 0, 'BGM off starts no boot clip');

  f.c.dispatchTitleTouch(120, 200);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismissal still reserves');
  assert.ok(f.fire('pointerup', { pointerType: 'mouse', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 0, 'BGM-off unlock creates nothing after reserve');
  assert.equal(f.media.plays.length, 0);

  assert.equal(f.c.processNativeTitleDismiss(), true);
  await flush();
  assert.equal(f.c.titleMenu.state.view, 'main', 'install still completes on MAIN');
  assert.equal(f.media.created.length, 0, 'BGM-off install loads nothing');
  assert.equal(f.media.plays.length, 0);

  // Legitimate re-enable on MAIN goes through the options seam's unlock.
  f.c.setBgmEnabled(true);
  await flush();
  assert.equal(f.c.bgmEnabled, true);
  assert.equal(f.media.created.length, 1, 're-enable starts BG08 once on MAIN');
  assert.equal(f.media.plays.length, 1);
  assert.equal(f.media.plays[0], f.media.created[0]);
  assert.equal(f.media.created[0].removed, false);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.c.audioOwner.snapshot().ok, true);
});

test('strict no pending dismissal: pointerup coalesces and processing without an owner is inert', async (t) => {
  const f = titleFixture(STRICT_ORIGINAL_POLICY);
  t.after(() => disposeRop1HostContext(f.c));

  await f.startBgm8();
  const boot = f.media.created[0];
  assert.equal(f.c.processNativeTitleDismiss(), false, 'no reserve to process');
  assert.ok(f.fire('pointerup', { pointerType: 'mouse', pointerId: 7 }) >= 1);
  await flush();
  assert.equal(f.media.created.length, 1, 'genuine unlock coalesces onto the playing clip');
  assert.equal(f.media.plays.length, 1);
  assert.equal(boot.removed, false);
  assert.equal(f.c.titleMenu.state.view, 'title');
});
