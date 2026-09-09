/** Surface S16: Audio and vibration — round 2 tests (Pack 3).
 *
 * Assertions derived directly from original APK libroomofprey3.arm32.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { createRoP3AudioAdapter, bgmSrc } from '../src/ui/rop3/audio.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { createRoP3OptState, rop3OptOpenSub, rop3OptKey } from '../src/render/rop3/optmenu.js';
import { createGmUiMachine, createPaperMachine } from '../src/render/rop3/menu.js';
import { parseSpriteRecord3 } from '../src/render/rop3/sprite.js';
import { validateRoP3GameOverSprite } from '../src/render/rop3/gameover.js';
import { layoutRoP3HfText, drawRoP3Page } from '../src/render/rop3/text.js';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractAppFunction(src, name) {
  const lines = src.split(/\r?\n/);
  const start = lines.findIndex((l) => l.includes(`function ${name}(`) || l.includes(`async function ${name}(`));
  if (start < 0) throw new Error(`Could not find function ${name} in src/app.js`);
  let end = start + 1;
  while (end < lines.length && lines[end] !== '    }') end++;
  return lines.slice(start, end + 1).join('\n');
}

function extractTitleNativePaint(src) {
  const match = src.match(/titleNative:\s*\{[\s\S]*?paint:\s*async\s*\(\)\s*=>\s*\{([\s\S]*?)\n\s*\},/);
  if (!match) throw new Error('Could not find titleNative.paint in src/app.js');
  return `async function paint() {${match[1]}}`;
}

function extractTitleNativePaintMenu(src) {
  const match = src.match(/paintMenu:\s*\(curSel\)\s*=>\s*\{([\s\S]*?)\n\s*\},/);
  if (!match) throw new Error('Could not find titleNative.paintMenu in src/app.js');
  return `(curSel) => {${match[1]}}`;
}

function makeRecorder() {
  const log = [];
  const players = [];
  const createPlayer = (src) => {
    const p = {
      src, loop: false, volume: 1, playing: false,
      play() { this.playing = true; log.push(['play', path.basename(src)]); return Promise.resolve(); },
      pause() { this.playing = false; log.push(['pause', path.basename(src)]); },
      load() { log.push(['load', path.basename(src)]); },
    };
    players.push(p);
    return p;
  };
  return { log, players, createPlayer };
}

/* ------------------------------------------------------------- S16-R2-01 -- */

test('S16-R2-01: out-of-game collection character roster installs MainFrame_ShowNotifySM @0x6e560 and restarts BGM during show', () => {
  // CharMenu_OnMsgOpen @0x34064: 0x340e4 loads MainFrame_ShowNotifySM from GOT 0xa6ffc
  // and installs it at 0x340fc as show callback for both in-game and collection entry.
  // MainFrame_ShowNotifySM @0x6e560: mov r0,#1; unconditional tail SM_PlayBg at 0x6e564 (no _bInGame check).
  // MainFrame_ShowNotify @0x6e594: invokes the callback at 0x6e5bc before MyTimer_setTimer at 0x6e5c4.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OnAppShow');
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Load and play main-menu theme (clip 0)
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().bgmId, 0);

  // Background the app (MainFrame_HideNotify -> SM_StopSound)
  adapter.suspend();
  rec.log.length = 0;

  // Foreground while in collection CharMenu outside a run (rop3GameStarted: false)
  const charCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    rop3Shell: { collection: { view: 'CharMenu' } },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, charCtx);
  charCtx.rop3OnAppShow();

  // MainFrame_ShowNotifySM @0x6e560 restarts BGM immediately during show, before timer/paint
  assert.equal(adapter.status().bgmId, 0, 'S_BG_00 must restart during show in CharMenu');
  assert.deepEqual(rec.log.filter(([op]) => op === 'play').map(([, name]) => name),
    [path.basename(bgmSrc(0))], 'play called during show');

  // By contrast, non-char collection screen (e.g. collection main) installs MainFrame_GameShowNotifySM
  // which gates on _bInGame, so out-of-game show does not restart BGM during show.
  adapter.suspend();
  rec.log.length = 0;
  const mainCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    rop3Shell: { collection: { view: 'main' } },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, mainCtx);
  mainCtx.rop3OnAppShow();
  assert.equal(adapter.status().bgmId, null, 'MainFrame_GameShowNotifySM @0x6e534 stays silent out-of-game');
});

