/** PKG-G audio + background lifecycle (R17/R57/R58/R59/R60/R20).
 *
 * Real production behavior, never source-string checks: the ACTUAL
 * `createAudioOwner` / `installFirstGestureHooks` / `toggleFullscreen` /
 * `playEffectSound` / `previewMenuSound` bodies are extracted from
 * `src/app.js` (never re-typed, never imported — the app module boots on
 * import) and executed in a `node:vm` sandbox with controlled fakes, plus
 * the ACTUAL background-lifecycle listener block. Fails closed on shape
 * change (exactly-one-match assertions, no fallbacks).
 *
 * Native evidence: GameFrame_HideNotify 0x3d768 (SM_StopSound,
 * PlaytimePause(1), TimerPause(1)), MainFrame_HideNotify 0x4e294
 * (MyTimer_unSetTimer, Stop), GameFrame_ShowNotify 0x3d748 (SM_PlayBg(1),
 * PlaytimePause(0), TimerPause(0)); onMsgLoadMap 0x50bfc -> releaseMap
 * 0x50b70 -> res_freeBGMSound 0x5c62c + CheckAndPlayBGM 0x5ca8c (restart
 * from 0); SM_SetPlayEff 0x5c280 inert (PlayLoadedEffect 0x5c64c has no
 * gate); SM_SetVolume(level*20); immersive enterImmersiveMode +
 * portrait screenOrientation=1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
const topLevel = (() => {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const fns = new Map();
  const consts = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (fns.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      fns.set(node.id.name, node);
    } else if (node?.type === 'VariableDeclaration') {
      for (const decl of node.declarations) {
        if (decl.id?.type === 'Identifier') consts.set(decl.id.name, node);
      }
    }
  }
  return { fns, consts };
})();
function fnSource(name) {
  const node = topLevel.fns.get(name);
  assert.ok(node, `missing actual source function ${name}`);
  return appSource.slice(node.start, node.end);
}
function constSource(name) {
  const node = topLevel.consts.get(name);
  assert.ok(node, `missing actual source const ${name}`);
  return appSource.slice(node.start, node.end);
}
// Exactly one background-lifecycle guard block (the visibilitychange owner).
function lifecycleBlockSource() {
  const marker = "document.addEventListener('visibilitychange'";
  const at = appSource.indexOf(marker);
  assert.ok(at > 0, 'lifecycle marker present');
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'lifecycle guard present');
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('lifecycle block unbalanced');
}

const OWNER_DEFS = [
  'createAudioGuard',
  'isAutoplayBlockError',
  'releaseAudioElement',
  'mediaErrorOf',
  'installFirstGestureHooks',
  'createAudioOwner',
].map(fnSource).join('\n')
  + `\n${constSource('NATIVE_EFFECT_HANDLES')}\n${constSource('SFX_GATED_BY_SFX_OPTION')}`;

// Cross-realm helpers (players + optional AudioContext factory) installed
// before creating the owner inside the sandbox.
function ownerFixtureWithHelpers({ withGain = false, suspended = false, nativeSoundPool = false } = {}) {
  const log = { created: [], plays: [], notices: [] };
  const gains = [];
  const ctxState = { resumes: 0 };
  const sandbox = {
    __log: log,
    __gains: gains,
    __ctxState: ctxState,
    __suspended: suspended,
    __withGain: withGain,
    __nativeSoundPool: nativeSoundPool,
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(OWNER_DEFS, context);
  vm.runInContext(
    `function __makePlayer(src) {
      const el = {
        src, volume: 1, currentTime: 7.5, loop: false, paused: false,
        removed: false, loads: 0, onended: null, onerror: null,
        play() { el.paused = false; __log.plays.push(el); return Promise.resolve(); },
        pause() { el.paused = true; },
        load() { el.loads += 1; },
        removeAttribute() { el.removed = true; },
      };
      __log.created.push(el);
      return el;
    }
    function __audioContextFactory() {
      const ctx = {
        state: __suspended ? 'suspended' : 'running',
        destination: {},
        createMediaElementSource(el) {
          return { connect() {} };
        },
        createGain() {
          const gain = { gain: { value: -1 }, connect() {} };
          __gains.push(gain);
          return gain;
        },
        resume() {
          __ctxState.resumes += 1;
          ctx.state = 'running';
          return Promise.resolve();
        },
      };
      return ctx;
    }
    var owner = createAudioOwner({
      createPlayer: (src) => __makePlayer(src),
      notify: (message) => { __log.notices.push(String(message)); },
      noticeSeqOf: () => 0,
      createAudioContext: __withGain ? __audioContextFactory : undefined,
      nativeSoundPool: __nativeSoundPool,
    });`,
    context,
  );
  const owner = vm.runInContext('owner', context);
  return { log, gains, ctxState, context, owner };
}
const flush = async (rounds = 5) => {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve();
};

test('same-key re-request coalesces without a new element', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'pending');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'coalesced-playing');
  assert.equal(log.created.length, 1, 'no replacement player spun');
});

test('markRoomTransition restarts the same key from offset 0 (R57)', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'pending');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.markRoomTransition(), true);
  const outcome = owner.startBgm('bgm:1', 'a.ogg');
  assert.ok(outcome === 'pending' || outcome === 'retried', `restart, got ${outcome}`);
  assert.equal(log.created.length, 2, 'fresh element created');
  assert.equal(log.created[1].currentTime, 0, 'restart from offset 0');
  assert.equal(log.created[0].removed, true, 'old clip released (res_freeBGMSound)');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  // One-shot: consumed, so the next same-key request coalesces again.
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'coalesced-playing');
  assert.equal(log.created.length, 2, 'no further replacement');
});

// onMsgLoadMap 0x50c08 -> releaseMap 0x50bdc -> SM_ReleaseBgSnd
// frees the clip while retaining _iBgIdx. SM_CheckReloadBg 0x5c2e0..0x5c308
// compares only that ID; onMsgMapEvent 0x397f4..0x39800 skips equal IDs.
// CheckAndPlayBGM 0x5ca70..0x5ca78 cannot reload current ID 0xff.
// Approved ROP1-B58 (S16-04) / ROP1-B75 (S19-06): reload freed clip so map106 plays BGM7.
for (const route of [0, 1]) test(`ROP1-B58 / ROP1-B75: shipped opening route ${route} reloads and plays in map106`, async () => {
  const s = new GameSession({
    mapsJson: JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url))),
    spritesJson: JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url))),
  });
  const { owner, log, context } = ownerFixtureWithHelpers();
  context.session = s;
  vm.runInContext(fnSource('nativeMapBgmKey'), context);
  const transitions = [];
  async function service() {
    const effects = s.drainEffects();
    for (const entry of effects.filter(e => e.type === 'mapEnter')) {
      const key = context.nativeMapBgmKey(effects, entry);
      const reload = owner.markRoomTransition({ nativePack1: true, key });
      owner.startBgm(key, `${key}.ogg`, { nativeRoom: true, nativeMapLoad: true });
      await flush();
      transitions.push({ mapId: entry.mapId, key, reload, phase: owner.snapshot().nativeRoomPhase });
    }
    owner.serviceNativeBgm(); // EventMgr owner, never GameFrame's first draw.
    if (s.mapId === 106) {
      assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
      assert.equal(log.plays.length, 2, 'map106 reloads and plays BGM7');
    }
  }
  s.startNewGame({ route });
  await service();
  for (let frame = 0; frame < 2000 && s.mapId !== 0; frame++) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick();
    s.didRender();
    await service();
  }
  assert.deepEqual(transitions, [
    { mapId: 105, key: 'bgm:7', reload: true, phase: 'playing' },
    { mapId: 106, key: 'bgm:7', reload: true, phase: 'playing' },
    { mapId: 0, key: 'bgm:2', reload: true, phase: 'playing' },
  ]);
  assert.deepEqual(log.plays.map(player => player.src), ['bgm:7.ogg', 'bgm:7.ogg', 'bgm:2.ogg']);
  assert.equal(log.created.length, 3);
  assert.equal(log.created[0].removed, true, 'the map105 clip was actually freed');
});

// SM_CheckReloadBg 0x5c2e0 returns 0 for a same index in the APK.
// Under Approved ROP1-B58 (S16-04) and ROP1-B75 (S19-06), every non-null Pack1
// room transition reloads the destination track immediately (both 105->106 and equal-index rooms).
test('Approved ROP1-B58 (S16-04) / ROP1-B75 (S19-06): equal-key room transitions reload immediately', async () => {
  const { owner, log } = ownerFixtureWithHelpers();
  assert.equal(owner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  owner.startBgm('bgm:2', 'bgm:2.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(owner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected');
  owner.startBgm('bgm:2', 'bgm:2.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(log.plays.length, 2);
});

test('hidden pause settles the slot; only an explicit retry recreates (R17)', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.pauseBgm(), 'paused');
  assert.equal(log.created[0].paused, true, 'element paused in place');
  assert.equal(owner.snapshot().ok, false, 'slot settled, not playing');
  assert.equal(
    owner.startBgm('bgm:1', 'a.ogg'),
    'coalesced-blocked',
    'background ticks must not spin replacements',
  );
  assert.equal(log.created.length, 1, 'no replacement without a retry');
  assert.equal(owner.startBgm('bgm:1', 'a.ogg', { retry: true }), 'retried');
  assert.equal(log.created.length, 2, 'explicit retry recreates');
});

test('Pack1 volume row updates kept live BGM and live SFX immediately (R59 / ROP1-B96)', async () => {
  // Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 freed BGM in the APK so
  // SM_SetVolume 0x5c4dc only saw effects while PlayBgmSound 0x5c6fc -> SetBgmVolume 0x5c4e0
  // applied the stored level on reload. Pack 1 keeps the live clip across Options, so
  // setVolume updates the live BGM GainNode / element volume immediately as well.
  const live = ownerFixtureWithHelpers({ withGain: true, nativeSoundPool: true });
  live.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  assert.equal(live.gains.length, 1, 'BGM routed through a GainNode');
  assert.equal(live.gains[0].gain.value, 1, 'level 5 is unity');
  assert.equal(live.owner.playSfx('eff.ogg'), 'pending-load', 'Pack1 sample waits for decode readiness');
  live.log.created[1].oncanplaythrough();
  await flush();
  assert.equal(live.gains.length, 2, 'SFX routed through its own GainNode');
  live.owner.setVolume(0);
  assert.equal(live.gains[0].gain.value, 0, 'kept Pack1 BGM applies row 0 immediately');
  assert.equal(live.gains[1].gain.value, 0, 'live SFX applies row 0 immediately');
  live.owner.setVolume(3);
  // Approved ROP1-B23 (S08-13) / ROP1-B96 (S16-03): level 3 scales linearly to 3/5 = 0.6 on both kept Pack1 BGM and live SFX.
  assert.equal(live.gains[0].gain.value, 0.6, 'kept Pack1 BGM follows the linear level immediately');
  assert.equal(live.gains[1].gain.value, 0.6, 'live SFX follows the new level immediately');
  live.owner.setVolume(0);
  assert.equal(live.gains[0].gain.value, 0, 'kept Pack1 BGM mutes again on level 0');
  live.owner.stopBgm();
  live.owner.startBgm('bgm:2', 'b.ogg');
  await flush();
  assert.equal(live.gains.length, 3, 'a later BGM gets a fresh gain');
  assert.equal(live.gains[2].gain.value, 0, 'the next BGM starts at the stored level');
  // Without an AudioContext the legacy element volume still applies.
  const plain = ownerFixtureWithHelpers({ withGain: false, nativeSoundPool: true });
  plain.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  plain.owner.setVolume(0);
  assert.equal(plain.log.created[0].volume, 0, 'kept element fallback applies row 0 immediately');
  plain.owner.setVolume(2);
  assert.equal(plain.log.created[0].volume, 0.4, 'kept element fallback scales level 2 linearly to 0.4');
  plain.owner.setVolume(0);
  plain.owner.stopBgm();
  plain.owner.startBgm('bgm:2', 'b.ogg');
  assert.equal(plain.log.created[1].volume, 0, 'next element fallback uses the stored level');

  const legacy = ownerFixtureWithHelpers({ withGain: true });
  legacy.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  legacy.owner.setVolume(0);
  assert.equal(legacy.gains[0].gain.value, 0, 'legacy packs keep updating live BGM');
});

test('gesture retry resumes a suspended audio graph (R59)', async () => {
  const { ctxState, owner } = ownerFixtureWithHelpers({ withGain: true, suspended: true });
  owner.startBgm('bgm:1', 'a.ogg', { retry: true });
  await flush();
  assert.equal(ctxState.resumes, 1, 'context resumed inside the gesture path');
});

function runPlayEffect({ gated, sfxOn = true, muted = false, gateCurrent = true, entry = { src: 's.ogg' } } = {}) {
  const played = [];
  const notices = [];
  const runner = new Function(
    'soundId', 'token', 'muted', 'SFX_GATED_BY_SFX_OPTION', 'sfxEnabled',
    'gate', 'sfxEntry', 'notify', 'audioOwner',
    `${fnSource('playEffectSound')}\nreturn playEffectSound(soundId, token);`,
  );
  runner(
    4, 'tok', muted, gated, sfxOn,
    { isCurrent: () => gateCurrent },
    () => entry,
    (message) => { notices.push(String(message)); },
    { playSfx: (src) => { played.push(src); return 'pending'; } },
  );
  return { played, notices };
}
function runPreviewMenu({ gated, sfxOn = true, muted = false, entry = { src: 'm.ogg' } } = {}) {
  const played = [];
  const notices = [];
  const runner = new Function(
    'muted', 'SFX_GATED_BY_SFX_OPTION', 'sfxEnabled',
    'sfxEntry', 'notify', 'audioOwner',
    `${fnSource('previewMenuSound')}\nreturn previewMenuSound();`,
  );
  runner(
    muted, gated, sfxOn,
    () => entry,
    (message) => { notices.push(String(message)); },
    { playSfx: (src) => { played.push(src); return 'pending'; } },
  );
  return { played, notices };
}

test('SFX row honors the approved Pack1 effect-off correction (ROP1-B51)', () => {
  const valueSrc = constSource('SFX_GATED_BY_SFX_OPTION');
  assert.ok(/SFX_GATED_BY_SFX_OPTION\s*=\s*true/.test(valueSrc), 'the approved correction is unconditional');
  // The native citation lives in the comment owning the declaration
  // (comments are outside the VariableDeclaration range by spec).
  const declAt = appSource.indexOf('export const SFX_GATED_BY_SFX_OPTION');
  assert.ok(declAt > 0, 'single policy declaration present');
  assert.ok(
    appSource.slice(Math.max(0, declAt - 900), declAt).includes('0x5c280'),
    'native address cited at the policy switch',
  );
  const gated = new Function(`return ${valueSrc.match(/= ([^;]+);/)[1]}`)();
  assert.deepEqual(runPlayEffect({ gated, sfxOn: false }).played, []);
  assert.deepEqual(runPlayEffect({ gated, muted: true }).played, []);
  assert.deepEqual(runPlayEffect({ gated, gateCurrent: false }).played, []);
  assert.deepEqual(runPreviewMenu({ gated, sfxOn: false }).played, []);
  assert.deepEqual(runPreviewMenu({ gated, muted: true }).played, []);
  assert.deepEqual(runPlayEffect({ gated, sfxOn: true }).played, ['s.ogg']);
  assert.deepEqual(runPreviewMenu({ gated, sfxOn: true }).played, ['m.ogg']);
  // Missing assets stay truthful instead of inventing sound.
  const missing = runPlayEffect({ gated, entry: null });
  assert.deepEqual(missing.played, []);
  assert.ok(missing.notices.some((text) => /효과음 4번 자료가 없습니다/.test(text)));
});

function gestureFixture({ coarse = true, withDocument = true } = {}) {
  const listeners = {};
  const calls = { full: 0, unlock: 0, resume: 0 };
  const sandbox = {
    __calls: calls,
    __listeners: listeners,
    __coarse: coarse,
  };
  if (withDocument) {
    sandbox.document = {
      addEventListener: (type, fn) => {
        (listeners[type] ??= []).push(fn);
      },
    };
    sandbox.window = {
      matchMedia: () => ({ matches: coarse }),
    };
  }
  const context = vm.createContext(sandbox);
  vm.runInContext(
    `${fnSource('installFirstGestureHooks')}
    function toggleFullscreen() { __calls.full += 1; return null; }
    function unlockAudio() { __calls.unlock += 1; }
    var __owner = { resumeAudio() { __calls.resume += 1; return true; } };
    var __installed = installFirstGestureHooks(__owner);
    var __reinstalled = installFirstGestureHooks(__owner);`,
    context,
  );
  const fire = (type, event) => {
    const fns = vm.runInContext(`__listeners[${JSON.stringify(type)}] ?? []`, context);
    // Listeners close over the sandbox realm; invoke them from inside it.
    vm.runInContext(
      `(__listeners[${JSON.stringify(type)}] ?? []).forEach((fn) => fn(__event))`,
      Object.assign(context, { __event: event }),
    );
    return fns.length;
  };
  return { calls, listeners, context, fire };
}

test('first gesture unlocks audio and attempts fullscreen once (R20/R60)', () => {
  const fix = gestureFixture({ coarse: true });
  assert.equal(vm.runInContext('__installed', fix.context), true, 'hooks register');
  assert.equal(vm.runInContext('__reinstalled', fix.context), false, 'exactly once per page');
  assert.ok((fix.listeners.pointerup ?? []).length >= 1, 'pointerup wired (activation event)');
  assert.ok((fix.listeners.click ?? []).length >= 1, 'document click delegates overlay buttons');
  assert.ok((fix.listeners.keydown ?? []).length >= 1, 'keydown wired');
  // A touch pointerup (activation-triggering, unlike pointerdown) retries
  // audio AND attempts the immersive shell once.
  assert.ok(fix.fire('pointerup', { isTrusted: true }) >= 1);
  assert.equal(fix.calls.unlock, 1, 'audio retried on pointerup');
  assert.equal(fix.calls.resume, 1, 'graph resumed on pointerup');
  assert.equal(fix.calls.full, 1, 'fullscreen attempted once');
  fix.fire('pointerup', { isTrusted: true });
  assert.equal(fix.calls.unlock, 2, 'audio retry stays live');
  assert.equal(fix.calls.full, 1, 'fullscreen never re-attempted');
  // Overlay DOM button activation reaches the same path via click.
  fix.fire('click', { isTrusted: true });
  assert.equal(fix.calls.unlock, 3, 'overlay button activation unlocks');
  // Untrusted synthetic events never drive shell or audio.
  fix.fire('pointerup', { isTrusted: false });
  assert.equal(fix.calls.unlock, 3, 'untrusted event ignored');
  assert.equal(fix.calls.full, 1, 'untrusted event never fullscreens');
});

test('handled native Enter reuses the trusted gesture callback before owner activation', () => {
  const fix = gestureFixture({ coarse: true });
  assert.equal(vm.runInContext(
    'installFirstGestureHooks.activate === __listeners.pointerup[0] && installFirstGestureHooks.activate === __listeners.click[0]',
    fix.context,
  ), true, 'the seam is the existing callback, with its existing owner and latches');
  vm.runInContext(`
    var __order = [];
    __owner.resumeAudio = () => { __order.push('resume'); __calls.resume += 1; return true; };
    unlockAudio = () => { __order.push('unlock'); __calls.unlock += 1; };
    toggleFullscreen = () => { __order.push('immersive'); __calls.full += 1; return null; };
    installFirstGestureHooks.activate({ key: 'Enter', isTrusted: false });
  `, fix.context);
  assert.deepEqual(fix.calls, { full: 0, unlock: 0, resume: 0 }, 'synthetic Enter stays inert');
  vm.runInContext('installFirstGestureHooks.activate({ key: "Enter", isTrusted: true });', fix.context);
  assert.deepEqual(fix.calls, { full: 1, unlock: 1, resume: 1 });
  assert.deepEqual(Array.from(vm.runInContext('__order', fix.context)), ['resume', 'unlock', 'immersive']);
  fix.fire('pointerup', { isTrusted: true });
  assert.deepEqual(fix.calls, { full: 1, unlock: 2, resume: 2 }, 'existing pointer path and fullscreen latch remain live');
});

test('fine-pointer devices keep audio unlock but never auto-fullscreen', () => {
  const fix = gestureFixture({ coarse: false });
  fix.fire('pointerup', { isTrusted: true });
  assert.equal(fix.calls.unlock, 1, 'audio still retried');
  assert.equal(fix.calls.full, 0, 'desktop keeps the F alias only');
});

test('gesture hooks are inert without a DOM', () => {
  const fix = gestureFixture({ withDocument: false });
  assert.equal(vm.runInContext('__installed', fix.context), false);
});

function fullscreenFixture({ docOver = {}, elOver = {}, orientOver } = {}) {
  const calls = { request: 0, webkitRequest: 0, exit: 0, locked: [], notices: [] };
  const sandbox = {
    __calls: calls,
    notify: (message) => { calls.notices.push(String(message)); },
    document: {
      fullscreenElement: null,
      webkitFullscreenElement: undefined,
      fullscreenEnabled: true,
      exitFullscreen: () => { calls.exit += 1; return Promise.resolve(); },
      documentElement: {
        requestFullscreen: () => { calls.request += 1; return Promise.resolve(); },
        ...elOver,
      },
      ...docOver,
    },
    window: {
      screen: {
        orientation: {
          lock: (mode) => { calls.locked.push(mode); return Promise.resolve(); },
        },
      },
    },
  };
  if (orientOver === null) sandbox.window.screen.orientation = undefined;
  const context = vm.createContext(sandbox);
  vm.runInContext(`${fnSource('toggleFullscreen')}\nvar __out = toggleFullscreen();`, context);
  return { calls, context };
}

test('toggleFullscreen enters fullscreen then portrait-locks (R20)', async () => {
  const fix = fullscreenFixture();
  await fix.context.__out;
  await flush();
  assert.equal(fix.calls.request, 1, 'unprefixed API used');
  assert.deepEqual(fix.calls.locked, ['portrait'], 'portrait locked after entry');
  assert.deepEqual(fix.calls.notices, [], 'no error surface on success');
});

test('toggleFullscreen failures notify instead of the reload-only error panel', async () => {
  const denied = fullscreenFixture({
    elOver: {
      requestFullscreen: () => Promise.reject(new Error('denied')),
    },
  });
  await denied.context.__out.catch(() => {});
  await flush();
  assert.ok(denied.calls.notices.length >= 1, 'failure surfaced as a notice');
  assert.deepEqual(denied.calls.locked, [], 'no lock after a denial');
  const webkitCalls = { request: 0, webkitRequest: 0, exit: 0, locked: [], notices: [] };
  const webkitSandbox = {
    notify: (message) => { webkitCalls.notices.push(String(message)); },
    document: {
      fullscreenElement: null,
      fullscreenEnabled: false,
      documentElement: {
        requestFullscreen: undefined,
        webkitRequestFullscreen: () => { webkitCalls.webkitRequest += 1; },
      },
    },
    window: {
      screen: { orientation: { lock: (mode) => { webkitCalls.locked.push(mode); } } },
    },
  };
  const webkitContext = vm.createContext(webkitSandbox);
  vm.runInContext(`${fnSource('toggleFullscreen')}\ntoggleFullscreen();`, webkitContext);
  await flush();
  assert.equal(webkitCalls.webkitRequest, 1, 'prefixed iOS API used when unprefixed is absent');
  assert.deepEqual(webkitCalls.locked, ['portrait'], 'portrait lock still attempted');
  assert.deepEqual(webkitCalls.notices, [], 'prefixed success never notifies');
});

test('toggleFullscreen exits when already fullscreen and hints when unavailable', async () => {
  const fix = fullscreenFixture({ docOver: { fullscreenElement: {} } });
  await flush();
  assert.equal(fix.calls.exit, 1, 'exit path used');
  const none = fullscreenFixture({
    docOver: { fullscreenEnabled: false, webkitFullscreenEnabled: false },
    elOver: { requestFullscreen: undefined },
  });
  await flush();
  assert.equal(none.calls.request, 0, 'nothing attempted');
  assert.ok(none.calls.notices.length >= 1, 'unavailability hinted, never reportError');
});

function lifecycleFixture({ bgmLive = true, packId = 1, secondary = null, screen = 'game', timerRunning = true, minigameId = null, wait = null, retainedBgmKey = 'bgm:1' } = {}) {
  const calls = {
    pauseTimer: 0, resumeTimer: 0, pauseBgm: 0, ensureTrack: [], setActive: [], order: [],
  };
  const docListeners = {};
  const winListeners = {};
  const sandbox = {
    __calls: calls,
    GAME_PACK: { id: packId },
    pack1HostBoundary: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null,
    pendingAppTimerResume: null,
    session: { gamePack: { id: packId }, snapshot: () => sandbox.lastSnap },
    lastSnap: { wait: minigameId === null ? wait : 'minigame' },
    nativeMenu: { isOpen: () => secondary !== null }, minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    Date: { now: () => sandbox.clock }, playtimeMs: 0,
    timerRun: { running: timerRunning, remainingMs: 299395, endsAt: 316395, minutes: 5 },
    clock: 17000,
    gameTouchClock: () => sandbox.clock,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    appHidden: false,
    lastTick: 12345,
    document: {
      hidden: false,
      addEventListener: (type, fn) => {
        (docListeners[type] ??= []).push(fn);
      },
    },
    window: {
      addEventListener: (type, fn) => {
        (winListeners[type] ??= []).push(fn);
      },
    },
    pauseTimer: () => {
      calls.pauseTimer += 1; calls.order.push('pauseTimer');
      if (sandbox.timerRun.running) sandbox.timerRun = { ...sandbox.timerRun, running: false };
    },
    resumeTimer: () => {
      calls.resumeTimer += 1;
      sandbox.timerRun = { ...sandbox.timerRun, running: true, endsAt: sandbox.clock + sandbox.timerRun.remainingMs };
    },
    audioOwner: {
      snapshot: () => ({ ok: bgmLive, pending: false, nativeRoomKey: retainedBgmKey }),
      pauseBgm: () => { calls.pauseBgm += 1; calls.order.push('pauseBgm'); bgmLive = false; return 'paused'; },
    },
    mg: minigameId === null
      ? null
      : { id: minigameId, controller: { setActive: (active) => { calls.setActive.push(active); calls.order.push('setActive'); } } },
    paused: false,
    screen,
    secondary,
    request: 7,
    lastPlaytimeTick: 12345,
    ensureTrack: (key, token, opts) => { calls.ensureTrack.push([key, token, opts]); bgmLive = true; },
    desiredTrackKey: () => 'bgm:1',
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(['isOptionsAudioHeld', 'pack1MinigameTrackKey', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible',
    'shouldSkipVisibleBlurForFocusLoss', 'shouldSkipKeyReleaseOnBlur']
    .map(fnSource).join('\n') + '\n' + lifecycleBlockSource(), context);
  const fire = (target, type, hidden, event) => {
    if (hidden !== undefined) context.document.hidden = hidden;
    const table = target === 'document' ? docListeners : winListeners;
    assert.ok((table[type] ?? []).length >= 1, `${target} ${type} wired`);
    vm.runInContext(
      `__fireTable[${JSON.stringify(type)}].forEach((fn) => fn(__fireEvent))`,
      Object.assign(context, {
        __fireTable: table,
        __fireEvent: event,
      }),
    );
  };
  return { calls, context, fire, docListeners, winListeners };
}

test('hidden freezes clocks and BGM; visible resumes through the gesture-safe path (R17)', () => {
  const fix = lifecycleFixture({ bgmLive: true });
  fix.fire('document', 'visibilitychange', true);
  assert.equal(fix.calls.pauseTimer, 1, 'gas timer paused (TimerPause(1))');
  assert.equal(vm.runInContext('lastPlaytimeTick', fix.context), 17000, 'room Hide banks the wall-clock partial interval');
  assert.equal(fix.calls.pauseBgm, 1, 'BGM paused (SM_StopSound)');
  assert.deepEqual(fix.calls.setActive, [], 'the GameFrame fixture has no minigame owner');
  fix.fire('document', 'visibilitychange', false);
  assert.equal(fix.calls.resumeTimer, 1, 'gas timer resumed (TimerPause(0))');
  assert.equal(vm.runInContext('lastPlaytimeTick', fix.context), 17000, 'room Show uses its wall-clock anchor');
  assert.equal(fix.calls.ensureTrack.length, 1, 'BGM restarted (SM_PlayBg(1))');
  // Cross-realm option object: compare structurally, not by prototype.
  assert.equal(fix.calls.ensureTrack[0][0], 'bgm:1', 'desired track key re-issued');
  assert.equal(fix.calls.ensureTrack[0][1], 7, 'live request token reused');
  assert.equal(fix.calls.ensureTrack[0][2] && fix.calls.ensureTrack[0][2].retry, true, 'gesture-safe retry path');
  assert.deepEqual(fix.calls.setActive, [], 'mini activation is covered by the explicit mini owner cases');
});

test('Pack1 mounted minigame resumes its native clip after app suspension', () => {
  for (const [id, key] of [
    [1, 'bgm:3'],
    [3, 'bgm:2'],
    [4, 'bgm:2'],
    [5, 'bgm:2'],
    [6, 'bgm:2'],
    // MiniGame_LoadRes 0x56278 reserves the inherited index for 0/2;
    // Show is Null for these IDs, and the frame-tail checker restores it.
    [0, 'bgm:2'],
    [2, 'bgm:3'],
  ]) {
    const fix = lifecycleFixture({ bgmLive: true, minigameId: id, retainedBgmKey: key });
    fix.fire('document', 'visibilitychange', true);
    fix.fire('document', 'visibilitychange', false);
    assert.equal(fix.calls.ensureTrack.length, 1, `minigame ${id} resumes once`);
    assert.equal(fix.calls.ensureTrack[0][0], key, `minigame ${id} selects native audio`);
    assert.equal(fix.calls.ensureTrack[0][1], 7, 'current request is retained');
    assert.equal(fix.calls.ensureTrack[0][2]?.retry, true, 'autoplay retry path is retained');
  }
  const otherPack = lifecycleFixture({ packId: 2, minigameId: 3 });
  otherPack.fire('document', 'visibilitychange', true);
  otherPack.fire('document', 'visibilitychange', false);
  assert.equal(otherPack.calls.ensureTrack[0][0], 'bgm:1', 'other packs keep room-track policy');
});

test('visible without a live hidden pause restarts nothing; iOS/blur hooks share the owners', () => {
  const idle = lifecycleFixture({ bgmLive: false });
  idle.fire('document', 'visibilitychange', false);
  assert.equal(idle.calls.resumeTimer, 0, 'a show without a hide receipt cannot resume gas');
  assert.equal(idle.calls.ensureTrack.length, 0, 'silent BGM never spins a player');
  const fix = lifecycleFixture({ bgmLive: true });
  fix.fire('document', 'pagehide');
  assert.equal(fix.calls.pauseTimer, 1, 'pagehide pauses (iOS suspend)');
  assert.equal(fix.calls.pauseBgm, 1, 'pagehide pauses BGM');
  fix.fire('document', 'pageshow');
  assert.equal(fix.calls.ensureTrack.length, 1, 'pageshow restarts BGM');
  fix.fire('window', 'blur', true);
  assert.equal(fix.calls.pauseTimer, 2, 'blur pauses (nativeFocusLost)');
  fix.fire('window', 'focus');
  assert.equal(fix.calls.resumeTimer, 2, 'focus resumes (nativeFocusGained)');
  assert.equal(fix.calls.ensureTrack.length, 2, 'focus restarts BGM once per hide');
});

test('Pack1 overlapping hide notifications retain one BGM resume intent', () => {
  for (const hides of [
    [['window', 'blur', true], ['document', 'visibilitychange', true]],
    [['document', 'visibilitychange', true], ['window', 'blur', true], ['document', 'pagehide']],
  ]) {
    const fix = lifecycleFixture();
    for (const event of hides) fix.fire(...event);
    assert.equal(fix.calls.ensureTrack.length, 0);
    fix.fire('document', 'visibilitychange', false);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 1, 'resume once after overlapping hides');
    assert.equal(fix.calls.ensureTrack[0][2].retry, true);
  }
  const idle = lifecycleFixture({ bgmLive: false });
  idle.fire('window', 'blur', true);
  idle.fire('document', 'visibilitychange', true);
  idle.fire('document', 'visibilitychange', false);
  assert.equal(idle.calls.ensureTrack.length, 0, 'do not start a previously silent track');
  const otherPack = lifecycleFixture({ packId: 2 });
  otherPack.fire('window', 'blur', true);
  otherPack.fire('document', 'visibilitychange', true);
  otherPack.fire('document', 'visibilitychange', false);
  assert.equal(otherPack.calls.ensureTrack.length, 0, 'retain other packs existing behavior');
});

test('Pack1 Options foreground consumes the hidden intent without restarting its freed BGM', () => {
  for (const screen of ['title', 'game']) {
    const fix = lifecycleFixture({ secondary: { kind: 'options' }, screen, timerRunning: false });
    fix.fire('window', 'blur', true);
    fix.fire('document', 'visibilitychange', true);
    fix.fire('document', 'visibilitychange', false);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 0, `${screen} Options still owns audio`);
    assert.equal(fix.calls.resumeTimer, 0, 'the Options-owned paused timer stays paused');
    fix.context.secondary = null;
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 0, 'closing Options cannot replay a consumed foreground intent');
  }
});

test('Pack1 paused EventMgr gas survives both lifecycle listeners and repeated Show', () => {
  const fix = lifecycleFixture({ timerRunning: false, wait: 'dialogue' });
  const timer = fix.context.timerRun;
  fix.fire('document', 'visibilitychange', true);
  fix.context.onAppHidden();
  fix.fire('document', 'visibilitychange', false);
  fix.context.onAppVisible();
  const anchor = fix.context.lastTick;
  fix.context.clock += 25;
  fix.fire('window', 'focus');
  fix.context.onAppVisible();
  assert.equal(fix.calls.resumeTimer, 0, 'audio-only Show cannot unpause EventMgr gas');
  assert.equal(fix.context.timerRun, timer, 'the paused timer identity is preserved');
  assert.equal(timer.remainingMs, 299395);
  assert.equal(timer.running, false);
  assert.equal(anchor + 55, 17030, 'ordinary EventMgr Process first becomes due at30ms');
  assert.equal(fix.context.lastTick, anchor, 'the later clock listener and duplicate Show retain the deadline');
});

test('Pack1 live gas resumes once after overlapping hide notifications across both listeners', () => {
  const fix = lifecycleFixture();
  fix.fire('window', 'blur', true);
  fix.context.onAppHidden();
  fix.fire('document', 'visibilitychange', true);
  fix.context.onAppHidden();
  fix.fire('document', 'pagehide');
  const pausedTimer = fix.context.timerRun;
  assert.equal(pausedTimer.running, false);
  fix.fire('document', 'visibilitychange', false);
  fix.context.onAppVisible();
  const anchor = fix.context.lastTick;
  fix.context.clock += 25;
  fix.fire('window', 'focus');
  fix.context.onAppVisible();
  assert.equal(fix.calls.resumeTimer, 1, 'the first live intent is consumed once');
  assert.equal(fix.context.timerRun.running, true);
  assert.notEqual(fix.context.timerRun, pausedTimer);
  assert.equal(fix.context.timerRun.remainingMs, 299395);
  assert.equal(fix.context.lastTick, anchor);
});

test('Pack1 replaced timer, session or request cannot inherit an app-hide resume receipt', () => {
  for (const replace of [
    fix => { fix.context.timerRun = { ...fix.context.timerRun }; },
    fix => { fix.context.session = { gamePack: { id: 1 } }; },
    fix => { fix.context.request += 1; },
  ]) {
    const fix = lifecycleFixture();
    fix.fire('window', 'blur', true);
    replace(fix);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.resumeTimer, 0, 'stale show cannot resume a successor owner');
    assert.equal(fix.context.lastTick, 12345, 'stale show cannot re-anchor a successor owner');
    assert.equal(fix.context.pendingAppTimerResume, null, 'stale intent is consumed');
  }
});

test('other packs retain their existing Options foreground BGM retry', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const fix = lifecycleFixture({ packId, secondary: { kind: 'options' } });
    fix.fire('window', 'blur', true);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 1, `Pack${packId} keeps its legacy path`);
    assert.equal(fix.calls.ensureTrack[0][2].retry, true);
  }
});

test('Pack1 hide flushes tracked touch UPs before pausing timer and BGM (v6 app FIFO)', () => {
  // v6 pauseGuestForActivity (mid 198 @0x3d1a4 pc 0x00) queues the UP
  // lambdas before the pause lambda, and the touch lambda (mid 189) has
  // no pause-requested check: the guest sees every tracked lift before
  // any timer/BGM pause effect. The port flushes (setActive(false)) first
  // for the same guest-visible order (release stamps read the live clock).
  // Approved ROP1-B121 (S21-V02, round 10): active-phase minigame Hide pauses
  // the armed gas timer after touch-UP flush and BGM pause.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('document', 'visibilitychange', true);
  assert.deepEqual(fix.calls.setActive, [false]);
  assert.equal(fix.calls.pauseTimer, 1, 'Approved ROP1-B121 (S21-V02): active minigame Hide pauses gas after touch flushing');
  assert.equal(fix.calls.pauseBgm, 1);
  assert.deepEqual(fix.calls.order, ['setActive', 'pauseBgm', 'pauseTimer']);
});

test('Pack1 visible window blur hides nothing (v6 window focus loss)', () => {
  // v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
  // returns on focus loss without any guest event: a blur that leaves
  // the document visible must not pause clocks, BGM, or minigames.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('window', 'blur', false, { type: 'blur' });
  assert.equal(fix.calls.pauseTimer, 0, 'a visible blur pauses no timer');
  assert.equal(fix.calls.pauseBgm, 0, 'and no BGM');
  assert.deepEqual(fix.calls.setActive, [], 'and flushes no touch UP');
  assert.equal(fix.context.document.hidden, false);
});

test('Pack1 blur while hidden still hides (the real-suspend twin)', () => {
  // The gate only skips blurs that leave the page visible: a blur that
  // arrives after the page hid (desktop Alt-Tab order, iOS suspend)
  // still runs the full hide exactly once.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('window', 'blur', true, { type: 'blur' });
  assert.equal(fix.calls.pauseTimer, 1, 'Approved ROP1-B121 (S21-V02): hidden active minigame pauses armed gas');
  assert.equal(fix.calls.pauseBgm, 1);
  assert.deepEqual(fix.calls.setActive, [false]);
});

test('Packs 5/6 keep legacy blur-hides outside the v6 adapter', () => {
  // The v6 focus rule is packs 1-4 only: packs 5/6 (different host
  // originals) keep hiding on every blur, visible or not.
  for (const packId of [5, 6]) {
    const fix = lifecycleFixture({ packId, bgmLive: true, minigameId: 1 });
    fix.fire('window', 'blur', false, { type: 'blur' });
    assert.equal(fix.calls.pauseTimer, 1, `Pack${packId} keeps its legacy blur-hide`);
    assert.equal(fix.calls.pauseBgm, 1);
    assert.deepEqual(fix.calls.setActive, [false]);
  }
});