/* ------------------------------------------------------------- S16-R2-02 -- */

test('S16-R2-02: Sound OFF mutes effect streams only, leaving active BGM audible (ORIGINAL-BUG P3-S16-R2-02)', () => {
  // SetEffectVolume / SM_SetVolume @0x8a27c:
  // 0x8a294 loads _pEffectClip[0], 0x8a298 stores _iVolumeLevel, 0x8a2b0 calls MC_mdaClipSetVolume with type 3.
  // MC_mdaClipSetVolume @0x94158: type 3 routes to AndroidService::setSoundVolume @0x94198 (soundVolume only).
  // No access to _pBgmClip; active BGM is untouched until next PlayBgmSound @0x8a4f4.
  // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 branches to SetEffectVolume @0x8a27c, which scales _pEffectClip only; playing BGM is not updated until the next PlayBgmSound.
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Active run: BGM 1 is playing at default level 5 (volume = 1.0)
  adapter.handle({ type: 'map', music: 1 });
  const bgmPlayer = rec.players[rec.players.length - 1];
  assert.equal(bgmPlayer.volume, 1.0, 'BGM initially plays at full volume (level 5)');

  // In options, set volume to 0 (row 0 value 0)
  adapter.handle({ type: 'options', row: 0, value: 0 });

  // ORIGINAL-BUG P3-S16-R2-02: active BGM element volume remains 1.0 (not muted)
  assert.equal(bgmPlayer.volume, 1.0, 'active BGM must not be muted when volume is set to 0');

  // But the row-0 feedback ping (S_EFF_00) gets volume 0
  const pingPlayer = rec.players[rec.players.length - 1];
  assert.equal(pingPlayer.volume, 0, 'effect ping gets updated volume 0');

  // And the next BGM play gets volume 0
  adapter.handle({ type: 'map', music: 2 });
  const nextBgmPlayer = rec.players[rec.players.length - 1];
  assert.equal(nextBgmPlayer.volume, 0, 'subsequent BGM play gets updated volume 0');
});

/* ------------------------------------------------------------- S16-R2-03 -- */

test('S16-R2-03: title handoff preserves theme until loading boundary (Title_goNextState @0x3fedc / LoadFrame_Process @0x6d8cc)', async () => {
  // Title_goNextState / Title_Finalize @0x3fedc:
  // 0x3fee0 calls Title_Finalize (0x3fe88-0x3fec4 frees images/sprites only).
  // 0x3ff18 calls LoadFrame_setLoadWhat(5). No sound stop or release.
  // LoadFrame_Process @0x6d8cc: what=5 runs without releasing theme;
  // LoadFrame_Finalize @0x6d7e0 calls MainMenu_OnMsgOpen(1) @0x71304 (loads track 0) and SM_PlayBg(1) @0x6d864.
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'title', phase: 'enter' });
  assert.equal(audio.status().bgmId, 0);
  rec.log.length = 0;

  let pendingMainMenuAudio = false;
  const session = {
    titleOnPhase(phase, opts) {
      if (opts?.deferAudio) { pendingMainMenuAudio = true; return; }
      if (phase === 'menu') audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
    },
  };
  const title = createRoP3TitleAdapter({
    session,
    titleNative: {
      paint: () => 'title',
      key: () => 'menu',
      paintMenu: () => {
        if (pendingMainMenuAudio) {
          pendingMainMenuAudio = false;
          audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
        }
      },
      resetMenu: () => {},
    },
  });
  title.mount();

  // User advances/dismisses title (Title_KeyPressed -> Title_goNextState)
  const keyRes = title.handleKey('OK');
  assert.equal(keyRes, 'title-to-menu');

  // Title handoff must NOT stop or restart BGM during the handoff
  assert.deepEqual(rec.log, [], 'no stop or restart during title handoff');

  // LoadFrame_Process / paintMenu boundary restarts track 0 fresh from the top
  await title.tick();
  assert.deepEqual(rec.log.map(([op]) => op), ['pause', 'play'], 'restarts at main menu paint boundary');
});

test('S16-R2-03: main-menu BGM opens after the real loader completes, never while art is pending', async () => {
  // MainMenu_OnMsgOpen @0x712e0: 0x712f8 calls MainMenu_loadRes (0x711dc) and
  // 0x712fc initializes the menu; only then 0x71304 loads BGM clip 0 (0x8a7c8).
  // LoadFrame_Finalize @0x6d864 plays it (0x8a564) after OnMsgOpen returns.
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'title', phase: 'enter' }); // S_BG_00 survives the handoff
  assert.equal(audio.status().bgmId, 0);
  rec.log.length = 0;

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const paintMenuCode = extractTitleNativePaintMenu(appSrc);
  for (const name of ['fillRect', 'drawImage', 'putImageData']) {
    const orig = renderer.ctx[name].bind(renderer.ctx);
    renderer.ctx[name] = (...args) => { rec.log.push(['draw', name]); return orig(...args); };
  }

  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  let gated = false;
  const originalLoad = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (...args) => {
    if (!gated) {
      gated = true;
      rec.log.push(['art-load-start']);
      await artGate;
      rec.log.push(['art-load-complete']);
    }
    return originalLoad(...args);
  };

  const ctx = {
    rop3: boot,
    rop3Host: { audio },
    canvas: { dataset: {} },
    rop3PendingMainMenuAudio: true,
  };
  vm.runInNewContext(`globalThis.paintMenu = ${paintMenuCode};`, ctx);

  const painting = ctx.paintMenu(0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(rec.log.map(([op]) => op), ['art-load-start'],
    'MainMenu_loadRes @0x712f8 must finish before SM_loadBgSoundClip(0) @0x71304 / SM_PlayBg(1) @0x6d864');

  releaseArt();
  await painting;
  const ops = rec.log.map(([op]) => op);
  assert.ok(ops.includes('art-load-complete'), 'the shipped main-menu artwork load completed');
  assert.ok(ops.indexOf('art-load-complete') < ops.indexOf('pause'), 'the title clip is released only after the loader');
  assert.equal(ops.filter((op) => op === 'pause').length, 1, 'the handoff releases the title clip once');
  assert.equal(ops.filter((op) => op === 'play').length, 1, 'one fresh BGM 0 play');
  assert.ok(ops.indexOf('play') < ops.indexOf('draw'), 'MainMenu_Render @0x70c4c draws after SM_PlayBg @0x6d864');
});

function extractTitleOnPhase(src) {
  // Two packs define titleOnPhase(phase, opts); the RoP3 seam lives inside
  // startRoP3 (the earlier one belongs to another pack's title adapter).
  const body = src.slice(src.indexOf('async function startRoP3()'));
  const match = body.match(/      titleOnPhase\(phase, opts\) \{([\s\S]*?)\n      \},/);
  if (!match) throw new Error('Could not find titleOnPhase in src/app.js');
  return `(phase, opts) => {${match[1]}}`;
}

// Real title boot driven with ordinary OK keys until the real title-to-menu
// handoff defers the fresh main-menu open (pending flag set, theme kept).
async function reachRealTitleMenu(appSrc) {
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  const paintMenuCode = extractTitleNativePaintMenu(appSrc);
  const paintCode = extractTitleNativePaint(appSrc);
  const phaseCode = extractTitleOnPhase(appSrc);
  const hideCode = extractAppFunction(appSrc, 'rop3OnAppHide');
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');
  const ctx = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    rop3: boot, rop3Host: { audio, front: {} }, canvas: { dataset: {} },
    rop3PendingMainMenuAudio: false, rop3TitleObserved: null,
  };
  vm.runInNewContext(
    `${paintCode}\nglobalThis.paintTitle = paint;\n`
    + `globalThis.paintMenu = ${paintMenuCode};\n`
    + `globalThis.onPhase = ${phaseCode};\n`
    + `${hideCode}\nglobalThis.hide = rop3OnAppHide;\n`
    + `${showCode}\nglobalThis.show = rop3OnAppShow;`,
    ctx,
  );
  const title = createRoP3TitleAdapter({
    session: { titleOnPhase: (...args) => ctx.onPhase(...args) },
    titleNative: {
      paint: (...args) => ctx.paintTitle(...args),
      key: boot.titleKey,
      paintMenu: (...args) => ctx.paintMenu(...args),
      resetMenu: boot.resetMainMenu,
    },
  });
  ctx.rop3Host.title = title;
  title.mount();
  for (let n = 0; n < 200 && title.status().phase === 'title'; n++) {
    boot.stepMainFrame();
    await title.tick();
    if (title.status().phase === 'title' && title.handleKey('OK') === 'loader') break;
  }
  assert.equal(boot.titleStatus().loadWhat, 5, 'ordinary title OK input arms LoadFrame_setLoadWhat(5) for the real main-menu loader');
  assert.equal(audio.status().bgmId, 0, 'the real title paint started the theme');
  return { boot, renderer, rec, audio, title, ctx };
}

test('S16-R2-03: hiding while main-menu artwork loads keeps the deferred open silent until a visible frame', async () => {
  // MainMenu_OnMsgOpen @0x712e0 runs MainMenu_loadRes @0x712f8,
  // MainMenu_initVal @0x712fc and SM_loadBgSoundClip(0) @0x71304 in one
  // synchronous frame; LoadFrame_Finalize @0x6d864 plays right after. The
  // port's async completion must not play while hidden: MainFrame_HideNotify
  // @0x6e5f4 stops the timer @0x6e624 and tails SM_StopSound @0x8a434 ->
  // StopBgmSound @0x8a3c8 (clip stopped @0x8a3e8, id reset @0x8a3fc). The
  // deferred open is retained for the next visible menu frame.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const { renderer, rec, audio, title, ctx } = await reachRealTitleMenu(appSrc);
  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  const originalLoad = renderer.loadImage.bind(renderer);
  let gated = false;
  renderer.loadImage = async (...args) => {
    if (!gated) { gated = true; await artGate; }
    return originalLoad(...args);
  };
  rec.log.length = 0;
  const painting = title.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gated, true, 'the first main-menu artwork load is pending');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'no fresh play while the loader runs');
  ctx.hide();
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'MainFrame_HideNotify @0x6e5f4 stopped the theme');
  releaseArt();
  await painting;
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'the loader completion must not replay BGM while hidden');
  assert.equal(ctx.rop3PendingMainMenuAudio, true, 'the deferred open survives the hide');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'still no play while hidden');
  ctx.show();
  assert.equal(ctx.rop3AppHidden, false);
  await title.tick();
  assert.equal(ctx.rop3PendingMainMenuAudio, false, 'the next visible menu frame consumes the open');
  assert.equal(audio.status().bgmId, 0, 'the retained open plays on the visible frame');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 1, 'exactly one fresh play, after the show');
});

test('S16-R2-03: main-menu BGM waits for the native i/MGR_GM load through the real host art builder', async () => {
  // MainMenu_loadRes @0x711dc stages i/MGR_MM (Gbm_CreateGbmData @0x711f8),
  // s/SPR_MMSPR + i/MGR_MMSPR (SP_loadSpResS @0x71214) and i/MGR_GM
  // (Gbm_CreateGbmData @0x71228) before MainMenu_OnMsgOpen @0x71304 loads
  // BGM clip 0. No fresh play may start while the MGR_GM fetch is pending.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const { boot, renderer, rec, audio, title, ctx } = await reachRealTitleMenu(appSrc);
  Object.assign(ctx, {
    renderer, Uint8Array, parseSpriteRecord3, validateRoP3GameOverSprite,
    layoutRoP3HfText, drawRoP3Page, rop3HostArt: null, rop3HostArtPromise: null,
  });
  const builderCode = ['loadRoP3RecordImage', 'loadRoP3RecordImages', 'loadRoP3SpriteRecord',
    'loadRoP3GameOverSprite', 'buildRoP3HostArt', 'ensureRoP3HostArt']
    .map((name) => extractAppFunction(appSrc, name)).join('\n');
  vm.runInNewContext(`${builderCode}\nglobalThis.ensureHostArt = ensureRoP3HostArt;`, ctx);
  const gmRecord = boot.pack3.manifest.recordByName.get('i/MGR_GM');
  const gmImage = boot.pack3.manifest.imageById.get(gmRecord.imageIds[0]);
  let releaseGm;
  const gmGate = new Promise((resolve) => { releaseGm = resolve; });
  const originalLoad = renderer.loadImage.bind(renderer);
  let gmPending = false;
  let gmLoaded = false;
  renderer.loadImage = async (src, ...rest) => {
    if (src === gmImage.src && !gmLoaded) {
      gmPending = true;
      await gmGate;
      gmLoaded = true;
    }
    return originalLoad(src, ...rest);
  };
  rec.log.length = 0;
  const hostLoading = ctx.ensureHostArt();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gmPending, true, 'the real host art builder reached i/MGR_GM');
  let menuFinished = false;
  const paint = title.tick().then(() => { menuFinished = true; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(menuFinished, false, 'the menu cannot finish while its MGR_GM load is pending');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0,
    'MainMenu_loadRes @0x71228 precedes SM_loadBgSoundClip(0) @0x71304: no fresh play while MGR_GM is pending');
  releaseGm();
  await Promise.all([paint, hostLoading]);
  assert.equal(menuFinished, true, 'the menu finishes once MGR_GM arrives');
  assert.equal(audio.status().bgmId, 0, 'the deferred open plays after the loader completes');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 1, 'exactly one fresh play, after MGR_GM');
});

/* ------------------------------------------------------------- S16-R2-04 -- */

test('S16-R2-04: sound-menu close executes two native BGM restarts on Back in-game (ORIGINAL-BUG P3-S16-R2-04)', () => {
  // OptSndMenu_KeyPressed @0x59a9c:
  // Back (-16) on sound options with in-game != 0 executes get/load/play at 0x59d70-0x59d84,
  // then branches to common get/load/play at 0x59c00-0x59c14.
  // Both calls invoke SM_PlayBg(1). Native APK allocates a new MEDIAPLAYER clip on each load,
  // causing classes.dex playMusic to restart the track twice.
  // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OptExec');
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'map', music: 1 });
  rec.log.length = 0;

  // Open Sound options in-game
  const st = createRoP3OptState({ inGame: true });
  rop3OptOpenSub(st, 'snd');
  audio.handle({ type: 'menu', menu: 'options', phase: 'open' });
  rec.log.length = 0;

  // Back (-16) in Sound options generates 2 SM_PlayBg calls in native order
  const calls = rop3OptKey(st, -16, { paperMot: 0, isMoving: () => false });
  assert.equal(calls.filter(([name]) => name === 'SM_PlayBg').length, 2, 'native handler emits two SM_PlayBg calls');

  // Execute through real host rop3OptExec
  const ctx = {
    canvas: { dataset: {} },
    rop3Shell: { menu: { paper: { changePaperState() {} }, ui: { changeGmUiState() {} } } },
    rop3Host: { audio },
    rop3OptionCells: () => [5, 1, 1, 1, 1, 1, 4, 1, 0, 1],
    rop3OptSms: 0,
    ROP3_CLOSE_PAPER: {},
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OptExec = rop3OptExec;`, ctx);
  ctx.rop3OptExec(calls, 'key:-16');

  // Both restarts must be executed (two play calls, not deduplicated to one)
  const plays = rec.log.filter(([op]) => op === 'play');
  assert.equal(plays.length, 2, 'both native BGM restarts must execute without coalescing');
});

/* ------------------------------------------------------------- S16-R2-05 -- */

test('S16-R2-05: foregrounding minigame loader installs MainFrame_Null and does not resurrect stopped music', () => {
  // LoadFrame_SetElementFunc @0x6d6f4 stores MainFrame_Null @0x6dad8 (bx lr) as show callback.
  // MainFrame_ShowNotify @0x6e594 invokes it at 0x6e5c0. Neither show nor subsequent polls arm/reload BGM.
  // When minigame loader is active (rop3Mini.loading === true), rop3OnAppShow selects callback 'null'.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OnAppShow');
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Scene selects BGM 8, then room script stops it via op91(255)
  adapter.handle({ type: 'opcode', opcode: 91, operand: 8 });
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().bgmId, null, 'BGM stopped by script');

  // Background the app while minigame loader is pending
  adapter.suspend();
  rec.log.length = 0;

  // Foreground app during minigame loading
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: true,
    rop3RoomWallPendingMs: 0,
    rop3Mini: { loading: true },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, ctx);
  ctx.rop3OnAppShow();

  // Show must not arm or replay BGM
  assert.equal(adapter.status().bgmId, null, 'BGM must not play during minigame loader show');

  // Subsequent timerCB post-flush polls must NOT reload or play the stopped music
  adapter.poll();
  adapter.poll();
  assert.equal(adapter.status().bgmId, null, 'minigame loader must stay silent on subsequent polls');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'no play calls emitted');
});

/* ------------------------------------------------------------- S16-R2-06 -- */

test('S16-R2-06: title BGM starts before first title draw, and foregrounding clears first-draw latch', async () => {
  // Title_Render @0x3ff88: 0x3ff94 checks [MainFrame, #4]. If 0, branches to SM_PlayBg(1) @0x402b4,
  // sets [MainFrame, #4] = 1 @0x402c0, then returns to draw graphics body at 0x3ffa8.
  // Music starts BEFORE title graphics.
  // Title_ShowNotify @0x3f970: 0x3f97c clears MainFrame+4 (strb 0, [r0, #4]), re-arming the first-draw latch.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const paintCode = extractTitleNativePaint(appSrc);
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');

  const orderLog = [];
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const origPlay = p.play.bind(p);
    p.play = function() {
      orderLog.push('audio:play');
      return origPlay();
    };
    return p;
  }, publish: () => {} });
  adapter.mount();

  let shownLatch = false;
  const intents = [];
  const mockRoP3 = {
    titleShowNotify() {
      shownLatch = false;
    },
    titlePreDrawAudio() {
      if (!shownLatch) {
        shownLatch = true;
        intents.push({ play: 'bgm', id: 0, loop: 1 });
      }
    },
    drainTitleAudio() {
      const out = [...intents];
      intents.length = 0;
      return out;
    },
    async paintTitle() {
      if (typeof this.titlePreDrawAudio === 'function') this.titlePreDrawAudio();
      orderLog.push('canvas:draw');
      return 'title';
    },
  };

  const canvas = { dataset: { rop3State: 'title' } };
  const ctx = {
    rop3: mockRoP3,
    rop3Host: { audio: adapter, title: { status: () => ({ phase: 'title' }) } },
    canvas,
  };
  vm.runInNewContext(`${paintCode}\nglobalThis.paint = paint;`, ctx);

  // 1. Initial title entry: paint() must start audio BEFORE drawing canvas graphics
  await ctx.paint();
  assert.deepEqual(orderLog, ['audio:play', 'canvas:draw'],
    'Title_Render @0x3ff88: SM_PlayBg(1) @0x402b4 must execute before drawing graphics');

  // Background the app (MainFrame_HideNotify -> SM_StopSound)
  adapter.suspend();
  orderLog.length = 0;

  // Foreground the app while title is visible
  const showCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas, rop3GameStarted: false,
    rop3Host: { audio: adapter, title: { status: () => ({ phase: 'title' }) } },
    rop3: mockRoP3,
  };
  vm.runInNewContext(`${showCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, showCtx);
  showCtx.rop3OnAppShow();

  // Title_ShowNotify @0x3f970 cleared latch: next title paint() starts audio BEFORE drawing
  await ctx.paint();
  assert.deepEqual(orderLog, ['audio:play', 'canvas:draw'],
    'Title_ShowNotify @0x3f970: foregrounding must re-arm pre-draw SM_PlayBg on next render');
});

test('S16-R2-06: real title boot re-Plays BGM before drawing after hide/show', async () => {
  // Title_ShowNotify @0x3f970 clears MainFrame+4 @0x3f97c; Title_Render
  // @0x3ff88 then takes the zero arm: SM_PlayBg(1) @0x402b4, flag set @0x402c0,
  // branch to the draw body @0x3ffa8. MainFrame_HideNotify @0x6e5f4 already
  // tail-called SM_StopSound @0x8a434, so PlayBgmSound @0x8a4bc really starts
  // the retained clip again.
  const { boot, renderer } = await bootPack3();
  const order = [];
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const play = p.play.bind(p);
    const pause = p.pause.bind(p);
    p.play = () => { order.push('play'); return play(); };
    p.pause = () => { order.push('pause'); pause(); };
    return p;
  }, publish: () => {} });
  audio.mount();
  for (const name of ['fillRect', 'drawImage', 'putImageData']) {
    const orig = renderer.ctx[name].bind(renderer.ctx);
    renderer.ctx[name] = (...args) => { order.push('draw'); return orig(...args); };
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const paintCode = extractTitleNativePaint(appSrc);
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');
  const canvas = { dataset: {} };
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3GameStarted: false, canvas,
    rop3: boot,
    rop3Host: { audio, front: {}, title: { status: () => ({ phase: 'title' }) } },
  };
  vm.runInNewContext(
    `${paintCode}\n${showCode}\nglobalThis.paint = paint;globalThis.show = rop3OnAppShow;`,
    ctx,
  );

  await ctx.paint();
  assert.deepEqual(order.slice(0, 2), ['play', 'draw'],
    'Title_Render @0x3ff88: the first-draw SM_PlayBg(1) @0x402b4 precedes drawing');
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the title latch plays once');
  order.length = 0;

  // MainFrame_HideNotify @0x6e5f4 -> SM_StopSound @0x8a434 (the host adapter's
  // suspend that rop3OnAppHide performs)
  audio.suspend();
  ctx.rop3AppHidden = true; // the lifecycle state rop3OnAppHide sets with that suspend
  assert.equal(audio.status().bgmId, null, 'hide stops the title BGM');
  order.length = 0;

  // Title_ShowNotify @0x3f970: clears MainFrame+4 @0x3f97c
  ctx.show();
  assert.equal(ctx.rop3AppHidden, false);
  await ctx.paint();
  assert.deepEqual(order.slice(0, 2), ['play', 'draw'],
    'after foreground the cleared latch re-runs SM_PlayBg(1) @0x402b4 before drawing');
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the resumed title plays exactly once');
  audio.poll();
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the post-draw poll does not restart an audible track');
});

/* ------------------------------------------------------------- S16-R2-07 -- */

test('S16-R2-07: in-game menu BGM recovery runs after the owner finishes drawing (timerCB @0x7ea48)', async () => {
  // timerCB @0x7ea48: MainFrame_Process @0x7ea68 -> MainFrame_Render @0x7ea6c ->
  // CUSTOM_grpFlushLcd @0x7ea98 -> CheckPlayBGM @0x7ea9c.
  // All owner drawing and LCD flushing complete before this universal BGM recovery poll.
  // In the port, rop3GameSlice awaits rop3ActivePaintTail before calling rop3Host.audio.poll().
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const sliceCode = extractAppFunction(appSrc, 'rop3GameSlice');

  const orderLog = [];
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const origPlay = p.play.bind(p);
    p.play = function() {
      orderLog.push('audio:play');
      return origPlay();
    };
    return p;
  }, publish: () => {} });
  adapter.mount();

  // 1. In game, BGM 0 starts
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });

  // 2. Open sound options: releases BGM
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open', sub: 'sound' });

  // 3. Hide: pauses BGM
  adapter.suspend();

  // 4. Show: arms BGM for two-stage recovery
  adapter.resume({ inGame: true, callback: 'gamesm' });

  // 5. Frame 1: poll 1 reloads clip (stage 1 CheckPlayBGM)
  adapter.poll();

  // Clear log before Frame 2
  orderLog.length = 0;

  // Frame 2: active owner painter (e.g. paintGameMenuFrame) is in flight asynchronously
  let activePaintTail = null;
  const menuPaintPromise = new Promise((resolve) => {
    queueMicrotask(() => {
      orderLog.push('menu:draw-complete');
      resolve();
    });
  });
  activePaintTail = menuPaintPromise;

  const ctx = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3GameStarted: true,
    rop3AppHidden: false,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Fx: null,
    rop3Host: { audio: adapter },
    rop3Shell: { menu: { snapshot: {} }, leaf: { kind: 'opt' } },
    rop3: {
      session: {
        snapshot: () => ({ wait: null }),
        clearPopupAckFrame() {},
        retireAckedPopup() {},
        lastFrameNoDraw: false,
      },
    },
    syncRoP3SelectMount() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    publishRoP3VmState() {},
    rop3PaintWaitOverlays() {},
    canvas: { dataset: {} },
    get rop3ActivePaintTail() { return activePaintTail; },
  };

  vm.runInNewContext(`${sliceCode}\nglobalThis.rop3GameSlice = rop3GameSlice;`, ctx);
  await ctx.rop3GameSlice();
  await menuPaintPromise;

  // CheckPlayBGM @0x7ea9c runs AFTER owner render and flush:
  // menu:draw-complete must precede audio:play!
  assert.deepEqual(orderLog, ['menu:draw-complete', 'audio:play'],
    'timerCB @0x7ea48: owner draw/flush must complete before universal CheckPlayBGM poll plays recovered BGM');
});

test('S16-R2-07: a hide during a pending successful menu paint cannot restart BGM', async () => {
  // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
  // SM_StopSound @0x8a434 -> StopBgmSound @0x8a3c8. No later frame, and so no
  // post-flush CheckPlayBGM @0x7ea9c, may run while the app is hidden.
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'map', music: 1 });
  assert.equal(audio.status().bgmId, 1);

  const events = [];
  const originalLoad = renderer.loadImage.bind(renderer);
  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  let gated = false;
  renderer.loadImage = async (...args) => {
    if (!gated) { gated = true; events.push('asset-pending'); await artGate; }
    return originalLoad(...args);
  };
  const originalDraw = renderer.ctx.drawImage.bind(renderer.ctx);
  renderer.ctx.drawImage = (...args) => { events.push('draw'); return originalDraw(...args); };

  const ui = createGmUiMachine({ tab: () => 0, skipAnim: () => false });
  ui.changeGmUiState(1);
  const paper = createPaperMachine({ skipAnim: () => false });
  const snapshot = renderer.ctx.getImageData(0, 0, 240, 400);
  const paintTail = boot.paintGameMenuFrame({ ui, paper, tab: 0, isMain: true, snapshot });

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const sliceCode = extractAppFunction(appSrc, 'rop3GameSlice');
  const hideCode = extractAppFunction(appSrc, 'rop3OnAppHide');
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3GameStarted: true, rop3AppHidden: false,
    rop3SliceBusy: false, rop3Mini: null, rop3Fx: null,
    rop3Host: { audio, front: {}, saves: {} },
    rop3Shell: { menu: { snapshot }, leaf: null },
    rop3: { session: { snapshot: () => ({ wait: null }), clearPopupAckFrame() {}, retireAckedPopup() {} } },
    syncRoP3SelectMount() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    publishRoP3VmState() {},
    rop3PaintWaitOverlays() {},
    canvas: { dataset: {} },
    get rop3ActivePaintTail() { return paintTail; },
  };
  vm.runInNewContext(
    `${sliceCode}\n${hideCode}\nglobalThis.slice = rop3GameSlice;globalThis.hide = rop3OnAppHide;`,
    ctx,
  );

  const frame = ctx.slice();
  await new Promise((resolve) => setImmediate(resolve)); // let the real GameMenu painter reach its first artwork load
  assert.ok(events.includes('asset-pending'), 'the successful first menu artwork load is pending');
  ctx.hide();
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'MainFrame_HideNotify @0x6e5f4 stopped BGM');

  releaseArt();
  await frame;
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null,
    'completing the stale paint after HideNotify must not run CheckPlayBGM @0x7ea9c');
});
